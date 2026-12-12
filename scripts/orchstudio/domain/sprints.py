"""Sprints: named date ranges a card belongs to, for metrics by sprint.

Every card is created in a sprint (the current one unless the developer picks another) and can be moved to another
later; the card's sprint is the last one its events name. Dates are ISO days (YYYY-MM-DD), both ends included.
"""

from __future__ import annotations

import datetime as dt
import re
from dataclasses import asdict, dataclass, replace

SPRINT_EVENTS = ("create", "sprint")  # events that set the card's sprint (the "sprint" key)


def _day(value: str, what: str) -> dt.date:
    try:
        return dt.date.fromisoformat(str(value)[:10])
    except ValueError as error:
        raise ValueError(f"{what} must be a date as YYYY-MM-DD (got {value!r})") from error


def _working(day: dt.date, off=()) -> bool:
    return day.weekday() < 5 and day.isoformat() not in off


def working_days(start: dt.date, end: dt.date, off=()) -> int:
    """Weekdays from start to end, both included, without the days off (holidays) of the sprint."""
    days, day = 0, start
    while day <= end:
        days += _working(day, off)
        day += dt.timedelta(days=1)
    return days


def add_working_days(start: dt.date, count: int, off=()) -> dt.date:
    """The day that closes count working days starting at start (start itself counts when it is a working day)."""
    if count < 1:
        raise ValueError("a sprint has at least one working day")
    day, seen = start, 0
    while True:
        if _working(day, off):
            seen += 1
            if seen == count:
                return day
        day += dt.timedelta(days=1)


def next_working_day(after: dt.date, off=()) -> dt.date:
    day = after + dt.timedelta(days=1)
    while not _working(day, off):
        day += dt.timedelta(days=1)
    return day


def working_dates(start: dt.date, end: dt.date, off=()) -> list[dt.date]:
    out, day = [], start
    while day <= end:
        if _working(day, off):
            out.append(day)
        day += dt.timedelta(days=1)
    return out


@dataclass(frozen=True)
class Sprint:
    id: str
    name: str
    start: str
    end: str
    created_by: str = ""
    created_at: str = ""
    goal: str = ""  # what the team wants out of it (optional)
    off: tuple = ()  # days off inside it (holidays), YYYY-MM-DD: not working days
    closed_at: str = ""  # closed before its last day: end became the closing day
    closed_by: str = ""

    def __post_init__(self):
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,39}", self.id or ""):
            raise ValueError("sprint id: letters, digits, dot, dash or underscore (e.g. 24 or 2026-12a)")
        if _day(self.start, "start") > _day(self.end, "end"):
            raise ValueError(f"sprint {self.id}: start {self.start} is after end {self.end}")
        object.__setattr__(self, "off", tuple(sorted({_day(d, "day off").isoformat() for d in self.off or ()})))
        if len(self.goal) > 200:
            raise ValueError(f"sprint {self.id}: the goal has more than 200 characters")

    @property
    def first(self) -> dt.date:
        return _day(self.start, "start")

    @property
    def last(self) -> dt.date:
        return _day(self.end, "end")

    def contains(self, day: dt.date) -> bool:
        return self.first <= day <= self.last

    def working_days(self) -> int:
        return working_days(self.first, self.last, self.off)

    def dates(self) -> list[dt.date]:
        """Its working days, in order."""
        return working_dates(self.first, self.last, self.off)

    def day_of(self, day: dt.date) -> int:
        """Which working day of the sprint day is (0 before it starts, the total after it ends)."""
        if day < self.first:
            return 0
        return working_days(self.first, min(day, self.last), self.off)

    def ended(self, today: dt.date) -> bool:
        """Past its last day, or closed by a developer (then the last day is the day it was closed)."""
        return self.last < today or bool(self.closed_at)

    def to_dict(self) -> dict:
        data = asdict(self)
        data["off"] = list(self.off)
        return {k: v for k, v in data.items() if v not in ("", [], ()) or k in ("id", "name", "start", "end")}

    @classmethod
    def from_dict(cls, data: dict) -> Sprint:
        values = {k: str(data.get(k) or "") for k in cls.__dataclass_fields__ if k != "off"}
        off = data.get("off") or ()
        if not isinstance(off, (list, tuple)):
            raise ValueError("off: a list of days (YYYY-MM-DD)")
        return cls(**values, off=tuple(str(d) for d in off))


class SprintCalendar:
    def __init__(self, sprints: list[Sprint] | tuple[Sprint, ...]):
        self.sprints = tuple(sorted(sprints, key=lambda s: (s.start, s.id)))

    def get(self, key: str) -> Sprint | None:
        key = str(key or "").strip()
        return next((s for s in self.sprints if s.id == key or s.name.lower() == key.lower()), None)

    def current(self, today: dt.date) -> Sprint | None:
        return next((s for s in self.sprints if s.contains(today) and not s.closed_at), None)

    def last(self) -> Sprint | None:
        return self.sprints[-1] if self.sprints else None

    def resolve(self, key: str | None, today: dt.date) -> Sprint:
        """The sprint named, or the current one; a card never goes without a sprint, and never into one that ended
        (its numbers are closed)."""
        if key:
            sprint = self.get(key)
            if sprint is None:
                known = ", ".join(s.id for s in self.sprints) or "none yet"
                raise ValueError(f"no sprint {key} (known: {known}); create it with: orch sprint add")
            if sprint.ended(today):
                open_ = ", ".join(s.id for s in self.sprints if not s.ended(today)) or "none"
                raise ValueError(
                    f"sprint {sprint.id} ended on {sprint.end}: cards go to the current or a coming one (open: {open_})"
                )
            return sprint
        sprint = self.current(today)
        if sprint is None:
            hint = (
                "orch sprint add"
                if not self.sprints
                else f"orch sprint add (the last one, {self.sprints[-1].id}, ended {self.sprints[-1].end})"
            )
            raise ValueError(f"no sprint covers {today.isoformat()}: create one with {hint}, or pass --sprint")
        return sprint

    def following(self, today: dt.date) -> tuple[str, dt.date, int]:
        """Defaults for the next sprint: the id after the last one, starting the next working day, the same
        length. With no sprint yet: id 1, starting today (or the next working day), 10 working days."""
        last = self.last()
        if last is None:
            start = today if today.weekday() < 5 else next_working_day(today)
            return "1", start, 10
        match = re.search(r"(\d+)$", last.id)
        number = str(int(match.group(1)) + 1).zfill(len(match.group(1))) if match else ""
        next_id = (last.id[: match.start()] + number) if match else f"{last.id}-next"
        return next_id, next_working_day(last.last), last.working_days()

    def add(self, sprint: Sprint) -> None:
        if self.get(sprint.id):
            raise ValueError(f"sprint {sprint.id} already exists")
        self._no_overlap(sprint)
        self.sprints = tuple(sorted((*self.sprints, sprint), key=lambda s: (s.start, s.id)))

    def _no_overlap(self, sprint: Sprint, ignore: set[str] = frozenset()) -> None:
        clash = next(
            (
                s
                for s in self.sprints
                if s.id not in ignore and s.id != sprint.id and s.first <= sprint.last and sprint.first <= s.last
            ),
            None,
        )
        if clash:
            raise ValueError(
                f"sprint {sprint.id} ({sprint.start}..{sprint.end}) overlaps sprint {clash.id} "
                f"({clash.start}..{clash.end})"
            )

    def replace(self, sprint: Sprint, movable: set[str] = frozenset()) -> list[tuple[Sprint, Sprint]]:
        """Puts the edited sprint in place. Sprints after it that it now overlaps move forward, keeping their
        working days, when they are in movable (no cards); one that cannot move refuses the edit.
        Returns the sprints moved, (before, after)."""
        if self.get(sprint.id) is None:
            raise ValueError(f"no sprint {sprint.id}")
        others = [s for s in self.sprints if s.id != sprint.id]
        moved: list[tuple[Sprint, Sprint]] = []
        placed = [sprint]
        edge = sprint
        for other in sorted(others, key=lambda s: s.start):
            if other.last < sprint.first or other.first > edge.last:
                placed.append(other)
                continue
            if other.first < sprint.first or other.id not in movable:
                raise ValueError(
                    f"sprint {sprint.id} ({sprint.start}..{sprint.end}) overlaps sprint {other.id} "
                    f"({other.start}..{other.end})" + (", which has cards" if other.first >= sprint.first else "")
                )
            start = next_working_day(edge.last, other.off)
            after = replace(
                other, start=start.isoformat(), end=add_working_days(start, other.working_days(), other.off).isoformat()
            )
            moved.append((other, after))
            placed.append(after)
            edge = after
        self.sprints = tuple(sorted(placed, key=lambda s: (s.start, s.id)))
        return moved


def card_sprint(events: list[dict]) -> str:
    """The card's sprint: the last sprint its events set (creation or a move)."""
    sprint = ""
    for e in events:
        if e.get("type") in SPRINT_EVENTS and e.get("sprint"):
            sprint = str(e["sprint"])
    return sprint
