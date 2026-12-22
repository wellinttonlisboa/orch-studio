"""The numbers of each sprint for the studio's Sprints screen: what is in it, what shipped, how many decisions were
approved the first time, what it cost, how long cards took and how many stayed open each working day.

Everything is read from the cards (their events and the board summary): nothing here is stored.
"""

from __future__ import annotations

import datetime as dt
from pathlib import Path

from ..application.use_cases.developers import today
from ..domain.sprints import card_sprint
from .claude_mod.pane import GROUP_OF_PHASE, initials, parse_ts

PARTS = ("define", "plan", "build", "deliver")


def _day(ts: str) -> dt.date | None:
    when = parse_ts(ts)
    return when.astimezone().date() if when else None


def _first_time(events: list[dict]) -> tuple[int, int]:
    """Decisions on the card's artifacts: (approved at the first decision, decided)."""
    seen: set[str] = set()
    first = decided = 0
    for e in events:
        if e.get("type") not in ("approve", "reject") or not e.get("artifact") or e["artifact"] in seen:
            continue
        seen.add(e["artifact"])
        decided += 1
        first += e.get("type") == "approve"
    return first, decided


def _card(c, summary: dict, events: list[dict], team: dict) -> dict:
    created = next((e for e in events if e.get("type") == "create"), {})
    owner = str(created.get("user") or "")
    name = str((team.get(owner) or {}).get("name") or created.get("actor") or "")
    situation = summary.get("situation") or "ready"
    done_at = max((str(e.get("ts") or "") for e in events), default="") if situation == "done" else ""
    moved_in = next((e for e in reversed(events) if e.get("type") == "sprint"), None)
    first, decided = _first_time(events)
    tokens = summary.get("tokens") or {}
    gate = summary.get("gate") or {}
    return {
        "id": summary["id"],
        "title": summary.get("title") or summary["id"],
        "type": summary.get("type") or "feature",
        "situation": situation,
        "part": PARTS[GROUP_OF_PHASE.get(summary.get("phase") or "specify", 0)],
        "phase": summary.get("phase") or "specify",
        "gate": gate.get("name") or "",
        "choice": gate.get("choice") or "",
        "openQuestions": len(gate.get("openQuestions") or []),
        "blocked": summary.get("blocked") or "",
        "blockedDetail": summary.get("blockedDetail") or "",
        "owner": owner,
        "ownerName": name,
        "initials": initials(name, owner),
        "createdAt": str(created.get("ts") or ""),
        "doneAt": done_at,
        "from": str(moved_in.get("previous") or "") if moved_in else "",
        "cost": float(summary.get("cost") or 0),
        "tokens": sum(int(tokens.get(k) or 0) for k in ("in", "out", "cacheRead", "cacheWrite")),
        "first": first,
        "decided": decided,
        "deciders": _deciders(events, team),
    }


# What only a developer does on a card: whoever did any of it on a card of the sprint is in the sprint's team.
DECISIONS = ("approve", "reject", "question_answered", "verdict", "commit", "deploy", "validate")


def _deciders(events: list[dict], team: dict) -> list[dict]:
    out: dict[str, dict] = {}
    for e in events:
        user = str(e.get("user") or "")
        if e.get("type") in DECISIONS and user and user not in out:
            name = str((team.get(user) or {}).get("name") or e.get("actor") or user)
            out[user] = {"user": user, "name": name, "initials": initials(name, user)}
    return list(out.values())


def _numbers(sprint, cards: list[dict], day: dt.date) -> dict:
    shipped = [x for x in cards if x["situation"] == "done"]
    first = sum(x["first"] for x in cards)
    decided = sum(x["decided"] for x in cards)
    cycles = []
    for x in shipped:
        a, b = parse_ts(x["createdAt"]), parse_ts(x["doneAt"])
        if a and b:
            cycles.append((b - a).total_seconds() / 86400)
    return {
        "cards": len(cards),
        "shipped": len(shipped),
        "waiting": sum(x["situation"] in ("you", "blocked") for x in cards),
        "agents": sum(x["situation"] == "agent" for x in cards),
        "carried": sum(1 for x in cards if x["from"]),
        "firstTime": first,
        "decided": decided,
        "cycleDays": round(sum(cycles) / len(cycles), 1) if cycles else None,
        "cost": round(sum(x["cost"] for x in cards), 2),
        "tokens": sum(x["tokens"] for x in cards),
        "parts": {p: sum(1 for x in cards if x["part"] == p and x["situation"] != "done") for p in PARTS},
    }


def _burndown(sprint, cards: list[dict], day: dt.date) -> list[dict]:
    """Cards still open at the end of each working day, up to today, and the even line from all to none."""
    dates = sprint.dates()
    total = len(cards)
    out = []
    for i, d in enumerate(dates):
        ideal = round(total - total * i / max(1, len(dates) - 1), 2)
        point = {"day": d.isoformat(), "ideal": ideal, "open": None}
        if d <= day:
            point["open"] = sum(
                1
                for x in cards
                if (_day(x["createdAt"]) or dates[0]) <= d and not (x["doneAt"] and _day(x["doneAt"]) <= d)
            )
        out.append(point)
    return out


def _developers(cards: list[dict]) -> list[dict]:
    """Who created cards of the sprint (their cards, what shipped, what they cost) and who decided on them."""
    developers: dict[str, dict] = {}
    blank = lambda user, name, ini: {
        "user": user,
        "name": name or user,
        "initials": ini,
        "cards": 0,
        "shipped": 0,
        "cost": 0.0,
        "decisions": 0,
    }
    for x in cards:
        key = x["owner"] or x["ownerName"] or "?"
        p = developers.setdefault(key, blank(x["owner"], x["ownerName"], x["initials"]))
        p["cards"] += 1
        p["shipped"] += x["situation"] == "done"
        p["cost"] = round(p["cost"] + x["cost"], 2)
    for x in cards:
        for d in x.get("deciders") or []:
            developers.setdefault(d["user"], blank(d["user"], d["name"], d["initials"]))["decisions"] += 1
    return sorted(developers.values(), key=lambda p: (-p["cards"], -p["decisions"], p["name"]))


def state(sprint, day: dt.date) -> str:
    if sprint.closed_at:
        return "closed"
    if sprint.last < day:
        return "ended"
    return "current" if sprint.contains(day) else "planned"


def _projects_map(cards: list[dict]) -> list[dict]:
    counts: dict[str, dict] = {}
    for x in cards:
        pid = str(x.get("projectId") or "")
        if not pid:
            continue
        row = counts.setdefault(pid, {"id": pid, "name": str(x.get("projectName") or pid), "cards": 0})
        row["cards"] += 1
    return sorted(counts.values(), key=lambda p: (-p["cards"], p["name"]))


def report(c, sprint_id: str | None = None, *, studio=None) -> dict:
    """Every sprint with its numbers; with sprint_id, that one in full (cards, days, developers).

    When studio is set, cards from every open project are counted (sprints are global on this machine).
    """
    from .claude_mod.pane import _team

    day = today(c.clock)
    calendar = c.sprints().calendar()
    by_sprint: dict[str, list[dict]] = {}

    def load_project(container, project_id: str, project_name: str) -> None:
        team = _team(container)
        for summary in container.studio().board():
            events = container.events.read(summary["id"])
            key = card_sprint(events)
            if not key:
                continue
            card = _card(container, summary, events, team)
            if project_id:
                card["projectId"] = project_id
                card["projectName"] = project_name
            by_sprint.setdefault(key, []).append(card)

    if studio is not None:
        for project in studio.projects.all():
            if not (Path(project.path) / ".orch").is_dir():
                continue
            load_project(studio.container(project.id), project.id, project.name or project.id)
    else:
        load_project(c, "", "")
    current = calendar.current(day)
    following = calendar.following(day)
    sprints = []
    for s in calendar.sprints:
        cards = by_sprint.get(s.id, [])
        item = {
            **s.to_dict(),
            "off": list(s.off),
            "workingDays": s.working_days(),
            "day": s.day_of(day),
            "state": state(s, day),
            "cardIds": sorted(x["id"] for x in cards),
            "projects": _projects_map(cards),
            **_numbers(s, cards, day),
        }
        if s.id == sprint_id or (sprint_id is None and current and s.id == current.id):
            item["burndown"] = _burndown(s, cards, day)
            item["developers"] = _developers(cards)
            if s.id == sprint_id:
                item["items"] = sorted(cards, key=lambda x: (x["situation"] == "done", x["id"]))
        sprints.append(item)
    out = {
        "today": day.isoformat(),
        "current": current.id if current else None,
        "next": {"id": following[0], "start": following[1].isoformat(), "days": following[2]},
        "sprints": list(reversed(sprints)),
    }  # newest first, as the screen lists them
    if sprint_id is not None:
        found = next((x for x in sprints if x["id"] == sprint_id), None)
        if found is None:
            from ..application.errors import FlowError

            raise FlowError(f"no sprint {sprint_id}")
        out["sprint"] = found
    return out
