"""Cross-project queue of what needs the developer now (GET /api/attention)."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

from ..application.errors import FlowError
from ..infrastructure.live_feed import history as live_history
from ..infrastructure.live_feed import last_action
from .claude_mod.pane import parse_ts, status_line

if TYPE_CHECKING:
    from .server import Studio


def _age_seconds(ts: str | None) -> float | None:
    if not ts:
        return None
    when = parse_ts(str(ts))
    if not when:
        return None
    from ..domain.timeutil import utc_now

    now = utc_now()
    if when.tzinfo is None:
        when = when.replace(tzinfo=now.tzinfo)
    return max(0.0, (now - when.astimezone(now.tzinfo)).total_seconds())


def _link(pid: str, card: str | None) -> str:
    return f"/p/{pid}" + (f"/c/{card}" if card else "")


def _ask_you(summary: dict) -> str:
    gate = summary.get("gate") or {}
    questions = gate.get("openQuestions") or []
    if questions:
        return f"{len(questions)} pergunta(s) abertas"
    choice = gate.get("choice") or ""
    if choice == "approve":
        waiting = ", ".join(w["target"] for w in gate.get("waiting") or []) or "o gate"
        return f"Aprovar {waiting}"
    if choice == "commit":
        return "Fazer commit do trabalho"
    return status_line(summary).lstrip("◆ ").lstrip("? ")


def attention_for_project(studio: Studio, pid: str) -> list[dict]:
    """Items for one open project; skips missing folders and unprepared repos."""
    try:
        project = studio.project(pid)
    except Exception:
        return []
    root = Path(project.path)
    if not root.is_dir() or not (root / ".orch").is_dir():
        return []
    try:
        c = studio.container(pid)
        board = c.studio().board()
    except FlowError:
        return []

    out: list[dict] = []
    for summary in board:
        card = str(summary.get("id") or "")
        situation = summary.get("situation") or "ready"
        since = summary.get("updatedAt") or (summary.get("facts") or {}).get("createdAt")
        base = {
            "pid": pid,
            "projectName": project.name,
            "card": card,
            "title": summary.get("title") or card,
            "type": summary.get("type") or "feature",
            "phase": summary.get("phase") or "specify",
            "since": str(since or ""),
            "ageSeconds": _age_seconds(str(since) if since else None),
            "href": _link(pid, card),
        }
        if situation == "you":
            out.append({**base, "kind": "decision", "ask": _ask_you(summary)})
        elif situation == "blocked":
            detail = str(summary.get("blockedDetail") or summary.get("blocked") or "bloqueado")[:300]
            out.append({**base, "kind": "failure", "ask": detail})
        elif situation == "agent":
            live = last_action(live_history(root, card, 60))
            text = (live or {}).get("text") or status_line(summary)
            out.append({**base, "kind": "workflow", "ask": str(text)[:300]})
        gate = summary.get("gate") or {}
        for w in gate.get("waiting") or []:
            out.append(
                {
                    **base,
                    "kind": "wait",
                    "ask": f"Aguardando {w.get('target')}: {(w.get('what') or '')[:200]}",
                }
            )
    return out


def _project_level(studio: Studio, project) -> list[dict]:
    """Folder missing, not initialized, or orch doctor blocking the project."""
    root = Path(project.path)
    base = {
        "pid": project.id,
        "projectName": project.name,
        "card": "",
        "title": project.name,
        "type": "project",
        "phase": "",
        "since": "",
        "ageSeconds": None,
        "href": _link(project.id, None),
    }
    if not root.is_dir():
        return [{**base, "kind": "project", "ask": "Pasta não encontrada — localizar ou remover da lista"}]
    if not (root / ".orch").is_dir():
        return [{**base, "kind": "project", "ask": "Preparar o projeto (git e orch init)"}]
    try:
        blocked = studio.container(project.id).health().blocked()
    except FlowError:
        return []
    if not blocked:
        return []
    pending = blocked.get("pending") or []
    return [
        {
            **base,
            "kind": "doctor",
            "ask": f"{len(pending)} item(ns) pendentes no orch doctor",
        }
    ]


def attention_view(studio: Studio) -> dict:
    """All open projects: counts per project and flat item list, newest attention first."""
    projects = studio.projects.all()
    by_project: list[dict] = []
    items: list[dict] = []
    for project in projects:
        rows = _project_level(studio, project) + attention_for_project(studio, project.id)
        if not rows:
            continue
        by_project.append({"pid": project.id, "projectName": project.name, "count": len(rows)})
        items.extend(rows)

    def sort_key(row: dict) -> tuple:
        age = row.get("ageSeconds")
        kind_order = {"failure": 0, "decision": 1, "wait": 2, "workflow": 3}
        return (kind_order.get(row.get("kind") or "", 999), -(age if age is not None else 0))

    items.sort(key=sort_key)
    return {"projects": by_project, "items": items, "total": len(items)}
