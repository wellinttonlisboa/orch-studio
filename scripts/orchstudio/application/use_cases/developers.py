"""The developer behind every record, and the sprints cards are created in."""

from __future__ import annotations

import datetime as dt
from dataclasses import replace

from ...domain.identity import Identity, developer_id, register
from ...domain.sprints import Sprint, SprintCalendar, add_working_days, card_sprint, working_days
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl


def today(clock: Clock) -> dt.date:
    return dt.date.fromisoformat(clock.now()[:10])


class ResolveIdentity:
    """This terminal's developer, read from git on every command: user.email is the developer's id and user.name the name
    (the repository's git config wins over the global one, as in git). The client id is created once per
    installation and kept; when git changes, the record follows it."""

    def __init__(self, store, vcs: VersionControl, facts, clock: Clock, team=None):
        self._store, self._vcs, self._facts, self._clock, self._team = store, vcs, facts, clock, team

    def current(self) -> Identity:
        stored = self._store.load()
        email, name = developer_id(self._vcs.user_email()), self._vcs.user_name().strip()
        if stored is None or (stored.user, stored.name) != (email, name):
            stored = self._record(email, name, stored)
        self._join_team(stored)
        return stored

    def setup(self) -> Identity:
        """Records git and the terminal again (the client id is kept) and joins the project's team."""
        identity = self._record(developer_id(self._vcs.user_email()), self._vcs.user_name().strip(), self._store.load())
        self._join_team(identity)
        return identity

    def _record(self, email: str, name: str, old: Identity | None) -> Identity:
        identity = Identity(
            user=email,
            name=name,
            email=email,
            login=self._facts.login(),
            host=self._facts.host(),
            client=old.client if old else self._facts.new_id(),
            since=old.since if old else self._clock.now(),
        )
        self._store.save(identity)
        return identity

    def _join_team(self, identity: Identity) -> None:
        if self._team is None or not self._team.available():
            return
        team = self._team.load()
        if register(team, identity):
            self._team.save(team)


class ManageSprints:
    def __init__(self, store, clock: Clock, who):
        self._store, self._clock, self._who = store, clock, who

    def calendar(self) -> SprintCalendar:
        return SprintCalendar(self._store.load())

    def current(self) -> Sprint | None:
        return self.calendar().current(today(self._clock))

    def invalid(self) -> list[str]:
        """Entries of the sprints file that are not valid (edited by hand), for orch doctor."""
        return self._store.invalid()

    def suggestion(self) -> dict:
        """The sprint orch doctor --fix offers when none covers today: the next id and length, starting today (or the
        next working day) so cards can be created right away."""
        from ...domain.sprints import next_working_day

        day = today(self._clock)
        calendar = self.calendar()
        next_id, start, length = calendar.following(day)
        if calendar.last() is not None:
            here = day if day.weekday() < 5 else next_working_day(day)
            start = max(start, here)
        elif day.weekday() >= 5:
            # First sprint on a weekend: start on the calendar day so doctor --fix unblocks immediately.
            start = day
        return {
            "id": next_id,
            "name": f"Sprint {next_id}",
            "start": start.isoformat(),
            "end": add_working_days(start, length).isoformat(),
            "days": length,
        }

    def add(
        self,
        sprint_id: str | None = None,
        start: str | None = None,
        end: str | None = None,
        days: int | None = None,
        name: str | None = None,
        goal: str = "",
        off: list[str] | None = None,
    ) -> Sprint:
        """Whatever is not given follows the last sprint: the next id, the next working day, the same length.
        Days off (holidays) inside it do not count as working days."""
        calendar = self.calendar()
        next_id, next_start, length = calendar.following(today(self._clock))
        sprint_id = str(sprint_id or next_id)
        try:
            off_days = tuple(off or ())
            first = dt.date.fromisoformat(start) if start else next_start
            if end and days:
                raise FlowError("give --end or --days, not both")
            last = dt.date.fromisoformat(end) if end else add_working_days(first, int(days or length), off_days)
            sprint = Sprint(
                id=sprint_id,
                name=(name or "").strip() or f"Sprint {sprint_id}",
                start=first.isoformat(),
                end=last.isoformat(),
                created_by=self._who(),
                created_at=self._clock.now(),
                goal=(goal or "").strip(),
                off=off_days,
            )
            calendar.add(sprint)
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._store.save(list(calendar.sprints))
        return sprint

    def edit(
        self,
        sprint_id: str,
        cards: dict[str, list[str]],
        name: str | None = None,
        start: str | None = None,
        end: str | None = None,
        days: int | None = None,
        goal: str | None = None,
        off: list[str] | None = None,
    ) -> tuple[Sprint, list[tuple[Sprint, Sprint]]]:
        """Changes a sprint that has not ended. The id stays. When the new dates reach the next sprints, those
        without cards move forward (same working days); one with cards refuses the change.
        cards: sprint id -> the cards in it."""
        calendar = self.calendar()
        day = today(self._clock)
        old = calendar.get(sprint_id)
        if old is None:
            raise FlowError(f"no sprint {sprint_id}")
        if old.ended(day):
            raise FlowError(f"sprint {old.id} ended on {old.end}: its dates and numbers stay as they were")
        if end and days:
            raise FlowError("give --end or --days, not both")
        try:
            off_days = tuple(old.off if off is None else off)
            first = dt.date.fromisoformat(start) if start else old.first
            if old.first <= day and first != old.first:
                raise FlowError(f"sprint {old.id} already started on {old.start}: only its end can change")
            if end:
                last = dt.date.fromisoformat(end)
            else:
                count = int(days) if days else working_days(old.first, old.last, old.off)
                last = add_working_days(first, count, off_days)
            if last < day:
                raise FlowError(
                    f"the end {last.isoformat()} is before today: to finish it now, close it (orch sprint close)"
                )
            new = replace(
                old,
                name=(name.strip() if name is not None and name.strip() else old.name),
                start=first.isoformat(),
                end=last.isoformat(),
                goal=old.goal if goal is None else goal.strip(),
                off=off_days,
            )
            movable = {s.id for s in calendar.sprints if not cards.get(s.id) and not s.ended(day)}
            moved = calendar.replace(new, movable)
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._store.save(list(calendar.sprints))
        return new, moved

    def remove(self, sprint_id: str, cards_in: list[str]) -> Sprint:
        calendar = self.calendar()
        sprint = calendar.get(sprint_id)
        if sprint is None:
            raise FlowError(f"no sprint {sprint_id}")
        if cards_in:
            raise FlowError(
                f"sprint {sprint.id} has cards ({', '.join(cards_in)}); move them first: "
                f"orch sprint move <card> <sprint>"
            )
        self._store.save([s for s in calendar.sprints if s.id != sprint.id])
        return sprint

    def close(self, sprint_id: str) -> Sprint:
        """Ends a sprint today (before its last day). Its numbers stay; moving its open cards is the caller's."""
        calendar = self.calendar()
        day = today(self._clock)
        sprint = calendar.get(sprint_id)
        if sprint is None:
            raise FlowError(f"no sprint {sprint_id}")
        if sprint.ended(day):
            raise FlowError(f"sprint {sprint.id} already ended on {sprint.end}")
        if sprint.first > day:
            raise FlowError(f"sprint {sprint.id} starts on {sprint.start}: remove it or change its dates instead")
        closed = replace(sprint, end=day.isoformat(), closed_at=self._clock.now(), closed_by=self._who())
        calendar.sprints = tuple(closed if s.id == sprint.id else s for s in calendar.sprints)
        self._store.save(list(calendar.sprints))
        return closed


class MoveCardToSprint:
    def __init__(
        self, repo: TaskRepository, events: EventLog, sprints: ManageSprints, clock: Clock, vcs: VersionControl
    ):
        self._repo, self._events, self._sprints, self._clock, self._vcs = repo, events, sprints, clock, vcs

    def execute(self, card: str, sprint_id: str, reason: str = "") -> tuple[str, Sprint]:
        if not self._repo.exists(card):
            raise FlowError(f"card {card} not found")
        try:
            sprint = self._sprints.calendar().resolve(sprint_id, today(self._clock))
        except ValueError as error:
            raise FlowError(str(error)) from error
        before = card_sprint(self._events.read(card))
        if before == sprint.id:
            raise FlowError(f"card {card} is already in sprint {sprint.id}")
        from ...infrastructure.card_owner import backfill_sprint_ref

        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "sprint",
                "sprint": sprint.id,
                "previous": before,
                "note": reason.strip(),
                "actor": self._vcs.user_name(),
            },
        )
        backfill_sprint_ref(self._repo, card, sprint)
        return before, sprint
