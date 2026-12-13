"""What the Orch Studio pane of the Claude Code mod shows, tab by tab, as plain JSON (`orch mod pane <view>`).

The pane is drawn by the mod inside Claude Code (terminal, Desktop's Code tab, VS Code). It never reads files nor
asks Claude: every tab comes from here, so it costs no tokens. Actions go through the regular commands (approve,
reject, commit...) or through `orch mod git` for the developer's own source control, never through an agent.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import socket
import subprocess
import sys
import urllib.request
from pathlib import Path

from ...domain.sprints import card_sprint
from ...domain.timeutil import parse_ts

# The four parts of the journey (the studio's phases grouped), in order: the same in the pane, the card, the new card
# dialog and the sprints. Code review and verdict are part of building it; delivering is the release.
GROUPS = (
    ("define", "Define", ("specify",)),
    ("plan", "Plan", ("analysis", "test-design", "tasks")),
    ("build", "Build", ("prompts", "implement", "review", "verdict")),
    ("deliver", "Deliver", ("homolog", "production")),
)
GROUP_OF_PHASE = {phase: i for i, (_, _, phases) in enumerate(GROUPS) for phase in phases}
# Which part each piece of work belongs to, for the steps of the Card tab.
GROUP_OF_SKILL = {
    "specify": 0,
    "triage": 0,
    "clarify": 0,
    "checklist": 0,
    "plan": 1,
    "test-design": 1,
    "tasks": 1,
    "analyze": 1,
    "prompt": 2,
    "implement": 2,
    "converge": 2,
    "review": 2,
    "code-scan": 2,
    "test-report": 2,
    "signoff": 2,
    "release": 3,
    "postmortem": 3,
}
CHOICE_TEXT = {
    "approve": "approve",
    "commit": "commit",
    "verdict": "final verdict",
    "failing-tests": "failing tests",
    "deploy": "record the deploy",
    "validate": "validate in homolog",
    "blocked": "blocked",
}
TERMINAL_PORT = 4318  # the studio the pane opens (its own key, kept in <config>/terminal-studio.json)


# ---------------------------------------------------------------------------------------------- small helpers
def _now() -> dt.datetime:
    return dt.datetime.now().astimezone()


def age(ts: str | None, now: dt.datetime | None = None) -> str:
    when = parse_ts(ts)
    if not when:
        return ""
    now = now or _now()
    if when.tzinfo is None:
        when = when.astimezone()
    minutes = max(0, int((now - when).total_seconds() // 60))
    if minutes < 60:
        return f"{minutes}m"
    if minutes < 48 * 60:
        return f"{minutes // 60}h"
    return f"{minutes // (24 * 60)}d"


def initials(name: str, user: str) -> str:
    parts = [p for p in (name or "").split() if p[:1].isalpha()]
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    if parts:
        return parts[0][:2].upper()
    return (user or "?")[:2].upper()


def _team(c) -> dict:
    try:
        data = json.loads((c.config.orch_dir / "team.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return (data.get("users") or {}) if isinstance(data, dict) else {}


def _usage_all(c) -> dict:
    try:
        data = json.loads((c.config.orch_dir / "cache" / "terminal-usage.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _tokens(total: dict) -> int:
    return sum(int(total.get(k) or 0) for k in ("tokens_in", "tokens_out", "cache_read", "cache_write"))


def bars(situation: str, group: int) -> list[str]:
    """done, you, agents, next or todo for each of the four parts."""
    if situation == "done":
        return ["done"] * 4
    mark = {"you": "you", "agent": "agents", "blocked": "you"}.get(situation, "next")
    return ["done"] * group + [mark] + ["todo"] * (3 - group)


def status_line(summary: dict, run: dict | None = None) -> str:
    situation, gate = summary.get("situation"), summary.get("gate") or {}
    if situation == "agent":
        activity = (run or {}).get("activity")
        return "▶ " + (activity or "agents working")
    if situation == "done":
        return "✓ shipped"
    if situation == "blocked":
        return "! blocked: " + str(summary.get("blocked") or "see the card")[:80]
    if situation == "you":
        questions = gate.get("openQuestions") or []
        if questions:
            return f"? {len(questions)} question(s) to answer"
        choice = gate.get("choice") or ""
        if choice == "approve":
            targets = ", ".join(w["target"] for w in gate.get("waiting") or []) or "the gate"
            return f"◆ {gate.get('name') or 'gate'} · approve {targets}"
        if choice == "commit":
            return "⎇ commit the work"
        return "◆ " + CHOICE_TEXT.get(choice, choice or "your decision")
    return "ready for the agents"


# ------------------------------------------------------------------------------------------------------ board
def board(c) -> dict:
    """Every card of the project with its four bars and what it waits for, the current sprint on top."""
    from ...application.use_cases.developers import today
    from . import run_state

    me = c.identity
    team = _team(c)
    usage = _usage_all(c)
    sprints = c.sprints()
    day = today(c.clock)
    current = sprints.calendar().current(day)
    cards, sprint_tokens, shipped = [], 0, 0
    for summary in c.studio().board():
        card = summary["id"]
        events = c.events.read(card)
        created = next((e for e in events if e.get("type") == "create"), {})
        sprint = card_sprint(events)
        owner = str(created.get("user") or "")
        name = str((team.get(owner) or {}).get("name") or created.get("actor") or "")
        situation = summary.get("situation") or "ready"
        if situation == "done" and current and sprint != current.id:
            continue  # shipped in another sprint: not on this board
        group = GROUP_OF_PHASE.get(summary.get("phase") or "specify", 0)
        run = run_state(c, card) if situation == "agent" else None
        tokens = summary.get("tokens") or {}
        spent = sum(int(tokens.get(k) or 0) for k in ("in", "out", "cacheRead", "cacheWrite")) + _tokens(
            usage.get(card) or {}
        )
        if current and sprint == current.id:
            sprint_tokens += spent
            shipped += situation == "done"
        cards.append(
            {
                "id": card,
                "title": summary.get("title") or card,
                "type": summary.get("type") or "feature",
                "situation": situation,
                "group": group,
                "bars": bars(situation, group),
                "status": status_line(summary, run),
                "sprint": sprint,
                "owner": owner,
                "ownerName": name,
                "initials": initials(name, owner),
                "mine": bool(owner) and owner == me.user,
                "age": age(summary.get("updatedAt") or created.get("ts")),
                "tokens": spent,
            }
        )
    order = {"you": 0, "blocked": 0, "agent": 1, "ready": 2, "done": 3}
    cards.sort(key=lambda x: (order.get(x["situation"], 2), x["id"]))
    head = None
    if current:
        in_sprint = [x for x in cards if x["sprint"] == current.id]
        head = {
            "id": current.id,
            "name": current.name,
            "start": current.start,
            "end": current.end,
            "day": current.day_of(day),
            "days": current.working_days(),
            "open": sum(x["situation"] != "done" for x in in_sprint),
            "shipped": shipped,
            "tokens": sprint_tokens,
        }
    return {
        "me": me.user,
        "sprint": head,
        "cards": cards,
        "health": health(c),
        "waiting": sum(x["situation"] in ("you", "blocked") for x in cards),
        "running": sum(x["situation"] == "agent" for x in cards),
    }


def health(c) -> dict | None:
    """While orch doctor has pending items, orch runs nothing: the pane shows them first, with the way out."""
    status = c.health().blocked()
    if status is None:
        return None
    keep = ("key", "name", "scope", "how", "fix", "detail")
    return {
        "reasons": status["reasons"],
        "checked": status["checked"],
        "pending": [{k: item.get(k, "") for k in keep} for item in status["pending"]],
        "sprint": c.sprints().suggestion() if any(i["key"] == "sprint" for i in status["pending"]) else None,
    }


# ------------------------------------------------------------------------------------------------------- card
def _step_name(activity: dict) -> str:
    return str(activity.get("skill") or activity.get("suite") or activity.get("kind") or activity.get("key") or "?")


def card_view(c, card: str) -> dict:
    """The card's four parts with the steps of each (what ran, with model and time) and the gate, if any."""
    from . import brief, run_state

    summary = c.studio().summary(card)
    status = c.workflow_status().execute(card)
    events = c.events.read(card)
    situation = summary.get("situation") or "ready"
    group = GROUP_OF_PHASE.get(summary.get("phase") or "specify", 0)
    steps: list[list[dict]] = [[], [], [], []]
    latest: dict[tuple[int, str], dict] = {}
    for a in status.activities:
        name = _step_name(a)
        where = GROUP_OF_SKILL.get(str(a.get("skill") or ""), 3 if a.get("suite") else group)
        seconds = None
        started, ended = parse_ts(a.get("started_at")), parse_ts(a.get("ts"))
        if started and ended:
            seconds = max(0, int((ended - started).total_seconds()))
        latest[(where, name)] = {
            "name": name,
            "ok": bool(a.get("ok")),
            "model": str(a.get("model") or ""),
            "seconds": seconds,
            "detail": str(a.get("step") or a.get("artifact") or ""),
        }
    for (where, _), step in latest.items():
        steps[where].append(step)
    run = run_state(c, card)
    if run.get("running") and run.get("activity"):
        steps[group].append(
            {"name": str(run["activity"]), "running": True, "ok": False, "model": "", "seconds": None, "detail": ""}
        )
    gate = summary.get("gate")
    sprint = card_sprint(events)
    calendar = c.sprints().calendar()
    from ...application.use_cases.developers import today

    current = calendar.get(sprint) if sprint else None
    out = {
        "id": card,
        "title": summary.get("title"),
        "type": summary.get("type"),
        "size": summary.get("size"),
        "situation": situation,
        "group": group,
        "bars": bars(situation, group),
        "status": status_line(summary, run),
        "sprint": {
            "id": current.id,
            "name": current.name,
            "day": current.day_of(today(c.clock)),
            "days": current.working_days(),
        }
        if current
        else None,
        "tasks": (summary.get("facts") or {}).get("tasksTotal") or 0,
        "groups": [
            {"key": key, "label": label, "steps": steps[i], "state": bars(situation, group)[i]}
            for i, (key, label, _) in enumerate(GROUPS)
        ],
        "gate": gate,
        "run": run,
        "blocked": summary.get("blocked"),
        "models": _models_for(c, group),
    }
    if gate:
        try:
            out["brief"] = brief(c, card)
        except Exception:
            out["brief"] = None
    return out


def _models_for(c, group: int) -> dict:
    """What the model picker of the Card tab shows: what Auto runs in the next steps, which models this Claude Code
    may use, and whether the developer asked to be asked at each run."""
    from ...domain.models import CATALOG, STEPS

    layers = c.model_policy
    upcoming = [skill for skill, part in STEPS if part >= group][:6]
    auto, seen = [], set()
    for skill in upcoming:
        chosen = layers.name_of(skill, skill)
        if chosen.model and (skill, chosen.model) not in seen:
            seen.add((skill, chosen.model))
            auto.append({"skill": skill, "model": chosen.model, "mine": chosen.rule.startswith("mine")})
    available = (c.model_settings.available() or {}).get("models") or {}
    return {
        "auto": auto[:4],
        "catalog": [{**m, "available": available.get(m["name"], {}).get("ok", True)} for m in CATALOG],
    }


# ------------------------------------------------------------------------------------------------------- runs
def runs(c) -> dict:
    """What the agents are doing now (with the latest lines of the live log), what ran last, and who waits."""
    from ...infrastructure.live_feed import history
    from . import run_state

    root = c.config.root
    live, recent, waiting = [], [], []
    for card in c.repo.cards():
        state = run_state(c, card)
        journal = c.journal.read(card)
        done = [e for e in journal if e.get("type") == "activity_completed"]
        for a in done[-6:]:
            recent.append(
                {
                    "card": card,
                    "name": _step_name(a),
                    "ok": bool(a.get("ok")),
                    "ts": a.get("ts"),
                    "age": age(a.get("ts")),
                    "tokens": int(a.get("tokens_in") or 0) + int(a.get("tokens_out") or 0),
                    "error": str(a.get("error") or "")[:120],
                }
            )
        if state.get("running"):
            started = next((e for e in reversed(journal) if e.get("type") == "workflow_started"), {})
            lines = []
            for item in history(root, card, 60)[-8:]:
                text = item.get("detail") or item.get("text") or item.get("tool") or ""
                if item.get("event") == "tool":
                    text = f"{item.get('tool')} {item.get('detail') or ''}".strip()
                if text:
                    lines.append(str(text).splitlines()[0][:110])
            live.append(
                {"card": card, "activity": state.get("activity"), "since": age(started.get("ts")), "lines": lines[-5:]}
            )
        else:
            questions = [q for q in c.list_questions().execute(card) if q.question.status == "open"]
            if questions:
                waiting.append({"card": card, "questions": len(questions)})
    recent.sort(key=lambda r: str(r.get("ts") or ""), reverse=True)
    return {"live": live, "recent": recent[:8], "waiting": waiting}


# -------------------------------------------------------------------------------------------------------- git
def _numstat(panel_root: Path, staged: bool) -> dict[str, tuple[int, int]]:
    args = ["git", "diff", "--numstat", *(["--cached"] if staged else [])]
    try:
        out = subprocess.run(args, cwd=panel_root, capture_output=True, text=True, timeout=30).stdout
    except (OSError, subprocess.TimeoutExpired):
        return {}
    stats = {}
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) == 3:
            added, removed = (int(x) if x.isdigit() else 0 for x in parts[:2])
            stats[parts[2]] = (added, removed)
    return stats


def git_view(c) -> dict:
    """Staged, changed and untracked files with their line counts, the branch, and the card waiting for a commit."""
    from ...infrastructure.git_panel import GitPanel

    root = c.config.root
    status = GitPanel(root).status()
    staged, changed = _numstat(root, True), _numstat(root, False)

    def lines_of(path: str) -> int:
        try:
            return sum(1 for _ in (root / path).open("rb"))
        except OSError:
            return 0

    out = {
        "branch": status["branch"],
        "ahead": status["ahead"],
        "behind": status["behind"],
        "upstream": status["upstream"],
        "staged": [
            {**f, "added": staged.get(f["path"], (0, 0))[0], "removed": staged.get(f["path"], (0, 0))[1]}
            for f in status["staged"]
        ],
        "changed": [
            {**f, "added": changed.get(f["path"], (0, 0))[0], "removed": changed.get(f["path"], (0, 0))[1]}
            for f in status["changed"]
        ],
        "untracked": [{**f, "added": lines_of(f["path"]), "removed": 0} for f in status["untracked"]][:200],
    }
    pending = None
    for card in c.repo.cards():
        found = c.commit_changes().pending(card)
        if found:
            pending = {"card": card, "scope": found.scope, "message": found.message}
            break
    out["pending"] = pending
    return out


def diff(c, path: str, staged: bool, limit: int = 120) -> dict:
    """One file's diff (the staged one or the one in the working tree; a new file as all added), cut to limit lines."""
    root = c.config.root
    if not path or path.startswith(("-", "/")) or ".." in Path(path).parts:
        raise ValueError("which file?")
    if staged:
        args = ["git", "diff", "--cached", "--no-color", "--", path]
    else:
        tracked = (
            subprocess.run(
                ["git", "ls-files", "--error-unmatch", "--", path], cwd=root, capture_output=True, timeout=30
            ).returncode
            == 0
        )
        args = (
            ["git", "diff", "--no-color", "--", path]
            if tracked
            else ["git", "diff", "--no-color", "--no-index", "--", os.devnull, path]
        )
    try:
        text = subprocess.run(args, cwd=root, capture_output=True, text=True, timeout=30).stdout
    except (OSError, subprocess.TimeoutExpired) as error:
        raise ValueError(str(error)) from error
    lines = text.splitlines()
    body = [line for line in lines if not line.startswith(("diff --git", "index ", "--- ", "+++ ", "new file mode"))]
    return {"path": path, "staged": staged, "text": "\n".join(body[:limit]), "more": max(0, len(body) - limit)}


def git_action(c, action: str, paths: list[str], message: str = "") -> dict:
    """The developer's own source control from the pane: stage, unstage, discard, commit (closing the card's commit
    gate when one waits) and push. Agents never reach here (orch mod is refused to them)."""
    from ...infrastructure.git_panel import GitError, GitPanel

    panel = GitPanel(c.config.root)
    try:
        if action == "stage":
            panel.stage_all() if paths == ["*"] else panel.stage(paths)
        elif action == "unstage":
            panel.unstage_all() if paths == ["*"] else panel.unstage(paths)
        elif action == "discard":
            panel.discard(paths)
        elif action == "commit":
            pending = next(((card, p) for card in c.repo.cards() if (p := c.commit_changes().pending(card))), None)
            text = " ".join((message or "").split())
            if pending:
                card, waiting = pending
                if not text:
                    text = waiting.message
                if not text.startswith(f"#{card}"):
                    text = f"#{card} {text}"
            sha = panel.commit(text)
            if pending:
                c.events.append(
                    pending[0],
                    {
                        "ts": c.clock.now(),
                        "type": "commit",
                        "scope": pending[1].scope,
                        "sha": sha,
                        "message": text,
                        "by": c.vcs.user_name(),
                        "via": "claude-code mod",
                    },
                )
            return {"done": f"committed {sha}: {text}", **git_view(c)}
        elif action == "push":
            branch = panel.push()
            return {"done": f"pushed {branch}", **git_view(c)}
        else:
            raise ValueError(f"unknown action {action}")
    except GitError as error:
        raise ValueError(str(error)) from error
    return git_view(c)


# ------------------------------------------------------------------------------------------------------ usage
def _period(c, period: str, start: str | None, end: str | None, sprint: str | None) -> tuple[dt.date, dt.date, str]:
    from ...application.use_cases.developers import today

    day = today(c.clock)
    if period == "today":
        return day, day, "today"
    if period in ("7d", "30d"):
        n = int(period[:-1])
        return day - dt.timedelta(days=n - 1), day, f"last {n} days"
    if period == "custom":
        try:
            first, last = dt.date.fromisoformat(str(start)), dt.date.fromisoformat(str(end or start))
        except ValueError as error:
            raise ValueError("custom period: --start and --end as YYYY-MM-DD") from error
        if first > last:
            raise ValueError("the period starts after it ends")
        return first, last, f"{first.isoformat()} → {last.isoformat()}"
    calendar = c.sprints().calendar()
    chosen = calendar.get(sprint) if sprint else calendar.current(day)
    if chosen is None:
        chosen = calendar.last()
    if chosen is None:
        raise ValueError("no sprint yet: orch sprint add")
    return chosen.first, chosen.last, chosen.id


def usage(
    c, period: str = "sprint", start: str | None = None, end: str | None = None, sprint: str | None = None
) -> dict:
    """Tokens in a period: the agents (from the runs), the developer's own terminal turns (by day, local) and the
    decisions made in the pane (no tokens), with totals by card, by step and per day."""
    first, last, label = _period(c, period, start, end, sprint)
    days = [(first + dt.timedelta(days=i)) for i in range((last - first).days + 1)]
    per_day = {d.isoformat(): {"agents": 0, "terminal": 0} for d in days}
    by_card: dict[str, int] = {}
    by_step: dict[str, int] = {}
    agents = terminal = decisions = runs_seen = 0
    usage_all = _usage_all(c)
    for card in c.repo.cards():
        for a in c.journal.read(card):
            if a.get("type") != "activity_completed":
                continue
            when = parse_ts(a.get("ts"))
            if not when or not first <= when.date() <= last:
                continue
            n = (
                int(a.get("tokens_in") or 0)
                + int(a.get("tokens_out") or 0)
                + int(a.get("cache_read") or 0)
                + int(a.get("cache_write") or 0)
            )
            agents += n
            runs_seen += 1
            by_card[card] = by_card.get(card, 0) + n
            step = str(a.get("skill") or a.get("suite") or a.get("kind") or "other")
            by_step[step] = by_step.get(step, 0) + n
            per_day[when.date().isoformat()]["agents"] += n
        for e in c.events.read(card):
            when = parse_ts(e.get("ts"))
            if when and first <= when.date() <= last and "mod" in str(e.get("via") or ""):
                decisions += 1
        for iso, n in ((usage_all.get(card) or {}).get("days") or {}).items():
            if iso in per_day:
                terminal += int(n or 0)
                by_card[card] = by_card.get(card, 0) + int(n or 0)
                per_day[iso]["terminal"] += int(n or 0)
    calendar = c.sprints().calendar()
    ids = [s.id for s in calendar.sprints]
    index = ids.index(label) if label in ids else -1
    from ...application.use_cases.developers import today

    return {
        "period": period,
        "label": label,
        "start": first.isoformat(),
        "end": last.isoformat(),
        "sprint": _sprint_numbers(c, label) if period == "sprint" and label in ids else None,
        "today": today(c.clock).isoformat(),
        "previous": ids[index - 1] if index > 0 else None,
        "next": ids[index + 1] if 0 <= index < len(ids) - 1 else None,
        "total": agents + terminal,
        "agents": agents,
        "terminal": terminal,
        "decisions": decisions,
        "runs": runs_seen,
        "cards": len(by_card),
        "byCard": sorted(({"card": k, "tokens": v} for k, v in by_card.items()), key=lambda x: -x["tokens"]),
        "byStep": sorted(({"step": k, "tokens": v} for k, v in by_step.items()), key=lambda x: -x["tokens"]),
        "perDay": [
            {"day": d, **v}
            for d, v in per_day.items()
            if dt.date.fromisoformat(d).weekday() < 5 or v["agents"] or v["terminal"]
        ],
    }


def _sprint_numbers(c, sprint_id: str) -> dict:
    """The same numbers as the studio's Sprints screen, for the Usage tab of a sprint."""
    from ..sprint_report import report

    s = report(c, sprint_id)["sprint"]
    keep = (
        "name",
        "goal",
        "state",
        "day",
        "workingDays",
        "cards",
        "shipped",
        "waiting",
        "agents",
        "carried",
        "firstTime",
        "decided",
        "cycleDays",
        "cost",
        "parts",
    )
    out = {k: s.get(k) for k in keep}
    out["open"] = [p["open"] for p in s.get("burndown") or [] if p["open"] is not None]
    return out


# ------------------------------------------------------------------------------------------------------- open
def _terminal_studio_settings(home: Path) -> dict:
    from ...infrastructure.local_db import LocalDatabase
    from ...infrastructure.machine_settings import MachineSettingsStore

    return MachineSettingsStore(LocalDatabase(home / "orch.db")).load("terminal_studio")


def _save_terminal_studio_settings(home: Path, data: dict) -> None:
    from ...infrastructure.local_db import LocalDatabase
    from ...infrastructure.machine_settings import MachineSettingsStore

    MachineSettingsStore(LocalDatabase(home / "orch.db")).save("terminal_studio", data)


def _answers(port: int, token: str) -> bool:
    try:
        request = urllib.request.Request(f"http://127.0.0.1:{port}/api/projects", headers={"X-Orch-Token": token})
        with urllib.request.urlopen(request, timeout=2) as response:
            return response.status == 200
    except Exception:
        return False


def _port_free(port: int) -> bool:
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


VIEW_PATH = {
    "board": "",
    "card": "/c/{card}",
    "runs": "/c/{card}/live",
    "commit": "/files?panel=git",
    "usage": "/c/{card}/review",
}


def _view_path(pid: str, view: str, card: str | None) -> str:
    path = VIEW_PATH.get(view, "")
    if "{card}" in path:
        path = path.format(card=card) if card else ("/sessions" if view == "runs" else "")
    return f"/p/{pid}{path}"


def _launcher_only(app: Path) -> bool:
    """Built without swiftc, the app is a shell script that opens the browser: it cannot take the view."""
    try:
        return (app / "Contents" / "MacOS" / "OrchStudio").read_bytes()[:2] == b"#!"
    except OSError:
        return True


def open_in_app(c, view: str = "board", card: str | None = None) -> dict | None:
    """macOS with the Orch Studio app installed: the app opens on the view (orchstudio://open?path=...), starting its own
    server when it is not running. None when there is no app (or it cannot take the link): the browser opens instead."""
    import urllib.parse

    from ...infrastructure.workspace import ProjectRegistry, config_home

    if sys.platform != "darwin" or c.env.get("ORCH_STUDIO_BROWSER"):
        return None
    from ..desktop import APP_NAME, app_path

    app = next((p for p in (app_path(), Path("/Applications") / f"{APP_NAME}.app") if p.exists()), None)
    if app is None or _launcher_only(app):
        return None
    project = ProjectRegistry(config_home(c.env), c.env).open(str(c.config.root))
    path = _view_path(project.id, view, card)
    link = "orchstudio://open?" + urllib.parse.urlencode({"path": path})
    done = subprocess.run(["open", "-a", str(app), link], capture_output=True, text=True)
    if done.returncode != 0:
        return None
    return {"app": str(app), "path": path, "started": False}


def open_studio(c, view: str = "board", card: str | None = None, launch: bool = True) -> dict:
    """The full studio on the view the pane shows: in the Orch Studio app when it is installed (macOS); otherwise in
    the browser, reusing the studio started for the terminal (its key is kept in <config>/terminal-studio.json) or
    starting orch serve in the background. Returns where it opened."""
    if launch:
        opened = open_in_app(c, view, card)
        if opened is not None:
            return opened
    import secrets
    import time
    import webbrowser

    from ...infrastructure.workspace import ProjectRegistry, config_home

    home = config_home(c.env)
    saved = _terminal_studio_settings(home)
    port = int(c.env.get("ORCH_TERMINAL_STUDIO_PORT") or saved.get("port") or TERMINAL_PORT)
    token = str(saved.get("token") or "") if int(saved.get("port") or 0) == port else ""
    started = False
    if not (token and _answers(port, token)):
        if not _port_free(port):
            raise ValueError(f"port {port} is taken by another program; close it or open the studio with orch serve")
        token = secrets.token_urlsafe(24)
        env = {k: v for k, v in c.env.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        env["ORCH_STUDIO_TOKEN"] = token
        log = c.config.orch_dir / "cache" / "runs" / "studio.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        flags = {"start_new_session": True} if os.name != "nt" else {"creationflags": 0x00000008}
        package = str(Path(__file__).resolve().parents[3])
        env["PYTHONPATH"] = package + os.pathsep + env.get("PYTHONPATH", "")
        argv = [
            sys.executable,
            "-c",
            "import sys; from orchstudio.interface.cli import main; sys.exit(main(sys.argv[1:]))",
            "serve",
            "--no-open",
            "--port",
            str(port),
            "--project",
            str(c.config.root),
        ]
        with log.open("ab") as out:
            subprocess.Popen(
                argv, cwd=c.config.root, env=env, stdout=out, stderr=out, stdin=subprocess.DEVNULL, **flags
            )
        home.mkdir(parents=True, exist_ok=True)

        _save_terminal_studio_settings(home, {"port": port, "token": token})
        started = True
        for _ in range(40):
            if _answers(port, token):
                break
            time.sleep(0.25)
    project = ProjectRegistry(home, c.env).open(str(c.config.root))
    url = f"http://127.0.0.1:{port}{_view_path(project.id, view, card)}#token={token}"
    if launch:
        webbrowser.open(url)
    return {"url": url.split("#")[0], "started": started}
