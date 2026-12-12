"""Trace identifiers (CRITERION-1, DECISION-2, TEST-3, TASK-4, ...): value objects that link artifacts together.

Each id is a whole English word, so whoever reads CRITERION-1 or FINDING-2 knows what it is without a legend.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

ACCEPTANCE_CRITERION = "CRITERION"
ACTION = "ACTION"
PROMPT = "PROMPT"
BUSINESS_RULE = "RULE"
DECISION = "DECISION"
DEFECT = "DEFECT"
DEVIATION = "DEVIATION"
FINDING = "FINDING"
TASK = "TASK"
TEST_CASE = "TEST"

KINDS = (ACCEPTANCE_CRITERION, ACTION, PROMPT, BUSINESS_RULE, DECISION, DEFECT, DEVIATION, FINDING, TASK, TEST_CASE)

_PATTERN = re.compile(r"\b(" + "|".join(sorted(KINDS, key=len, reverse=True)) + r")-(\d+)\b")


@dataclass(frozen=True, order=True)
class TraceId:
    kind: str
    number: int

    def __str__(self) -> str:
        return f"{self.kind}-{self.number}"

    @classmethod
    def parse(cls, text: str) -> "TraceId":
        found = cls.find_all(text)
        if not found:
            raise ValueError(f"no trace id in {text!r}")
        return found[0]

    @classmethod
    def find_all(cls, text: str) -> list["TraceId"]:
        return [cls(kind, int(num)) for kind, num in _PATTERN.findall(text)]


def ids_in(text: str) -> list[str]:
    """Normalized string ids found in a text, in order (TASK-01 -> TASK-1)."""
    return [str(t) for t in TraceId.find_all(text)]


def kind_of(trace_id: str) -> str:
    return trace_id.split("-")[0]
