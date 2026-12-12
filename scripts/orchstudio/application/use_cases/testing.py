"""Automated test suites: bring the application up, run real scenarios, map results to test cases, tear down."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from ...domain import card_layout as layout
from ...domain.security import Redactor
from ...domain.testing import ExecutedTest, SuiteRun
from ..errors import FlowError
from ..ports import Clock, EventLog, HealthProbe, ShellRunner, TaskRepository, TestReportReader, TestRunStore

DEFAULT_TIMEOUT = 900
DEFAULT_HEALTH_TIMEOUT = 180


@dataclass(frozen=True)
class SuiteConfig:
    """One entry of 'test_suites' in .orch/config.json."""

    name: str
    run: str
    reports: tuple[str, ...]
    up: str = ""
    health: str = ""
    health_timeout: int = DEFAULT_HEALTH_TIMEOUT
    logs: str = ""
    down: str = ""
    timeout: int = DEFAULT_TIMEOUT
    cwd: str = "."
    env: dict = field(default_factory=dict)
    results: str = "reports"  # reports: JUnit XML files; exit_code: the run's exit code decides every case of `level`
    level: str = ""  # the test level the suite runs (default: its name); used by results "exit_code"

    @classmethod
    def from_config(cls, name: str, raw: dict) -> SuiteConfig:
        if not raw.get("run"):
            raise FlowError(f"test suite '{name}' has no 'run' command")
        reports = raw.get("reports") or []
        return cls(
            name=name,
            run=str(raw["run"]),
            reports=tuple([reports] if isinstance(reports, str) else reports),
            up=str(raw.get("up") or ""),
            health=str(raw.get("health") or ""),
            health_timeout=int(raw.get("health_timeout") or DEFAULT_HEALTH_TIMEOUT),
            logs=str(raw.get("logs") or ""),
            down=str(raw.get("down") or ""),
            timeout=int(raw.get("timeout") or DEFAULT_TIMEOUT),
            cwd=str(raw.get("cwd") or "."),
            env=dict(raw.get("env") or {}),
            results=str(raw.get("results") or "reports"),
            level=str(raw.get("level") or name),
        )


@dataclass
class TestRunOutcome:
    __test__ = False
    run: SuiteRun
    run_file: Path
    evidence: Path
    report_updated: bool
    unknown_cases: list[str]
    missing_cases: list[str]
    redactions: int

    @property
    def ok(self) -> bool:
        return self.run.ok


class RunTestSuite:
    """up -> wait for health -> run -> read JUnit -> logs -> down (always) -> store run -> fill test-report."""

    RESULT_EVIDENCE = layout.TEST_RUNS + "/{id}.json"

    def __init__(
        self,
        repo: TaskRepository,
        shell: ShellRunner,
        health: HealthProbe,
        reports: TestReportReader,
        runs: TestRunStore,
        redactor: Redactor,
        events: EventLog,
        clock: Clock,
        suites: dict,
    ):
        self._repo, self._shell, self._health, self._reports = repo, shell, health, reports
        self._runs, self._redactor, self._events, self._clock, self._suites = runs, redactor, events, clock, suites

    def suite(self, name: str) -> SuiteConfig:
        if name not in self._suites:
            known = ", ".join(sorted(self._suites)) or "none"
            raise FlowError(
                f"unknown test suite '{name}' (configured: {known}); see 'test_suites' in .orch/config.json"
            )
        return SuiteConfig.from_config(name, self._suites[name])

    def execute(self, card: str, suite_name: str, keep_up: bool = False) -> TestRunOutcome:
        task = self._repo.load(card)
        suite = self.suite(suite_name)
        cwd = (self._repo.repo_root(card) / suite.cwd).resolve()
        env = {**suite.env, "ORCH_CARD": card, "ORCH_SUITE": suite.name}
        started = self._clock.now()
        log: list[str] = [f"suite: {suite.name}", f"card: {card}", f"started_at: {started}"]
        environment_ok, exit_code, tests = True, 0, []
        try:
            if suite.up:
                environment_ok = self._step(log, "up", suite.up, cwd, suite.timeout, env) == 0
            if environment_ok and suite.health:
                environment_ok = self._health.wait(suite.health, suite.health_timeout)
                log.append(f"--- health {suite.health}: {'ok' if environment_ok else 'not healthy'}")
            if environment_ok:
                mark = self._reports.mark()
                exit_code = self._step(log, "run", suite.run, cwd, suite.timeout, env)
                if suite.results == "exit_code":
                    tests = self._by_exit_code(task, suite, exit_code)
                    log.append(f"--- results by exit code {exit_code}: {len(tests)} automated {suite.level} case(s)")
                else:
                    tests = self._reports.read(list(suite.reports), cwd, mark)
                    log.append(f"--- reports: {len(tests)} test(s) read from {', '.join(suite.reports) or '-'}")
            else:
                exit_code = 1
        finally:
            if suite.logs and (not environment_ok or exit_code != 0):
                self._step(log, "logs", suite.logs, cwd, suite.timeout, env)
            if suite.down and not keep_up:
                self._step(log, "down", suite.down, cwd, suite.timeout, env)
        run = SuiteRun(
            id=self._run_id(suite.name, started, {r.id for r in task.test_runs}),
            suite=suite.name,
            ran_at=started,
            finished_at=self._clock.now(),
            exit_code=exit_code,
            environment_ok=environment_ok,
            tests=tuple(tests),
        )
        return self._record(task, run, log)

    @staticmethod
    def _by_exit_code(task, suite: SuiteConfig, exit_code: int) -> list[ExecutedTest]:
        """For runners without JUnit reports: every automated case of the suite's level passes when the run exits 0
        and fails otherwise. Coarse on purpose; a JUnit report gives one result per case."""
        status = "passed" if exit_code == 0 else "failed"
        message = "" if exit_code == 0 else f"suite exited with {exit_code}; see the evidence log"
        return [
            ExecutedTest(
                name=f"{tid} {spec.scenario}"[:200],
                classname=f"{suite.name} (exit code)",
                status=status,
                message=message,
            )
            for tid, spec in task.test_case_specs().items()
            if spec.automated and spec.level == suite.level
        ]

    def _step(self, log: list[str], label: str, command: str, cwd: Path, timeout: int, env: dict) -> int:
        result = self._shell.run(command, cwd, timeout, env)
        log += [
            f"--- {label}: {command}",
            f"exit_code: {result.exit_code}",
            result.stdout.rstrip(),
            result.stderr.rstrip(),
        ]
        return result.exit_code

    @staticmethod
    def _run_id(suite: str, started: str, taken: set[str]) -> str:
        base = f"{re.sub(r'[^A-Za-z0-9_-]', '-', suite)}-{re.sub(r'[^0-9]', '', started)[:14]}"
        candidate, n = base, 1
        while candidate in taken:
            n += 1
            candidate = f"{base}-{n}"
        return candidate

    def _record(self, task, run: SuiteRun, log: list[str]) -> TestRunOutcome:
        card = task.card
        run_file = self._runs.save(card, run)
        specs = task.test_case_specs()
        results = run.results
        unknown = sorted(c for c in results if specs and c not in specs)
        missing = sorted(t for t, s in specs.items() if s.automated and t not in results)
        log += [
            f"--- results ({run.count('passed')} passed, {run.count('failed')} failed, "
            f"{run.count('skipped')} skipped, {run.unlinked} without a TC id)"
        ]
        log += [f"{t.status:8} {t.classname} {t.name} {t.message}".rstrip() for t in run.tests]
        text, redactions = self._redactor.sanitize("\n".join(line for line in log if line is not None))
        evidence = self._repo.write(card, f"evidence/test-run-{run.id}.log", text)
        source = self.RESULT_EVIDENCE.format(id=run.id)
        rows = {case: [case, result, "-", source] for case, result in results.items() if case in specs or not specs}
        updated = self._runs.upsert_results(card, rows) if rows else False
        self._events.append(
            card,
            {
                "ts": run.finished_at,
                "type": "test_run",
                "suite": run.suite,
                "run": run.id,
                "outcome": "ok" if run.ok else "failed",
                "passed": run.count("passed"),
                "failed": run.count("failed"),
                "skipped": run.count("skipped"),
                "unlinked": run.unlinked,
                "environment_ok": run.environment_ok,
            },
        )
        return TestRunOutcome(run, run_file, evidence, updated, unknown, missing, redactions)
