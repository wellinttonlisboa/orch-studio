"""Reatribuição de dono do card (evento de histórico + frontmatter)."""

from __future__ import annotations

from ...domain.identity import developer_id
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl


class ReassignCardOwner:
    def __init__(self, repo: TaskRepository, events: EventLog, vcs: VersionControl, clock: Clock):
        self._repo, self._events, self._vcs, self._clock = repo, events, vcs, clock

    def execute(self, card: str, new_owner_email: str, reason: str = "") -> str:
        if not self._repo.exists(card):
            raise FlowError(f"card {card} not found")
        new_owner = developer_id(new_owner_email)
        if not new_owner:
            raise FlowError("informe o e-mail git do novo dono")
        task = self._repo.load(card)
        if not task.entry:
            raise FlowError(f"card {card} has no entry document")
        from ...infrastructure.card_owner import owner_from_events, read_entry_owner

        events = self._events.read(card)
        previous = read_entry_owner(task.entry.frontmatter) or owner_from_events(events)
        if previous == new_owner:
            raise FlowError(f"card {card} already belongs to {new_owner}")
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "owner",
                "user": new_owner,
                "previous": previous,
                "actor": self._vcs.user_name(),
                "note": reason.strip(),
            },
        )
        self._repo.update_frontmatter(
            card, task.entry_kind.value, {"owner": new_owner}
        )
        return previous