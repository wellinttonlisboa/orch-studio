"""Test levels, the link between automated tests and test cases, and the test policy."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

UNIT, INTEGRATION, E2E, CONTRACT, MANUAL = "unit", "integration", "e2e", "contract", "manual"
TEST_LEVELS = (UNIT, INTEGRATION, E2E, CONTRACT, MANUAL)
NOT_AUTOMATED = ("não", "nao", "no", "n")

# A test is linked to a case when its name contains the case id: "TEST-3 blocks...", "test_3_blocks", "TEST3".
# A bare "test3" (lowercase, no separator) is not linked: too common as a plain method name.
_CASE_IN_NAME = re.compile(r"(?<![A-Za-z0-9])(?:(?i:test)[-_ ]|TEST)(\d+)(?![0-9])")


def case_ids_in_test_name(name: str) -> list[str]:
    seen: list[str] = []
    for number in _CASE_IN_NAME.findall(name or ""):
        case = f"TEST-{int(number)}"
        if case not in seen:
            seen.append(case)
    return seen


@dataclass(frozen=True)
class TestCaseSpec:
    """A scenario from the test plan (or bug): which criteria it proves, at which level and whether it is automated."""

    __test__ = False
    id: str
    criteria: tuple[str, ...]
    level: str | None
    scenario: str
    automated: bool


@dataclass(frozen=True)
class ExecutedTest:
    """One test reported by a runner (a JUnit <testcase>)."""

    name: str
    classname: str
    status: str  # passed, failed, skipped
    seconds: float = 0.0
    message: str = ""

    @property
    def case_ids(self) -> list[str]:
        return case_ids_in_test_name(f"{self.name} {self.classname}")

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "classname": self.classname,
            "status": self.status,
            "seconds": self.seconds,
            "message": self.message,
            "cases": self.case_ids,
        }

    @classmethod
    def from_dict(cls, data: dict) -> ExecutedTest:
        return cls(
            str(data.get("name", "")),
            str(data.get("classname", "")),
            str(data.get("status", "passed")),
            float(data.get("seconds") or 0.0),
            str(data.get("message") or ""),
        )


@dataclass(frozen=True)
class SuiteRun:
    """One execution of a test suite against a running application."""

    id: str
    suite: str
    ran_at: str
    finished_at: str = ""
    exit_code: int = 0
    environment_ok: bool = True
    tests: tuple[ExecutedTest, ...] = ()

    @property
    def results(self) -> dict[str, str]:
        return aggregate(list(self.tests))[0]

    @property
    def unlinked(self) -> int:
        return aggregate(list(self.tests))[1]

    def count(self, status: str) -> int:
        return sum(1 for t in self.tests if t.status == status)

    @property
    def ok(self) -> bool:
        return self.environment_ok and self.exit_code == 0 and self.count("failed") == 0 and bool(self.tests)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "suite": self.suite,
            "ran_at": self.ran_at,
            "finished_at": self.finished_at,
            "exit_code": self.exit_code,
            "environment_ok": self.environment_ok,
            "totals": {s: self.count(s) for s in ("passed", "failed", "skipped")} | {"total": len(self.tests)},
            "unlinked": self.unlinked,
            "results": self.results,
            "tests": [t.to_dict() for t in self.tests],
        }

    @classmethod
    def from_dict(cls, data: dict) -> SuiteRun:
        return cls(
            id=str(data.get("id", "")),
            suite=str(data.get("suite", "")),
            ran_at=str(data.get("ran_at", "")),
            finished_at=str(data.get("finished_at") or ""),
            exit_code=int(data.get("exit_code") or 0),
            environment_ok=bool(data.get("environment_ok", True)),
            tests=tuple(ExecutedTest.from_dict(t) for t in data.get("tests", [])),
        )


def aggregate(executed: list[ExecutedTest]) -> tuple[dict[str, str], int]:
    """Case results from executed tests: failed if any test failed, skipped if all skipped, else passed.

    Returns the results by case id and the number of executed tests not linked to any case.
    """
    by_case: dict[str, list[str]] = {}
    unlinked = 0
    for test in executed:
        cases = case_ids_in_test_name(f"{test.name} {test.classname}")
        if not cases:
            unlinked += 1
        for case in cases:
            by_case.setdefault(case, []).append(test.status)
    results = {}
    for case, statuses in by_case.items():
        if "failed" in statuses:
            results[case] = "failed"
        elif all(s == "skipped" for s in statuses):
            results[case] = "skipped"
        else:
            results[case] = "passed"
    return results, unlinked


def latest_results(runs: list[SuiteRun]) -> dict[str, tuple[str, str, str]]:
    """Most recent result of each case across suites: case -> (result, suite, ran_at)."""
    latest: dict[str, tuple[str, str, str]] = {}
    for run in sorted(runs, key=lambda r: (r.ran_at, r.finished_at, len(r.id), r.id)):  # '-2' runs come later
        for case, result in run.results.items():
            latest[case] = (result, run.suite, run.ran_at)
    return latest


@dataclass(frozen=True)
class TestPolicy:
    __test__ = False
    required_levels: dict = field(
        default_factory=lambda: {"feature": [UNIT, INTEGRATION], "bug": [INTEGRATION], "hotfix": [INTEGRATION]}
    )

    def required_for(self, task_type: str) -> list[str]:
        return list(self.required_levels.get(task_type, []))
