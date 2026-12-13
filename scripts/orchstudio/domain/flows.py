"""Flow definitions: which artifacts each task type goes through, in order, and who produces them."""

from __future__ import annotations

from . import identifiers as ids
from . import vocabulary as voc
from .enums import ArtifactKind as A
from .enums import TaskType as T

# The name the code and the templates use for each artifact: its kind. spec.md holds a feature or a bug;
# plan.md, review.md and release.md hold several artifacts, one part each.
ARTIFACT_FILES: dict[A, str] = {kind: f"{kind.value}.md" for kind in A}

# The file each artifact lives in. Artifacts read and approved together share a file, one part (an H1 heading)
# each: plan.md holds the technical analysis and the test plan; review.md the code review, the test report and
# the verdict; release.md the release and the postmortem.
DOCUMENTS: dict[A, str] = {
    A.FEATURE: "spec.md",
    A.BUG: "spec.md",
    A.ANALYSIS: "plan.md",
    A.TEST_DESIGN: "plan.md",
    A.TASKS: "tasks.md",
    A.REVIEW: "review.md",
    A.TEST_REPORT: "review.md",
    A.SIGNOFF: "review.md",
    A.RELEASE: "release.md",
    A.POSTMORTEM: "release.md",
}

# The H1 heading that opens each part of a shared file, in the order the parts appear.
PART_TITLES: dict[A, str] = {
    A.ANALYSIS: "Análise técnica",
    A.TEST_DESIGN: "Plano de testes",
    A.REVIEW: "Code review",
    A.TEST_REPORT: "Relatório de testes",
    A.SIGNOFF: "Parecer de finalização",
    A.RELEASE: "Release",
    A.POSTMORTEM: "Postmortem",
}


def document_of(kind: A) -> str:
    return DOCUMENTS[kind]


def parts_of(document: str) -> list[A]:
    """The artifacts that share a file, in their order; empty when the file holds a single artifact."""
    kinds = [k for k, name in DOCUMENTS.items() if name == document and k in PART_TITLES]
    return kinds if len(kinds) > 1 else []


def location(kind: A) -> str:
    """Where a developer finds an artifact: "plan.md (Plano de testes)", or just the file when it holds one."""
    document = DOCUMENTS[kind]
    return f"{document} ({PART_TITLES[kind]})" if parts_of(document) else document


def logical_file(filename: str) -> A | None:
    """The artifact a logical file name (analysis.md, test-report.md...) stands for."""
    return next((k for k, name in ARTIFACT_FILES.items() if name == filename), None)


# The skill that writes each artifact; it is also the name of the stage. Skills are verbs, in the order of the flow
# (domain/renames.py): specify writes spec.md, plan the technical analysis of plan.md, triage the spec of a bug.
PRODUCER: dict[A, str] = {
    A.FEATURE: "specify",
    A.BUG: "triage",
    A.ANALYSIS: "plan",
    A.TEST_DESIGN: "test-design",
    A.TASKS: "tasks",
    A.REVIEW: "review",
    A.TEST_REPORT: "test-report",
    A.SIGNOFF: "signoff",
    A.RELEASE: "release",
    A.POSTMORTEM: "postmortem",
}

FLOWS: dict[T, tuple[A, ...]] = {
    T.FEATURE: (A.FEATURE, A.ANALYSIS, A.TEST_DESIGN, A.TASKS, A.REVIEW, A.TEST_REPORT, A.SIGNOFF, A.RELEASE),
    T.BUG: (A.BUG, A.TASKS, A.REVIEW, A.TEST_REPORT, A.SIGNOFF, A.RELEASE),
    T.HOTFIX: (A.BUG, A.TASKS, A.REVIEW, A.TEST_REPORT, A.SIGNOFF, A.RELEASE, A.POSTMORTEM),
}

ENTRY: dict[T, A] = {T.FEATURE: A.FEATURE, T.BUG: A.BUG, T.HOTFIX: A.BUG}

# Artifacts approved together at gate 2 by "approve <card> plan" (gate 1, "approve <card> spec", is spec.md).
SPECIFICATION: dict[T, tuple[A, ...]] = {
    T.FEATURE: (A.ANALYSIS, A.TEST_DESIGN, A.TASKS),
    T.BUG: (A.TASKS,),
    T.HOTFIX: (A.TASKS,),
}

PROMPTS_REQUIRED: dict[T, bool] = {T.FEATURE: True, T.BUG: True, T.HOTFIX: False}

# Where each kind of trace id is born: file -> {section heading: id kind}.
DEFINITIONS: dict[str, dict[str, str]] = {
    "feature.md": {voc.ACCEPTANCE_CRITERIA: ids.ACCEPTANCE_CRITERION},
    "bug.md": {voc.ACCEPTANCE_CRITERIA: ids.ACCEPTANCE_CRITERION, voc.TEST_CASES: ids.TEST_CASE},
    "analysis.md": {voc.DECISIONS: ids.DECISION},
    "test-design.md": {voc.TEST_CASES: ids.TEST_CASE},
    "tasks.md": {voc.STEPS: ids.TASK, voc.DEVIATIONS: ids.DEVIATION},
    "review.md": {voc.FINDINGS: ids.FINDING},
    "test-report.md": {voc.DEFECTS: ids.DEFECT},
    "postmortem.md": {voc.ACTIONS: ids.ACTION},
}


def artifact_kind(value: str) -> A | None:
    return A(value) if A.has(value) else None
