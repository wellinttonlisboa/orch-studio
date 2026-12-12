"""Value sets of the ubiquitous language. Values are stored in artifacts, so they never change casually."""
from __future__ import annotations

from enum import Enum


class _ValueEnum(str, Enum):
    @classmethod
    def values(cls) -> list[str]:
        return [m.value for m in cls]

    @classmethod
    def has(cls, value) -> bool:
        return value in cls.values()


class TaskType(_ValueEnum):
    FEATURE = "feature"
    BUG = "bug"
    HOTFIX = "hotfix"


class ArtifactKind(_ValueEnum):
    FEATURE = "feature"
    BUG = "bug"
    ANALYSIS = "analysis"   # the technical analysis, first part of plan.md
    TEST_DESIGN = "test-design"
    TASKS = "tasks"
    REVIEW = "review"
    TEST_REPORT = "test-report"
    SIGNOFF = "signoff"
    RELEASE = "release"
    POSTMORTEM = "postmortem"


class ArtifactStatus(_ValueEnum):
    DRAFT = "draft"
    APPROVED = "approved"
    BLOCKED = "blocked"
    SUPERSEDED = "superseded"


class StepStatus(_ValueEnum):
    PENDING = "pending"
    DOING = "doing"
    DONE = "done"
    BLOCKED = "blocked"


class TestResult(_ValueEnum):
    __test__ = False  # not a test class
    PASSED = "passed"
    FAILED = "failed"
    BLOCKED = "blocked"
    SKIPPED = "skipped"


class Verdict(_ValueEnum):
    APPROVED = "approved"
    APPROVED_WITH_RESERVATIONS = "approved_with_reservations"
    REJECTED = "rejected"


class FindingSeverity(_ValueEnum):
    BLOCKER = "blocker"
    MAJOR = "major"
    MINOR = "minor"
    NIT = "nit"


class FindingStatus(_ValueEnum):
    OPEN = "open"
    FIXED = "fixed"
    ACCEPTED = "accepted"


class BugSeverity(_ValueEnum):
    S1 = "S1"
    S2 = "S2"
    S3 = "S3"
    S4 = "S4"
