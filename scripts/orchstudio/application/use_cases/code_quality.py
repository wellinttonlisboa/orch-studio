"""Static analysis for the review: run the configured analyzers and SonarQube, apply the quality gate and
record the result in review.md, where blocking issues become findings the build must fix."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from pathlib import Path

from ...domain.code_quality import CodeScan, QualityGatePolicy, from_sarif, from_sonar
from ...domain.enums import ArtifactKind
from ...domain.security import Redactor
from ..errors import FlowError
from ..ports import Clock, EventLog, ShellRunner, TaskRepository


@dataclass
class CodeScanOutcome:
    scan: CodeScan
    failures: list[str]
    scan_file: Path
    evidence: Path
    findings_added: int
    findings_fixed: int

    @property
    def ok(self) -> bool:
        return not self.failures


class RunCodeScan:
    def __init__(
        self,
        repo: TaskRepository,
        shell: ShellRunner,
        sarif,
        sonar_factory,
        store,
        scaffold,
        redactor: Redactor,
        events: EventLog,
        clock: Clock,
        config: dict,
        env: dict,
    ):
        self._repo, self._shell, self._sarif, self._sonar_factory = repo, shell, sarif, sonar_factory
        self._store, self._scaffold, self._redactor = store, scaffold, redactor
        self._events, self._clock, self._config, self._env = events, clock, config, env

    @property
    def policy(self) -> QualityGatePolicy:
        gate = self._config.get("gate") or {}
        return QualityGatePolicy(
            int(gate.get("max_blocker", 0)), int(gate.get("max_major", 0)), bool(gate.get("require_sonar_ok", True))
        )

    def configured(self) -> bool:
        sonar = self._config.get("sonarqube") or {}
        return bool(self._config.get("tools")) or bool(sonar.get("project_key"))

    def execute(self, card: str) -> CodeScanOutcome:
        if not self.configured():
            raise FlowError("no code analysis configured: add 'code_analysis' to .orch/config.json")
        task = self._repo.load(card)
        if task.doc(ArtifactKind.REVIEW) is None:
            self._scaffold.execute(card, "review")
        cwd = self._repo.repo_root(card)
        started = self._clock.now()
        base = f"scan-{re.sub(r'[^0-9]', '', started)[:14]}"
        taken, scan_id, n = {s.id for s in task.code_scans}, base, 1
        while scan_id in taken:
            n += 1
            scan_id = f"{base}-{n}"
        scan = CodeScan(id=scan_id, ran_at=started)
        log = [f"code scan {scan.id} for card {card}"]
        for name, tool in (self._config.get("tools") or {}).items():
            self._run_tool(name, tool, cwd, scan, log)
        self._run_sonar(cwd, scan, log)
        failures = scan.gate_failures(self.policy)
        scan_file = self._store.save(card, scan, self.policy)
        added, fixed = self._store.write_review(card, scan, failures)
        log.append(f"quality gate: {'passed' if not failures else 'failed: ' + '; '.join(failures)}")
        text, _ = self._redactor.sanitize("\n".join(log))
        evidence = self._repo.write(card, f"evidence/{scan.id}.log", text)
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "code_scan",
                "outcome": "ok" if not failures else "failed",
                "note": scan.id,
                "blocker": scan.count("blocker"),
                "major": scan.count("major"),
            },
        )
        return CodeScanOutcome(scan, failures, scan_file, evidence, added, fixed)

    def _run_tool(self, name: str, tool: dict, cwd: Path, scan: CodeScan, log: list[str]) -> None:
        mark = time.time() - 1
        info = {"exit_code": 0, "issues": 0, "error": ""}
        if tool.get("run"):
            result = self._shell.run(str(tool["run"]), cwd, int(tool.get("timeout") or 900), tool.get("env") or {})
            info["exit_code"] = result.exit_code
            log += [
                f"--- {name}: {tool['run']}",
                f"exit_code: {result.exit_code}",
                result.stdout[-3000:],
                result.stderr[-3000:],
            ]
        reports = self._sarif.read(list(tool.get("sarif") or []), cwd, mark)
        if not reports:
            info["error"] = "no SARIF report produced"
        for _, document in reports:
            issues = from_sarif(document, name)
            scan.issues.extend(issues)
            info["issues"] += len(issues)
        scan.tools[name] = info

    def _run_sonar(self, cwd: Path, scan: CodeScan, log: list[str]) -> None:
        sonar = self._config.get("sonarqube") or {}
        project = sonar.get("project_key")
        if not project:
            return
        url, token = (
            self._env.get(sonar.get("url_env", "SONAR_HOST_URL")),
            self._env.get(sonar.get("token_env", "SONAR_TOKEN")),
        )
        if not url or not token:
            scan.tools["sonarqube"] = {
                "exit_code": 0,
                "issues": 0,
                "error": f"missing {sonar.get('url_env', 'SONAR_HOST_URL')} or {sonar.get('token_env', 'SONAR_TOKEN')}",
            }
            return
        info = {"exit_code": 0, "issues": 0, "error": ""}
        if sonar.get("scan"):
            result = self._shell.run(
                str(sonar["scan"]),
                cwd,
                int(sonar.get("timeout") or 1800),
                {"SONAR_HOST_URL": url, "SONAR_TOKEN": token},
            )
            info["exit_code"] = result.exit_code
            log += [f"--- sonarqube scan: {sonar['scan']}", f"exit_code: {result.exit_code}", result.stdout[-3000:]]
        branch = self._env.get(sonar.get("branch_env", "CI_COMMIT_REF_NAME"))
        pull_request = self._env.get(sonar.get("pull_request_env", "CI_MERGE_REQUEST_IID"))
        gateway = self._sonar_factory(url, token)
        try:
            status = gateway.quality_gate(project, branch, pull_request)
            scan.sonar_status = status.get("status")
            scan.sonar_conditions = status.get("conditions", [])
            issues = from_sonar(gateway.issues(project, branch, pull_request))
            scan.issues.extend(issues)
            info["issues"] = len(issues)
            log.append(f"sonarqube: quality gate {scan.sonar_status}, {len(issues)} open issue(s) in new code")
        except OSError as error:
            info["error"] = f"SonarQube API: {error}"
        scan.tools["sonarqube"] = info
