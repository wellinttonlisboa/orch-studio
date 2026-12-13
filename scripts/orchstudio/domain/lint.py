"""Lint: the automatic gates. Each rule is a small class; new rules are added without touching others."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Protocol

from . import vocabulary as voc
from .enums import ArtifactKind as A
from .enums import ArtifactStatus, BugSeverity, FindingSeverity, FindingStatus, StepStatus, TaskType, Verdict
from .flows import ARTIFACT_FILES, ENTRY, location
from .questions import parse as parse_questions
from .task import ANALYSIS_REQUIRED, ANALYSIS_SKIP, Task
from .testing import TEST_LEVELS
from .timeutil import hours_between

REQUIRED_KEYS = ("id", "card_id", "artifact", "status", "template_version")


@dataclass
class LintReport:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def error(self, where: str, message: str) -> None:
        self.errors.append(f"ERROR  {where}: {message}")

    def warning(self, where: str, message: str) -> None:
        self.warnings.append(f"WARN   {where}: {message}")

    def expect(self, condition: bool, strict: bool, where: str, message: str) -> None:
        if not condition:
            (self.error if strict else self.warning)(where, message)

    @property
    def ok(self) -> bool:
        return not self.errors


@dataclass
class LintContext:
    task: Task
    headings: dict[str, list[str]]
    now: str
    strict_for: frozenset = frozenset()
    strict_all: bool = False
    released_skills: dict = field(default_factory=dict)  # skill -> released versions
    code_scan_required: bool = False
    gate_policy: object = None

    def strict(self, kind: A) -> bool:
        doc = self.task.doc(kind)
        return self.strict_all or kind in self.strict_for or bool(doc and doc.is_approved)


class Rule(Protocol):
    def check(self, ctx: LintContext, report: LintReport) -> None: ...


def _file(kind: A) -> str:
    """Where a developer finds the artifact: its document, and its part in a shared one."""
    return location(kind)


def check_approval_fields(where: str, fm: dict, ctx: LintContext, report: LintReport) -> None:
    if fm.get("status") != ArtifactStatus.APPROVED.value:
        return
    who = fm.get("approved_by")
    policy = ctx.task.policy.approval
    if not (who and fm.get("approved_at")):
        report.error(where, "approved without approved_by/approved_at; approve with 'orch approve'")
    elif policy.is_bot(who):
        report.error(where, f"approved by a bot ({who}); only developers approve")
    elif not policy.is_approver(who):
        report.error(where, f"{who} is not in the approvers list")


# Sections a later stage fills (the build writes deviations and the execution log of the plan) and sections that
# may stay empty (no open question): present from the template, but never "empty" errors when approving.
FILLED_LATER = {A.TASKS: (voc.DEVIATIONS, voc.EXECUTION_LOG)}
# The checklist, the principles check and the convergence log exist only on the tracks that run them.
MAY_BE_EMPTY = (voc.OPEN_QUESTIONS, voc.REQUIREMENT_CHECKLIST, voc.PRINCIPLES_CHECK, voc.CONVERGENCE)


class ArtifactShapeRule:
    """Frontmatter, status, approval fields, template sections and gate order."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        for kind, doc in task.documents.items():
            where = _file(kind)
            if kind not in task.flow:
                report.warning(where, f"artifact is not part of a {task.type.value} flow")
                continue
            for key in REQUIRED_KEYS:
                if doc.get(key) in (None, ""):
                    report.error(where, f"frontmatter is missing '{key}'")
            if not ArtifactStatus.has(doc.status):
                report.error(where, f"invalid status '{doc.status}' (use {', '.join(ArtifactStatus.values())})")
            check_approval_fields(where, doc.frontmatter, ctx, report)
            strict = ctx.strict(kind)
            # Questions first: a draft that still asks something that changes the rest may leave the rest empty.
            asking = not doc.is_approved and any(q.open for q in parse_questions(doc.section(voc.OPEN_QUESTIONS))[0])
            for heading in ctx.headings.get(ARTIFACT_FILES[kind], []):
                if not doc.has_section(heading):
                    if heading not in MAY_BE_EMPTY:  # artifacts made before the section existed stay valid
                        report.error(where, f"required section missing: '## {heading}'")
                elif heading not in MAY_BE_EMPTY and heading not in FILLED_LATER.get(kind, ()) and not asking:
                    report.expect(bool(doc.section(heading)), strict, where, f"empty section: '## {heading}'")
            if doc.is_approved or kind in ctx.strict_for:
                for previous in task.predecessors(kind):
                    if not task.approved(previous):
                        report.error(where, f"gate: '{previous.value}' must be approved first")


class LengthRule:
    """Soft size budget of each artifact by the task's size (domain/tracks.py): above it, the lint warns. Words are
    counted outside the frontmatter and HTML comments."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        limits = task.track.words
        docs = [(k.value, _file(k), d) for k, d in task.documents.items()]
        docs += [("prompt", f"prompts/{d.name}", d) for d in task.prompts.values()]
        for name, where, doc in docs:
            limit = limits.get(name)
            if not limit:
                continue
            words = len(re.sub(r"<!--.*?-->", "", doc.body, flags=re.S).split())
            if words > limit:
                report.warning(
                    where,
                    f"{words} words, above the {limit} of a {task.size} card: cite ids (CRITERION-n, "
                    f"TASK-n) instead of restating them and cut what the next skill does not need",
                )


class SkillVersionRule:
    """Every artifact names a released version of the skill that produced it, so metrics compare versions."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        if not ctx.released_skills:
            return
        task = ctx.task
        docs = [(_file(k), k, d) for k, d in task.documents.items()] + [
            (f"prompts/{d.name}", None, d) for d in task.prompts.values()
        ]
        for where, kind, doc in docs:
            skill, version = doc.get("skill"), str(doc.get("skill_version") or "")
            if not skill or skill not in ctx.released_skills:
                continue
            if version not in ctx.released_skills[skill]:
                strict = ctx.strict(kind) if kind else doc.is_approved
                report.expect(
                    False,
                    strict,
                    where,
                    f"skill_version '{version}' is not a released version of {skill} "
                    f"(released: {', '.join(sorted(ctx.released_skills[skill]))})",
                )


class EntryRule:
    """Task or bug: criteria, open questions, the analysis decision and severity."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        if task.entry is None:
            return
        kind = ENTRY[task.type]
        where, strict = _file(kind), ctx.strict(kind)
        report.expect(bool(task.acceptance_criteria()), strict, where, "no acceptance criteria (CRITERION-n)")
        if task.type is TaskType.FEATURE:
            choice = str(task.entry.get("analysis") or ANALYSIS_REQUIRED).strip().lower()
            if choice not in (ANALYSIS_REQUIRED, ANALYSIS_SKIP):
                report.error(where, f"analysis must be '{ANALYSIS_REQUIRED}' or '{ANALYSIS_SKIP}', not '{choice}'")
            elif choice == ANALYSIS_SKIP and not str(task.entry.get("analysis_skip_reason") or "").strip():
                report.error(where, "analysis: skip needs analysis_skip_reason (why no technical analysis is needed)")
        if task.type in (TaskType.BUG, TaskType.HOTFIX) and not BugSeverity.has(task.entry.get("severity")):
            report.error(where, "severity must be S1, S2, S3 or S4")


class _ReferenceChecker:
    @staticmethod
    def unknown(ctx: LintContext, report: LintReport, refs, known, where: str, label: str) -> None:
        for ref in refs:
            if ref not in known:
                report.error(where, f"{label} references {ref}, which does not exist")


class QuestionsRule:
    """Every "Dúvidas em aberto" section: questions in the QUESTION-n format, none open when approving."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        sources = [(_file(kind), ctx.strict(kind), doc) for kind, doc in task.documents.items()]
        sources += [(f"prompts/{doc.name}", False, doc) for doc in task.prompts.values()]
        for where, strict, doc in sources:
            if not doc.has_section(voc.OPEN_QUESTIONS):
                stray_questions = [
                    l for h in doc.sections for l in doc.section(h) if re.match(r"^\s*-\s*\*\*QUESTION-\d+\*\*", l)
                ]
                for line in stray_questions[:3]:
                    report.error(
                        where,
                        f"questions go in '## {voc.OPEN_QUESTIONS}' (add the section; orch questions "
                        f"and orch answer read only there): {line.strip()[:60]}",
                    )
                continue
            questions, stray = parse_questions(doc.section(voc.OPEN_QUESTIONS))
            elsewhere = [
                l
                for h in doc.sections
                if h != voc.OPEN_QUESTIONS
                for l in doc.section(h)
                if re.match(r"^\s*-\s*\*\*QUESTION-\d+\*\*", l)
            ]
            for line in elsewhere[:3]:
                report.error(
                    where,
                    f"questions go in '## {voc.OPEN_QUESTIONS}' (orch questions and orch answer read "
                    f"only there): {line.strip()[:60]}",
                )
            for line in stray[:3]:
                report.expect(
                    False,
                    strict,
                    where,
                    f"write each question as '- **QUESTION-n** [open] ...' (or 'Nenhuma'): {line[:60]}",
                )
            pending = [q.id for q in questions if q.open]
            report.expect(
                not pending,
                strict,
                where,
                f"open question(s) {', '.join(pending)}: answer with orch answer {task.card} or /orch-run",
            )
            for q in questions:
                if not q.open and not q.answer:
                    report.error(where, f"{q.id} is marked answered without a '- resposta:' line")


class AnalysisRule(_ReferenceChecker):
    def check(self, ctx: LintContext, report: LintReport) -> None:
        if A.ANALYSIS not in ctx.task.documents:
            return
        strict, criteria = ctx.strict(A.ANALYSIS), ctx.task.acceptance_criteria()
        decisions = ctx.task.decisions()
        report.expect(bool(decisions), strict, _file(A.ANALYSIS), "no decisions (DECISION-n)")
        for did, item in decisions.items():
            refs = item.refs_of("CRITERION")
            self.unknown(ctx, report, refs, criteria, _file(A.ANALYSIS), did)
            report.expect(bool(refs), strict, _file(A.ANALYSIS), f"{did} does not reference an acceptance criterion")


class TestCasesRule(_ReferenceChecker):
    __test__ = False

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        kind, doc = task.test_case_source()
        if doc is None:
            return
        where, strict = _file(kind), ctx.strict(kind)
        cases, criteria = task.test_cases(), task.acceptance_criteria()
        report.expect(bool(cases), strict, where, "no test cases (TEST-n)")
        for tid, item in cases.items():
            refs = item.refs_of("CRITERION")
            self.unknown(ctx, report, refs, criteria, where, tid)
            report.expect(bool(refs), strict, where, f"{tid} does not reference an acceptance criterion")
        covered = {r for item in cases.values() for r in item.refs}
        for ac in criteria:
            report.expect(ac in covered, strict, where, f"{ac} has no test case")


class TestLevelsRule:
    """Every case has a level; the levels the policy requires exist; no criterion relies only on manual tests."""

    __test__ = False

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        kind, doc = task.test_case_source()
        if doc is None:
            return
        where, strict = _file(kind), ctx.strict(kind)
        specs = task.test_case_specs()
        if not specs:
            return
        for tid, spec in specs.items():
            if spec.level is None:
                report.error(where, f"{tid} has no level ({', '.join(TEST_LEVELS)})")
        levels = {s.level for s in specs.values() if s.automated}
        for level in task.policy.test.required_for(task.type.value):
            report.expect(
                level in levels,
                strict,
                where,
                f"no automated {level} test case; a {task.type.value} requires {level} tests",
            )
        for ac in task.acceptance_criteria():
            covering = [s for s in specs.values() if ac in s.criteria]
            if covering and all(not s.automated for s in covering):
                report.expect(False, strict, where, f"{ac} is covered only by manual cases; automate at least one")


class PlanRule(_ReferenceChecker):
    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        if A.TASKS not in task.documents:
            return
        strict, steps = ctx.strict(A.TASKS), task.steps()
        criteria, cases = task.acceptance_criteria(), task.test_cases()
        report.expect(bool(steps), strict, _file(A.TASKS), "no steps (TASK-n)")
        limit = task.policy.max_plan_steps
        if limit and len(steps) > limit:
            report.warning(
                _file(A.TASKS), f"{len(steps)} steps, more than max_plan_steps ({limit}): consider splitting the card"
            )
        for sid, step in steps.items():
            self.unknown(ctx, report, step.criteria, criteria, _file(A.TASKS), sid)
            self.unknown(ctx, report, step.tests, cases, _file(A.TASKS), sid)
            for dep in step.depends_on:
                if dep not in steps:
                    report.error(_file(A.TASKS), f"{sid} references {dep}, which does not exist")
            if step.status is None:
                report.error(_file(A.TASKS), f"{sid} has no status ({', '.join(StepStatus.values())})")
            if not step.criteria:
                report.warning(_file(A.TASKS), f"{sid} covers no criterion; if it is extra scope, record a deviation")
            if step.done and sid not in task.passing_evidence:
                report.error(_file(A.TASKS), f"{sid} is done without passing evidence in evidence/{sid}.log")
        covered = {c for step in steps.values() for c in step.criteria}
        for ac in criteria:
            report.expect(ac in covered, strict, _file(A.TASKS), f"{ac} is not covered by any step")
        planned = {t for step in steps.values() for t in step.tests}
        for tid, spec in task.test_case_specs().items():
            if spec.automated:
                report.expect(tid in planned, strict, _file(A.TASKS), f"{tid} is automated but no step writes it")
        for dv, item in task.deviations().items():
            if not item.refs_of("TASK"):
                report.error(_file(A.TASKS), f"{dv} does not reference a step")


class PromptRule:
    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        steps, limit = task.steps(), task.policy.max_build_attempts
        for doc in task.prompts.values():
            where = f"prompts/{doc.name}"
            step = doc.get("step")
            if step and step not in steps:
                report.error(where, f"step {step} does not exist in tasks.md")
            if not ArtifactStatus.has(doc.status):
                report.error(where, f"invalid status '{doc.status}'")
            check_approval_fields(where, doc.frontmatter, ctx, report)
            if doc.is_approved:
                if doc.has_section(voc.OPEN_QUESTIONS) and any(
                    q.open for q in parse_questions(doc.section(voc.OPEN_QUESTIONS))[0]
                ):
                    report.error(where, "approved with open questions")
                if not task.approved(A.TASKS):
                    report.error(where, "gate: plan must be approved first")
            attempts = int(doc.get("attempts") or 0)
            step_done = bool(step in steps and steps[step].done)
            if attempts >= limit and doc.status != "blocked" and not step_done:
                report.error(where, f"{attempts} failed attempts; mark it blocked and escalate")


class ReviewRule:
    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        if A.REVIEW not in task.documents:
            return
        strict, steps = ctx.strict(A.REVIEW), task.steps()
        for fid, finding in task.findings().items():
            if finding.severity is None:
                report.error(_file(A.REVIEW), f"{fid} has no severity [{'|'.join(FindingSeverity.values())}]")
            if finding.status is None:
                report.error(_file(A.REVIEW), f"{fid} has no status [{'|'.join(FindingStatus.values())}]")
            if finding.step and finding.step not in steps:
                report.error(_file(A.REVIEW), f"{fid} references {finding.step}, which does not exist")
            if strict and finding.blocking_and_open:
                report.error(
                    _file(A.REVIEW),
                    f"{fid} ({finding.severity}) is still open; fix it in build or accept it with a reason",
                )
        if strict:
            for sid, step in steps.items():
                if not step.done:
                    report.error(_file(A.REVIEW), f"{sid} is not done yet")


class TestReportRule:
    __test__ = False

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        if A.TEST_REPORT not in task.documents:
            return
        strict, cases, steps = ctx.strict(A.TEST_REPORT), task.test_cases(), task.steps()
        results, defects = task.results(), task.defects()
        relevant = cases
        specs, runs = task.test_case_specs(), task.latest_run_results()
        for tid in relevant:
            report.expect(
                tid in results and bool(results[tid].result), strict, _file(A.TEST_REPORT), f"{tid} has no result"
            )
            spec = specs.get(tid)
            if spec and spec.automated:
                report.expect(
                    tid in runs,
                    strict,
                    _file(A.TEST_REPORT),
                    f"{tid} is automated but no test run reported it; run 'orch test-run'",
                )
        for tid, (result, suite, ran_at) in runs.items():
            written = results.get(tid)
            if written and written.result and written.result != result:
                report.error(
                    _file(A.TEST_REPORT),
                    f"{tid} says {written.result} but the last run ({suite}, {ran_at}) says {result}",
                )
        for tid, outcome in results.items():
            if cases and tid not in cases:
                report.error(_file(A.TEST_REPORT), f"{tid} does not exist in the test plan")
            if outcome.result == "failed" and not outcome.defects:
                report.error(_file(A.TEST_REPORT), f"{tid} failed without a defect (DEFECT-n)")
            for d in outcome.defects:
                if d not in defects:
                    report.error(_file(A.TEST_REPORT), f"{tid} references {d}, which does not exist")
        if strict:
            for sid, step in steps.items():
                if not step.done:
                    report.error(_file(A.TEST_REPORT), f"{sid} is not done yet")


class CodeScanRule:
    """The review needs a code scan. Blocking issues are enforced through their FINDING items (ReviewRule); any other
    quality gate failure (SonarQube conditions, a tool without report) blocks unless a developer accepted it in a
    FINDING marked [accepted] that mentions the quality gate."""

    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        if A.REVIEW not in task.documents or not ctx.code_scan_required:
            return
        strict = ctx.strict(A.REVIEW)
        if not task.code_scans:
            report.expect(False, strict, _file(A.REVIEW), f"no code scan yet; run: orch code-scan {task.card}")
            return
        latest = sorted(task.code_scans, key=lambda s: (s.ran_at, len(s.id), s.id))[-1]
        failures = [f for f in latest.gate_failures(ctx.gate_policy) if "issue(s)" not in f] if ctx.gate_policy else []
        accepted = any(
            f.status == FindingStatus.ACCEPTED.value and "quality gate" in f.line.lower()
            for f in task.findings().values()
        )
        for failure in failures:
            report.expect(accepted, strict, _file(A.REVIEW), f"quality gate failed in {latest.id}: {failure}")


class SignoffRule:
    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        doc = task.doc(A.SIGNOFF)
        if not doc:
            return
        strict, verdict = ctx.strict(A.SIGNOFF), doc.get("verdict")
        report.expect(
            Verdict.has(verdict), strict, _file(A.SIGNOFF), f"verdict must be one of: {', '.join(Verdict.values())}"
        )
        if not strict or verdict not in (Verdict.APPROVED.value, Verdict.APPROVED_WITH_RESERVATIONS.value):
            return
        cases, results, steps = task.test_cases(), task.results(), task.steps()
        scope = task.acceptance_criteria()
        for ac in scope:
            passing = [t for t, c in cases.items() if ac in c.refs and results.get(t) and results[t].result == "passed"]
            if not passing:
                report.error(_file(A.SIGNOFF), f"{ac} has no passing test case; the verdict cannot be approved")
        failed = [t for t, o in results.items() if o.result == "failed"]
        if failed and verdict == Verdict.APPROVED.value:
            report.error(
                _file(A.SIGNOFF), f"failed cases ({', '.join(failed)}); use approved_with_reservations or rejected"
            )


class ReleaseRule:
    FIELDS = (
        "homolog_version",
        "homolog_deployed_at",
        "validated_by",
        "environment",
        "version_tag",
        "deployed_at",
        "observed_until",
    )

    def check(self, ctx: LintContext, report: LintReport) -> None:
        doc = ctx.task.doc(A.RELEASE)
        if not doc:
            return
        strict = ctx.strict(A.RELEASE)
        for key in self.FIELDS:
            report.expect(doc.get(key) not in (None, ""), strict, _file(A.RELEASE), f"'{key}' is not filled")
        if doc.get("rollback") not in ("yes", "no"):
            report.error(_file(A.RELEASE), "rollback must be yes or no")


class PostmortemRule:
    def check(self, ctx: LintContext, report: LintReport) -> None:
        task = ctx.task
        release = task.doc(A.RELEASE)
        being_approved = A.POSTMORTEM in ctx.strict_for
        if (
            task.type is TaskType.HOTFIX
            and release
            and release.is_approved
            and not being_approved
            and not task.approved(A.POSTMORTEM)
        ):
            days = (hours_between(release.get("approved_at"), ctx.now) or 0) / 24
            limit = task.policy.postmortem_days
            message = f"postmortem pending for {days:.0f} day(s); deadline is {limit}"
            (report.error if days > limit else report.warning)(_file(A.POSTMORTEM), message)
        if task.doc(A.POSTMORTEM) and ctx.strict(A.POSTMORTEM) and not task.actions():
            report.error(_file(A.POSTMORTEM), "no actions (ACTION-n)")


DEFAULT_RULES: tuple[Rule, ...] = (
    QuestionsRule(),
    ArtifactShapeRule(),
    SkillVersionRule(),
    EntryRule(),
    AnalysisRule(),
    TestCasesRule(),
    TestLevelsRule(),
    PlanRule(),
    PromptRule(),
    LengthRule(),
    ReviewRule(),
    CodeScanRule(),
    TestReportRule(),
    SignoffRule(),
    ReleaseRule(),
    PostmortemRule(),
)


class Linter:
    def __init__(self, rules: tuple[Rule, ...] = DEFAULT_RULES):
        self._rules = rules

    def run(self, ctx: LintContext) -> LintReport:
        report = LintReport()
        for rule in self._rules:
            rule.check(ctx, report)
        return report
