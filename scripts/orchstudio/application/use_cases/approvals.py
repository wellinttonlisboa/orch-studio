"""Human gates: approval and rejection of artifacts."""

from __future__ import annotations

import difflib
from dataclasses import dataclass

from ...domain import vocabulary as voc
from ...domain.enums import ArtifactKind
from ...domain.flows import SPECIFICATION, artifact_kind
from ...domain.identifiers import TraceId
from ...domain.lint import LintReport
from ...domain.policies import ApprovalPolicy
from ...domain.questions import parse as parse_questions
from ..errors import FlowError
from ..ports import Clock, EventLog, SnapshotStore, TaskRepository, VersionControl
from .quality import TaskLinter


@dataclass
class ApprovalResult:
    target: str
    skipped: bool = False
    edit_ratio: float | None = None


class ApprovalRejected(FlowError):
    def __init__(self, target: str, report: LintReport):
        super().__init__(f"not approved: {target}", report.errors + report.warnings)


class ApproveArtifact:
    def __init__(
        self,
        repo: TaskRepository,
        linter: TaskLinter,
        vcs: VersionControl,
        snapshots: SnapshotStore,
        events: EventLog,
        clock: Clock,
        policy: ApprovalPolicy,
    ):
        self._repo, self._linter, self._vcs = repo, linter, vcs
        self._snapshots, self._events, self._clock, self._policy = snapshots, events, clock, policy

    def pending(self, card: str) -> list[tuple[str, str]]:
        """What orch approve <card> without a target would approve: (target, what the developer is approving)."""
        task = self._repo.load(card)
        out = []
        for target in task.awaiting_approval():
            if target == "plan":
                names = [task.documents[k].name for k in SPECIFICATION[task.type] if k in task.documents]
                out.append((target, ", ".join(names)))
                continue
            kind = artifact_kind(target)
            doc = task.documents.get(kind) if kind else task.prompts.get(target)
            version = f" (skill {doc.get('skill')} {doc.get('skill_version')})" if doc and doc.get("skill") else ""
            out.append((target, (doc.name if doc else target) + version))
        return out

    def execute(
        self, card: str, target: str | None, agent_session: bool, via: str = "terminal"
    ) -> list[ApprovalResult]:
        """agent_session: an agent drives this process and the developer gave no grant in the chat (always refused).
        via: how the developer approved (terminal, typed /orch-approve, chose Aprovar), recorded in the event."""
        approver = self._guard(agent_session)
        self._via = via
        task = self._repo.load(card)
        if target is None:
            chosen = task.awaiting_approval()
            if not chosen:
                raise FlowError(f"nothing waiting for a developer at stage {task.stage()}; run: orch run {card}")
        else:
            chosen = [task.resolve_target(target)]
        targets = []
        for t in chosen:
            targets += [k.value for k in SPECIFICATION[task.type]] if t == "plan" else [t]
        return [self._approve_one(card, t, approver) for t in targets]

    def _guard(self, agent_session: bool) -> str:
        if agent_session:
            raise FlowError(
                "agents do not approve: in Claude Code the developer types /orch-approve <card> or chooses "
                "Aprovar; under the orchestrator (ORCH_AGENT) a developer approves in their own terminal"
            )
        name, email = self._vcs.user_name(), self._vcs.user_email()
        if self._policy.is_bot(name) or self._policy.is_bot(email):
            raise FlowError(f"git user '{name}' is a bot; only developers approve")
        if not self._policy.is_approver(name, email):
            raise FlowError(f"'{name}' is not in the approvers list of .orch/config.json")
        return name

    def _approve_one(self, card: str, target: str, approver: str) -> ApprovalResult:
        task = self._repo.load(card)
        kind = artifact_kind(target)
        if kind is not None:
            if task.skipped(kind):
                return ApprovalResult(target, skipped=True)
            report = self._linter.lint(task, strict_for={kind})
        else:
            prompt_id = str(TraceId.parse(target)) if target.upper().startswith("PROMPT-") else None
            if not prompt_id or prompt_id not in task.prompts:
                raise FlowError(f"unknown target: {target} (use an artifact name, spec or PROMPT-n)")
            report = self._linter.lint(task)
            prompt = task.prompts[prompt_id]
            if prompt.has_section(voc.OPEN_QUESTIONS) and any(
                q.open for q in parse_questions(prompt.section(voc.OPEN_QUESTIONS))[0]
            ):
                report.error(prompt.name, f"open question(s): answer them first (orch answer {card} or /orch-run)")
            if not task.approved(ArtifactKind.TASKS):
                report.error(prompt.name, "gate: plan must be approved first")
            target = prompt_id
        if not report.ok:
            raise ApprovalRejected(target, report)
        ratio = self._edit_ratio(card, target)
        self._repo.update_frontmatter(
            card, target, {"status": "approved", "approved_by": approver, "approved_at": self._clock.now()}
        )
        fm = self._repo.load(card)
        doc = fm.documents.get(kind) if kind else fm.prompts.get(target)
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "approve",
                "artifact": target,
                "skill": doc.get("skill") if doc else None,
                "skill_version": doc.get("skill_version") if doc else None,
                "edit_ratio": ratio,
                "actor": approver,
                "via": getattr(self, "_via", "terminal"),
            },
        )
        return ApprovalResult(target, edit_ratio=ratio)

    def _edit_ratio(self, card: str, target: str) -> float | None:
        before = self._snapshots.load(card, target)
        if before is None:
            return None
        after = self._repo.read(card, target)
        return round(1 - difflib.SequenceMatcher(None, _body(before), _body(after)).ratio(), 3)


class RejectArtifact:
    def __init__(self, repo: TaskRepository, vcs: VersionControl, events: EventLog, clock: Clock):
        self._repo, self._vcs, self._events, self._clock = repo, vcs, events, clock

    def execute(self, card: str, target: str, reason: str) -> None:
        task = self._repo.load(card)
        target = task.resolve_target(target)
        kind = artifact_kind(target)
        doc = task.documents.get(kind) if kind else task.prompts.get(target)
        self._repo.update_frontmatter(card, target, {"status": "draft", "approved_by": None, "approved_at": None})
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "reject",
                "artifact": target,
                "skill": doc.get("skill") if doc else None,
                "skill_version": doc.get("skill_version") if doc else None,
                "note": reason,
                "actor": self._vcs.user_name(),
            },
        )


def _body(text: str) -> str:
    if text.startswith("---"):
        parts = text.split("\n---", 1)
        if len(parts) == 2:
            return parts[1]
    return text
