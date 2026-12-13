"""Integrations: GitLab merge request approvals and the cards of the project management tool (tracker)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from ...domain import vocabulary as voc
from ...domain.enums import ArtifactKind
from ...domain.policies import ApprovalPolicy
from ..errors import FlowError
from ..ports import Clock, EventLog, IssueTracker, MergeRequestGateway, TaskRepository


class CheckMergeRequestApprovals:
    """CI gate: the merge request needs approvals from developers allowed by the policy, never from bots."""

    def __init__(self, gateway: MergeRequestGateway, policy: ApprovalPolicy):
        self._gateway, self._policy = gateway, policy

    def execute(self, minimum: int = 1) -> list[str]:
        developers = self._gateway.approvers()
        valid = [p for p in developers if self._policy.can_approve(p.get("username"), p.get("name"))]
        if len(valid) < minimum:
            names = ", ".join(p.get("username", "?") for p in developers) or "nobody"
            raise FlowError(f"the merge request needs {minimum} valid human approval(s); approved by: {names}")
        return [p.get("username", "?") for p in valid]


@dataclass
class IssueUpdate:
    issue_id: str
    notes: str
    status: object
    attachments: list[Path]


class SyncIssue:
    ATTACHABLE = (ArtifactKind.SIGNOFF, ArtifactKind.TEST_REPORT, ArtifactKind.REVIEW)

    def __init__(
        self,
        repo: TaskRepository,
        tracker: IssueTracker | None,
        status_by_stage: dict,
        events: EventLog,
        clock: Clock,
        card_pattern: str = r"(\d{2,})",
        journal=None,
    ):
        self._repo, self._tracker, self._status = repo, tracker, status_by_stage
        self._events, self._clock, self._pattern = events, clock, card_pattern
        self._journal = journal  # the activities of the card: which model ran each step (chosen at run time)

    def build(self, card: str, attach: bool) -> IssueUpdate:
        task = self._repo.load(card)
        stage = task.stage()
        note = voc.ISSUE_NOTE
        parts = [note["stage"].format(type=task.type.value, stage=stage)]
        signoff = task.doc(ArtifactKind.SIGNOFF)
        if signoff and signoff.is_approved:
            parts.append(note["signoff"].format(verdict=signoff.get("verdict"), by=signoff.get("approved_by")))
        release = task.doc(ArtifactKind.RELEASE)
        if release and release.get("deployed_at"):
            parts.append(
                note["deploy"].format(
                    environment=release.get("environment"),
                    tag=release.get("version_tag"),
                    at=release.get("deployed_at"),
                )
            )
        models = self.models_used(card)
        if models:
            parts.append(note["models"].format(models=", ".join(f"{step} {model}" for step, model in models.items())))
        entry = task.entry
        issue_id = card_id(str((entry.get("card_id") if entry else None) or card), self._pattern)
        attachments = list(
            dict.fromkeys(
                self._repo.file_path(card, f"{k.value}.md") for k in self.ATTACHABLE if attach and k in task.documents
            )
        )
        return IssueUpdate(issue_id, " ".join(parts), self._status.get(stage), attachments)

    def models_used(self, card: str) -> dict[str, str]:
        """The model of the last run of each step of the card, in the order the steps ran."""
        if self._journal is None:
            return {}
        out: dict[str, str] = {}
        try:
            entries = self._journal.read(card)
        except Exception:
            return {}
        for e in entries:
            if e.get("type") == "activity_completed" and e.get("model"):
                step = str(e.get("skill") or e.get("kind") or "")
                if step:
                    out.pop(step, None)
                    out[step] = str(e["model"])
        return out

    def execute(self, card: str, attach: bool) -> IssueUpdate:
        update = self.build(card, attach)
        if self._tracker is None:
            raise FlowError(
                "no tracker configured: set tracker.kind in .orch/config.json and its credentials "
                "(ORCH_TRACKER_URL and ORCH_TRACKER_TOKEN by default)"
            )
        self._tracker.update(update.issue_id, update.notes, update.status, update.attachments)
        self._events.append(card, {"ts": self._clock.now(), "type": "tracker", "note": update.notes[:200]})
        return update


class DescribeCard:
    """Suggestions for a new task from its card in the tracker: title and type. Empty when unavailable."""

    def __init__(self, tracker: IssueTracker | None, type_by_kind: dict[str, str], card_pattern: str = r"(\d{2,})"):
        self._tracker, self._pattern = tracker, card_pattern
        self._types = {k.lower(): v for k, v in type_by_kind.items()}

    def execute(self, card: str) -> dict:
        if self._tracker is None or not card:
            return {}
        try:
            data = self._tracker.card(card_id(str(card), self._pattern))
        except Exception:  # offline or no permission: the developer simply types the values
            return {}
        out = {}
        if data.get("subject"):
            out["title"] = str(data["subject"]).strip()
        if data.get("description"):
            out["description"] = str(data["description"]).strip()
        for kind in str(data.get("kind") or "").lower().split(","):
            if kind.strip() in self._types:
                out["type"] = self._types[kind.strip()]
                break
        return out


def card_id(text: str, pattern: str) -> str:
    """The card id inside a task id or branch name: 4821 in "4821-csv", PROJ-12 in "feature/PROJ-12-csv"."""
    match = re.search(pattern, text or "")
    return match.group(1) if match else text
