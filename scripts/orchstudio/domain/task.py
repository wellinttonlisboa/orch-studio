"""Task aggregate: the artifacts of one card and the rules that decide where it is in the flow."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from . import identifiers as ids
from . import vocabulary as voc
from .code_quality import CodeScan
from .document import Document, Item, table_cells
from .enums import ArtifactKind as A
from .enums import FindingSeverity, FindingStatus, StepStatus, TaskType, TestResult
from .flows import ENTRY, FLOWS, PRODUCER, PROMPTS_REQUIRED, SPECIFICATION
from .policies import FlowPolicy
from .rollout import Rollout, validation_items
from .testing import MANUAL, NOT_AUTOMATED, TEST_LEVELS, SuiteRun, TestCaseSpec, latest_results
from .tracks import Track, size_of, track_for

ANALYSIS_REQUIRED, ANALYSIS_SKIP = "required", "skip"  # values of the analysis field of a feature's spec


@dataclass(frozen=True)
class Step:
    id: str
    title: str
    status: str | None
    depends_on: tuple[str, ...]
    criteria: tuple[str, ...]
    tests: tuple[str, ...]

    @property
    def done(self) -> bool:
        return self.status == StepStatus.DONE.value


@dataclass(frozen=True)
class Finding:
    id: str
    line: str
    severity: str | None
    status: str | None
    step: str | None

    @property
    def blocking_and_open(self) -> bool:
        return self.status == FindingStatus.OPEN.value and self.severity in (
            FindingSeverity.BLOCKER.value,
            FindingSeverity.MAJOR.value,
        )

    @property
    def needs_code(self) -> bool:
        """A finding tagged [config] or [env] is about configuration or environment: code cannot fix it, so it goes to
        a developer instead of a fix round."""
        return not re.search(r"\[(config|env)\]", self.line, re.I)


@dataclass(frozen=True)
class TestOutcome:
    __test__ = False
    case: str
    result: str | None
    defects: tuple[str, ...]


@dataclass
class Task:
    card: str
    documents: dict[A, Document]
    prompts: dict[str, Document] = field(default_factory=dict)
    passing_evidence: set[str] = field(default_factory=set)
    policy: FlowPolicy = field(default_factory=FlowPolicy)
    test_runs: list[SuiteRun] = field(default_factory=list)
    code_scans: list[CodeScan] = field(default_factory=list)
    rollout: Rollout = field(default_factory=Rollout)

    # ---------------------------------------------------------- type and flow
    @property
    def type(self) -> TaskType:
        if A.FEATURE in self.documents:
            value = self.documents[A.FEATURE].get("type") or TaskType.FEATURE.value
            return TaskType(value) if TaskType.has(value) else TaskType.FEATURE
        if A.BUG in self.documents:
            value = self.documents[A.BUG].get("type")
            return TaskType.HOTFIX if value == TaskType.HOTFIX.value else TaskType.BUG
        return TaskType.FEATURE

    @property
    def flow(self) -> tuple[A, ...]:
        return FLOWS[self.type]

    @property
    def entry_kind(self) -> A:
        return ENTRY[self.type]

    @property
    def entry(self) -> Document | None:
        return self.documents.get(self.entry_kind)

    @property
    def size(self) -> str:
        return size_of(self.entry.get("size") if self.entry else None)

    @property
    def track(self) -> Track:
        return track_for(self.size)

    @property
    def needs_prompts(self) -> bool:
        return PROMPTS_REQUIRED[self.type] and self.track.prompts

    @property
    def analysis_skipped(self) -> bool:
        """A feature skips the technical analysis only when its spec says so explicitly (analysis: skip), with a reason."""
        doc = self.documents.get(A.FEATURE)
        return bool(doc) and str(doc.get("analysis") or ANALYSIS_REQUIRED).strip().lower() == ANALYSIS_SKIP

    def doc(self, kind: A) -> Document | None:
        return self.documents.get(kind)

    def skipped(self, kind: A) -> bool:
        if kind not in self.flow:
            return True
        if self.type is TaskType.FEATURE:
            return (
                kind is A.ANALYSIS and (self.analysis_skipped or not self.track.analysis) and kind not in self.documents
            )
        return False

    def status(self, kind: A) -> str | None:
        if kind in self.documents:
            return self.documents[kind].status
        return "skipped" if self.skipped(kind) else None

    def approved(self, kind: A) -> bool:
        return self.status(kind) in ("approved", "skipped")

    def predecessors(self, kind: A) -> list[A]:
        if kind not in self.flow:
            return []
        position = self.flow.index(kind)
        for previous in reversed(self.flow[:position]):
            if not self.skipped(previous):
                return [previous]
        return []

    # ---------------------------------------------------------- content
    def acceptance_criteria(self) -> dict[str, Item]:
        entry = self.entry
        return entry.items(voc.ACCEPTANCE_CRITERIA, ids.ACCEPTANCE_CRITERION) if entry else {}

    def validation_items(self) -> list[str]:
        """What the developer validates in homologação: each acceptance criterion and the regression."""
        return validation_items([str(i) for i in sorted(ids.TraceId.parse(k) for k in self.acceptance_criteria())])

    def decisions(self) -> dict[str, Item]:
        doc = self.doc(A.ANALYSIS)
        return doc.items(voc.DECISIONS, ids.DECISION) if doc else {}

    def test_case_source(self) -> tuple[A | None, Document | None]:
        if self.type in (TaskType.BUG, TaskType.HOTFIX):
            return A.BUG, self.doc(A.BUG)
        return A.TEST_DESIGN, self.doc(A.TEST_DESIGN)

    def test_cases(self) -> dict[str, Item]:
        _, doc = self.test_case_source()
        return doc.items(voc.TEST_CASES, ids.TEST_CASE) if doc else {}

    def test_case_specs(self) -> dict[str, TestCaseSpec]:
        """Table columns: | ID | Critério | Nível | Cenário | Automatizado |. The level cell is found by value."""
        out = {}
        for tid, item in self.test_cases().items():
            cells = table_cells(item.line)
            position = next((i for i, c in enumerate(cells) if c.lower() in TEST_LEVELS), None)
            level = cells[position].lower() if position is not None else None
            scenario = cells[position + 1] if position is not None and position + 1 < len(cells) else ""
            flag = cells[-1].strip().lower() if len(cells) > (position or 0) + 2 else ""
            automated = level is not None and level != MANUAL and flag not in NOT_AUTOMATED
            out[tid] = TestCaseSpec(tid, tuple(item.refs_of(ids.ACCEPTANCE_CRITERION)), level, scenario, automated)
        return out

    def latest_run_results(self) -> dict[str, tuple[str, str, str]]:
        return latest_results(self.test_runs)

    def steps(self) -> dict[str, Step]:
        doc = self.doc(A.TASKS)
        if not doc:
            return {}
        out = {}
        for sid, item in doc.items(voc.STEPS, ids.TASK).items():
            cells = table_cells(item.line)
            out[sid] = Step(
                id=sid,
                title=cells[1] if len(cells) > 1 else "",
                status=next((c for c in cells if StepStatus.has(c)), None),
                depends_on=tuple(item.refs_of(ids.TASK)),
                criteria=tuple(item.refs_of(ids.ACCEPTANCE_CRITERION)),
                tests=tuple(item.refs_of(ids.TEST_CASE)),
            )
        return out

    def deviations(self) -> dict[str, Item]:
        doc = self.doc(A.TASKS)
        return doc.items(voc.DEVIATIONS, ids.DEVIATION) if doc else {}

    def findings(self) -> dict[str, Finding]:
        doc = self.doc(A.REVIEW)
        if not doc:
            return {}
        out = {}
        for fid, item in doc.items(voc.FINDINGS, ids.FINDING).items():
            tags = [t.lower() for t in re.findall(r"\[([A-Za-z]+)\]", item.line)]
            out[fid] = Finding(
                id=fid,
                line=item.line,
                severity=next((t for t in tags if FindingSeverity.has(t)), None),
                status=next((t for t in tags if FindingStatus.has(t)), None),
                step=next(iter(item.refs_of(ids.TASK)), None),
            )
        return out

    def results(self) -> dict[str, TestOutcome]:
        doc = self.doc(A.TEST_REPORT)
        if not doc:
            return {}
        out = {}
        for line in doc.section(voc.RESULTS):
            cases = [i for i in ids.ids_in(line) if ids.kind_of(i) == ids.TEST_CASE]
            if cases:
                out[cases[0]] = TestOutcome(
                    case=cases[0],
                    result=next((c for c in table_cells(line) if TestResult.has(c)), None),
                    defects=tuple(i for i in ids.ids_in(line) if ids.kind_of(i) == ids.DEFECT),
                )
        return out

    def defects(self) -> dict[str, Item]:
        doc = self.doc(A.TEST_REPORT)
        return doc.items(voc.DEFECTS, ids.DEFECT) if doc else {}

    def actions(self) -> dict[str, Item]:
        doc = self.doc(A.POSTMORTEM)
        return doc.items(voc.ACTIONS, ids.ACTION) if doc else {}

    def prompt_for(self, step: str) -> Document | None:
        return next((b for b in self.prompts.values() if b.get("step") == step), None)

    # ---------------------------------------------------------- state machine
    def stage(self) -> str:
        for kind in self.flow:
            if self.skipped(kind):
                continue
            if kind is A.REVIEW:
                steps = self.steps()
                if not steps or any(not s.done for s in steps.values()):
                    if self.needs_prompts and (
                        not self.prompts or any(b.status == "draft" for b in self.prompts.values())
                    ):
                        return "prompt"
                    return "implement"
            if not self.approved(kind):
                return PRODUCER[kind]
        return "done"

    def awaiting_approval(self) -> list[str]:
        """What a developer can approve right now, as orch approve targets. Empty while a skill still has to write."""
        stage = self.stage()
        if stage == "implement":
            return []
        if stage == "prompt":
            pending = [s for s in self.steps().values() if not s.done]
            if not pending or any(not self.prompt_for(s.id) for s in pending):
                return []
            return sorted(str(b.get("id") or b.name) for b in self.prompts.values() if b.status == "draft")
        spec = [k for k in SPECIFICATION[self.type] if not self.skipped(k)]
        for kind in self.flow:
            if self.skipped(kind) or self.approved(kind):
                continue
            if kind in spec:
                return ["plan"] if all(k in self.documents for k in spec) else []
            return [kind.value] if kind in self.documents else []
        return []

    def resolve_target(self, target: str) -> str:
        """Accepts the generic names of gate 1: spec (the file), entrada, or the task type (hotfix approves bug.md)."""
        if target.lower() in ("spec", "entrada", "entry", self.type.value):
            return self.entry_kind.value
        return target

    def next_unblocked_step(self) -> Step | None:
        steps = self.steps()
        for step in steps.values():
            if not step.done and all(steps.get(d) and steps[d].done for d in step.depends_on):
                return step
        return None
