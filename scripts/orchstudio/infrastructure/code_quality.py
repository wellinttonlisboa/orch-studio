"""Adapters of the code analysis: SARIF files, the SonarQube Web API and the review section."""

from __future__ import annotations

import base64
import glob
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

from ..domain import card_layout as layout
from ..domain import vocabulary as voc
from ..domain.code_quality import CodeScan, QualityGatePolicy
from ..domain.identifiers import FINDING, TraceId
from . import markdown


class SarifFileReader:
    def read(self, patterns: list[str], cwd: Path, newer_than: float) -> list[tuple[str, dict]]:
        out = []
        for name in sorted({f for p in patterns for f in glob.glob(str(cwd / p), recursive=True)}):
            path = Path(name)
            if path.stat().st_mtime < newer_than:
                continue  # stale report of an earlier run
            try:
                out.append((path.name, json.loads(path.read_text(encoding="utf-8"))))
            except (json.JSONDecodeError, UnicodeDecodeError):
                continue
        return out


class SonarQubeGateway:
    """SonarQube Web API: quality gate status and open issues of the branch or merge request."""

    def __init__(self, url: str, token: str, timeout: int = 30):
        self._url, self._token, self._timeout = url.rstrip("/"), token, timeout

    def _get(self, path: str, params: dict) -> dict:
        query = urllib.parse.urlencode({k: v for k, v in params.items() if v})
        request = urllib.request.Request(f"{self._url}{path}?{query}")
        basic = base64.b64encode(f"{self._token}:".encode()).decode()
        request.add_header("Authorization", f"Basic {basic}")
        with urllib.request.urlopen(request, timeout=self._timeout) as response:
            return json.loads(response.read().decode("utf-8"))

    def quality_gate(self, project: str, branch: str | None, pull_request: str | None) -> dict:
        data = self._get(
            "/api/qualitygates/project_status",
            {"projectKey": project, "branch": None if pull_request else branch, "pullRequest": pull_request},
        )
        return data.get("projectStatus", {})

    def issues(self, project: str, branch: str | None, pull_request: str | None) -> list[dict]:
        out, page = [], 1
        while True:
            data = self._get(
                "/api/issues/search",
                {
                    "componentKeys": project,
                    "resolved": "false",
                    "ps": 500,
                    "p": page,
                    "inNewCodePeriod": "true",
                    "branch": None if pull_request else branch,
                    "pullRequest": pull_request,
                },
            )
            out.extend(data.get("issues", []))
            total = int((data.get("paging") or {}).get("total", data.get("total", 0)) or 0)
            if len(out) >= total or not data.get("issues") or page >= 20:
                return out
            page += 1


def load_scans(directory: Path) -> list[CodeScan]:
    scans = []
    for path in sorted((directory / layout.CODE_SCANS).glob("*.json")):
        try:
            scans.append(CodeScan.from_dict(json.loads(path.read_text(encoding="utf-8"))))
        except (json.JSONDecodeError, ValueError, TypeError):
            continue
    return scans


class FileCodeScanStore:
    """Keeps each scan in specs/<card>/.state/code-scans/ and writes its result into review.md."""

    MAX_ROWS = 40
    ORDER = {"blocker": 0, "major": 1, "minor": 2, "nit": 3}

    def __init__(self, repo):
        self._repo = repo

    def save(self, card: str, scan: CodeScan, policy: QualityGatePolicy) -> Path:
        return self._repo.write(
            card, f"{layout.CODE_SCANS}/{scan.id}.json", json.dumps(scan.to_dict(policy), ensure_ascii=False, indent=2)
        )

    def write_review(self, card: str, scan: CodeScan, failures: list[str]) -> tuple[int, int]:
        text = self._repo.text(card, "review.md") or ""
        text = self._replace_section(text, voc.STATIC_ANALYSIS, self._summary(scan, failures))
        return self._sync_findings(card, text, scan)

    def _summary(self, scan: CodeScan, failures: list[str]) -> str:
        s = voc.SCAN
        lines = [
            s["gate_ok"] if not failures else s["gate_failed"].format(reasons="; ".join(failures)),
            s["summary"].format(id=scan.id, ran_at=scan.ran_at, **{k: scan.count(k) for k in self.ORDER}),
        ]
        if scan.sonar_status:
            lines.append(s["sonar"].format(status=scan.sonar_status))
        issues = sorted(scan.issues, key=lambda i: (self.ORDER.get(i.severity, 9), i.file, i.line))
        if not issues:
            return "\n\n".join(lines + [s["none"]])
        rows = [s["header"], "| --- | --- | --- | --- | --- |"] + [
            f"| {i.severity} | {i.tool} | {i.rule} | {i.file}:{i.line} | {i.message.replace('|', '/')} |"
            for i in issues[: self.MAX_ROWS]
        ]
        if len(issues) > self.MAX_ROWS:
            rows.append("\n" + s["more"].format(n=len(issues) - self.MAX_ROWS, id=scan.id))
        return "\n\n".join(lines) + "\n\n" + "\n".join(rows)

    @staticmethod
    def _replace_section(text: str, heading: str, body: str) -> str:
        pattern = re.compile(rf"(^## {re.escape(heading)}\s*\n)(.*?)(?=^## |\Z)", re.S | re.M)
        if not pattern.search(text):
            return text.rstrip("\n") + f"\n\n## {heading}\n{body}\n"
        return pattern.sub(lambda m: m.group(1) + body + "\n\n", text, count=1)

    def _sync_findings(self, card: str, text: str, scan: CodeScan) -> tuple[int, int]:
        """Blocking issues become open FINDING items; FINDING items of issues that are gone become fixed."""
        pattern = re.compile(rf"(^## {re.escape(voc.FINDINGS)}\s*\n)(.*?)(?=^## |\Z)", re.S | re.M)
        match = pattern.search(text)
        body = match.group(2) if match else ""
        lines = [l for l in body.rstrip("\n").split("\n")]
        visible = markdown.COMMENT.sub("", body)
        if visible.strip().lower() in ("nenhum", "nenhum.", "none"):
            lines = [l for l in lines if l.strip().lower() not in ("nenhum", "nenhum.", "none")]
        current = {i.fingerprint: i for i in scan.issues if i.blocking}
        added = fixed = 0
        for n, line in enumerate(lines):
            fp = re.search(r"<!-- (scan:[^>]*?) -->", line)
            if fp and fp.group(1) not in current and "[open]" in line:
                lines[n] = line.replace("[open]", "[fixed]")
                fixed += 1
        known = {m.group(1) for l in lines for m in [re.search(r"<!-- (scan:[^>]*?) -->", l)] if m}
        numbers = [TraceId.parse(i).number for l in lines for i in re.findall(rf"\*\*({FINDING}-\d+)\*\*", l)]
        next_number = max(numbers or [0]) + 1
        for fingerprint, issue in sorted(current.items()):
            if fingerprint in known:
                continue
            lines.append(
                voc.SCAN["finding"].format(
                    fid=f"{FINDING}-{next_number}",
                    severity=issue.severity,
                    tool=issue.tool,
                    location=f"{issue.file}:{issue.line}",
                    rule=issue.rule,
                    message=issue.message,
                    fingerprint=fingerprint,
                )
            )
            next_number += 1
            added += 1
        new_body = "\n".join(lines).strip("\n") or "Nenhum"
        if match:
            text = text[: match.start(2)] + new_body + "\n\n" + text[match.end(2) :]
        else:
            text = text.rstrip("\n") + f"\n\n## {voc.FINDINGS}\n{new_body}\n"
        self._repo.write(card, "review.md", text)
        return added, fixed
