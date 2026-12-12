"""The numbers of one project for the cards of Orch Studio's Projects screen: what is open and what waits for the
developer today, the open cards and the cost of each of the last 7 days, the cost of the 7 days before, who works on it,
the sprint of today and the stack. Everything is read from the cards (board and events): nothing here is stored."""
from __future__ import annotations

import datetime as dt

from ..application.use_cases.developers import today
from .claude_mod.pane import initials, parse_ts
from .sprint_report import _card

DAYS = 7


def _date(ts: str) -> dt.date | None:
    when = parse_ts(ts)
    return when.astimezone().date() if when else None


def _stack(c) -> str:
    try:
        from ..infrastructure.project_scanner import FileProjectScanner
        profile = FileProjectScanner(c.config.root).scan()
    except Exception:   # noqa: BLE001 - the card shows no stack rather than failing
        return ""
    # only names (Java, Spring Boot): the scanner's notes for AGENTS.md ("Java puro (sem frameworks…)") are not names
    frameworks = [f for f in profile.frameworks if "(" not in f]
    names = [name for name, _ in profile.languages[:2]] + frameworks[:1]
    return " · ".join(dict.fromkeys(names))


def summary(c, stack: bool = True) -> dict:
    from .claude_mod.pane import _team
    day = today(c.clock)
    days = [day - dt.timedelta(days=DAYS - 1 - i) for i in range(DAYS)]
    team = _team(c)
    cards, cost_by_day, before = [], {d: 0.0 for d in days}, 0.0
    first_prev = days[0] - dt.timedelta(days=DAYS)
    for s in c.studio().board():
        events = c.events.read(s["id"])
        card = _card(c, s, events, team)
        cards.append(card)
        for a in c.journal.read(s["id"]):
            if a.get("type") != "activity_completed" or not a.get("cost"):
                continue
            when = _date(str(a.get("ts") or ""))
            if when in cost_by_day:
                cost_by_day[when] += float(a["cost"])
            elif when and first_prev <= when < days[0]:
                before += float(a["cost"])

    def open_on(d: dt.date) -> int:
        n = 0
        for x in cards:
            created, done = _date(x["createdAt"]), _date(x["doneAt"])
            n += bool(created and created <= d and (not done or done > d))
        return n

    waiting = [x for x in cards if x["situation"] == "you"]
    agents = [x for x in cards if x["situation"] == "agent"]
    developers: dict[str, dict] = {}
    for x in cards:
        if x["situation"] != "done" and x["owner"]:
            developers.setdefault(x["owner"], {"user": x["owner"], "name": x["ownerName"], "initials": x["initials"]})
    current = c.sprints().calendar().current(day)
    out = {
        "today": day.isoformat(), "days": [d.isoformat() for d in days],
        "open": sum(x["situation"] != "done" for x in cards), "waiting": len(waiting), "agents": len(agents),
        "openByDay": [open_on(d) for d in days], "costByDay": [round(cost_by_day[d], 4) for d in days],
        "cost": round(sum(cost_by_day.values()), 2), "costBefore": round(before, 2),
        "developers": list(developers.values())[:5],
        "sprint": {"id": current.id, "day": current.day_of(day), "workingDays": current.working_days()} if current else None,
        "stack": _stack(c) if stack else "",
    }
    return out
