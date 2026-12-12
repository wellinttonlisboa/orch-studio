"""What an agent wrote enters the git history only when a developer commits it.

The build leaves each task (and each fix round) in the working tree and the engine records a commit_pending event;
the flow waits at the commit gate. A developer reads the diff and runs orch commit (or asks for an adjustment in a chat
first, which changes the same working tree). The commit message names the card and what was done."""

from __future__ import annotations

from dataclasses import dataclass

from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl
from .orchestration import work_changes


@dataclass(frozen=True)
class PendingCommit:
    scope: str  # TASK-1, FINDING-1,FINDING-2, fix-defects
    message: str  # the message the commit gets unless the developer writes another
    files: list[str]  # what changed and is not committed yet


def pending_scope(events: list[dict]) -> str | None:
    scope = None
    for event in events:
        if event.get("type") == "commit_pending":
            scope = str(event.get("scope") or "changes")
        elif event.get("type") == "commit":
            scope = None
    return scope


class CommitChanges:
    def __init__(self, repo: TaskRepository, vcs: VersionControl, events: EventLog, clock: Clock):
        self._repo, self._vcs, self._events, self._clock = repo, vcs, events, clock

    def pending(self, card: str) -> PendingCommit | None:
        scope = pending_scope(self._events.read(card))
        if scope is None:
            return None
        return PendingCommit(scope, self.message(card, scope), work_changes(self._vcs.uncommitted()))

    def message(self, card: str, scope: str) -> str:
        task = self._repo.load(card)
        step = task.steps().get(scope)
        if step is not None:
            title = " ".join(str(step.title or "").split())
            title = title.split(". ")[0].replace("`", "")
            return f"#{card} {scope}: {title[:72].rstrip()}" if title else f"#{card} {scope}"
        return f"#{card} fix {scope.replace(',', ', ')}"

    def execute(self, card: str, developer: str, message: str | None = None, via: str = "terminal") -> tuple[str, str]:
        """(short sha, message). Nothing to commit still closes the gate: the round changed no file."""
        pending = self.pending(card)
        if pending is None:
            raise FlowError(f"nothing of {card} is waiting to be committed")
        text = " ".join((message or "").split()) or pending.message
        if not text.startswith(f"#{card}"):
            text = f"#{card} {text}"
        try:
            sha = self._vcs.commit_all(text)
        except RuntimeError as error:
            raise FlowError(f"git refused the commit: {error}") from error
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "commit",
                "scope": pending.scope,
                "sha": sha or None,
                "message": text,
                "files": pending.files,
                "by": developer,
                "via": via,
            },
        )
        return sha, text
