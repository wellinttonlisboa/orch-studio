"""Adapters used by test suites: shell commands, health polling, JUnit XML reports and stored runs."""

from __future__ import annotations

import glob
import json
import os
import signal
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from ..application.ports import CommandResult
from ..domain import card_layout as layout
from ..domain.testing import ExecutedTest, SuiteRun
from . import markdown

TIMEOUT_EXIT = 124


class SubprocessShellRunner:
    """Output goes to temporary files, not pipes: a process left in background by 'up' cannot block the runner."""

    def run(self, command: str, cwd: Path, timeout: int, env: dict | None = None) -> CommandResult:
        merged = {**os.environ, **{k: str(v) for k, v in (env or {}).items()}}
        with tempfile.TemporaryFile("w+") as out, tempfile.TemporaryFile("w+") as err:
            proc = subprocess.Popen(
                command,
                shell=True,
                cwd=cwd,
                env=merged,
                stdin=subprocess.DEVNULL,
                stdout=out,
                stderr=err,
                start_new_session=True,
            )
            try:
                code = proc.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                self._kill(proc)
                code = TIMEOUT_EXIT
            out.seek(0)
            err.seek(0)
            stderr = err.read() + (f"\ntimeout after {timeout}s" if code == TIMEOUT_EXIT else "")
            return CommandResult(code, out.read(), stderr)

    @staticmethod
    def _kill(proc) -> None:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (OSError, AttributeError):
            proc.kill()
        proc.wait()


class HttpHealthProbe:
    """Polls a URL until it answers 2xx/3xx or the timeout expires."""

    def __init__(self, interval: float = 2.0):
        self._interval = interval

    def wait(self, url: str, timeout: int) -> bool:
        deadline = time.monotonic() + timeout
        while True:
            try:
                with urllib.request.urlopen(url, timeout=5) as response:
                    if 200 <= response.status < 400:
                        return True
            except (urllib.error.URLError, OSError, ValueError):
                pass
            if time.monotonic() >= deadline:
                return False
            time.sleep(self._interval)


class JUnitXmlReader:
    """Reads JUnit XML (Maven Surefire/Failsafe, Gradle, Playwright, Jest, pytest, Newman)."""

    def mark(self) -> float:
        return time.time() - 1

    def read(self, patterns: list[str], cwd: Path, newer_than: float) -> list[ExecutedTest]:
        files = sorted({f for p in patterns for f in glob.glob(str(cwd / p), recursive=True)})
        tests: list[ExecutedTest] = []
        for name in files:
            path = Path(name)
            if path.stat().st_mtime < newer_than:
                continue  # stale report from an earlier run
            try:
                root = ET.parse(path).getroot()
            except ET.ParseError:
                continue
            tests.extend(self._cases(root))
        return tests

    @staticmethod
    def _cases(root) -> list[ExecutedTest]:
        out = []
        for case in root.iter("testcase"):
            status, message = "passed", ""
            for tag in ("failure", "error"):
                node = case.find(tag)
                if node is not None:
                    status, message = "failed", (node.get("message") or (node.text or "")).strip()[:500]
            if status == "passed" and case.find("skipped") is not None:
                status = "skipped"
            try:
                seconds = float(case.get("time") or 0)
            except ValueError:
                seconds = 0.0
            out.append(ExecutedTest(case.get("name") or "", case.get("classname") or "", status, seconds, message))
        return out


class FileTestRunStore:
    """Runs are kept as JSON in specs/<card>/.state/test-runs/; results are written into test-report.md."""

    REPORT = "test-report.md"
    HEADER = ["Caso", "Resultado", "Defeito", "Evidência"]

    def __init__(self, repo):
        self._repo = repo

    def save(self, card: str, run: SuiteRun) -> Path:
        return self._repo.write(
            card, f"{layout.TEST_RUNS}/{run.id}.json", json.dumps(run.to_dict(), ensure_ascii=False, indent=2)
        )

    def upsert_results(self, card: str, rows: dict[str, list[str]]) -> bool:
        text = self._repo.text(card, self.REPORT)
        if text is None:
            return False
        self._repo.write(
            card, self.REPORT, markdown.upsert_table_rows(text, "Resultados", rows, self.HEADER, keep=(2,))
        )
        return True


def load_runs(directory: Path) -> list[SuiteRun]:
    runs = []
    for path in sorted((directory / layout.TEST_RUNS).glob("*.json")):
        try:
            runs.append(SuiteRun.from_dict(json.loads(path.read_text(encoding="utf-8"))))
        except (json.JSONDecodeError, ValueError, TypeError):
            continue
    return runs
