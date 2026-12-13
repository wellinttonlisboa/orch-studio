"""Busca da paleta de comandos (GET /api/command-palette)."""

from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

from ..application.errors import FlowError
from ..infrastructure import workspace

if TYPE_CHECKING:
    from .server import Studio

_MAX = 48


def _item(
    *,
    item_id: str,
    group: str,
    label: str,
    hint: str = "",
    icon: str = "file",
    href: str = "",
    tone: str = "",
    pid: str = "",
) -> dict:
    row = {
        "id": item_id,
        "group": group,
        "label": label,
        "hint": hint,
        "icon": icon,
        "href": href,
        "tone": tone or None,
    }
    if pid:
        row["pid"] = pid
    return row


def _search_project(studio: Studio, pid: str, q: str, out: list[dict]) -> None:
    try:
        project = studio.project(pid)
    except Exception:
        return
    root = Path(project.path)
    if not root.is_dir() or not (root / ".orch").is_dir():
        return
    try:
        tree = workspace.file_tree(root)
    except Exception:
        tree = {"files": [], "status": {}}
    for rel in tree.get("files") or []:
        if q not in rel.lower():
            continue
        st = (tree.get("status") or {}).get(rel, "")
        hint = "alterado" if st else ""
        out.append(
            _item(
                item_id=f"file:{pid}:{rel}",
                group="Arquivos",
                label=rel,
                hint=hint,
                icon="file",
                href=f"/p/{pid}/files?path={rel}",
                pid=pid,
            )
        )
        if len(out) >= _MAX:
            return
    try:
        board = studio.container(pid).studio().board()
    except FlowError:
        board = []
    for summary in board:
        cid = str(summary.get("id") or "")
        title = str(summary.get("title") or cid)
        hay = f"{cid} {title}".lower()
        if q not in hay:
            continue
        situation = str(summary.get("situation") or "")
        tone = "agent" if situation == "agent" else ""
        phase = str(summary.get("phase") or "")
        hint = "agentes trabalhando" if situation == "agent" else phase
        out.append(
            _item(
                item_id=f"card:{pid}:{cid}",
                group="Cards",
                label=f"{cid} · {title}",
                hint=hint,
                icon="card",
                href=f"/p/{pid}/c/{cid}",
                tone=tone,
                pid=pid,
            )
        )
        if len(out) >= _MAX:
            return
    try:
        kb = studio.container(pid).knowledge().snapshot()
    except FlowError:
        kb = {"adrs": [], "rules": []}
    for adr in kb.get("adrs") or []:
        title = str(adr.get("title") or "")
        adr_id = str(adr.get("id") or "")
        if q not in f"{adr_id} {title}".lower():
            continue
        card_src = str(adr.get("source") or "")
        hint = f"do card {card_src}" if card_src else ""
        out.append(
            _item(
                item_id=f"adr:{pid}:{adr_id}",
                group="Conhecimento",
                label=f"{adr_id} · {title}"[:120],
                hint=hint,
                icon="scale",
                href=f"/p/{pid}/knowledge?tab=adrs",
                pid=pid,
            )
        )
        if len(out) >= _MAX:
            return


def command_palette_view(studio: Studio, query: dict) -> dict:
    q = (query.get("q") or "").strip().lower()
    focus = (query.get("pid") or "").strip()
    if not q:
        return {"items": []}
    items: list[dict] = []
    if focus:
        _search_project(studio, focus, q, items)
    for project in studio.projects.all():
        if len(items) >= _MAX:
            break
        if project.id == focus:
            continue
        if not project.path:
            continue
        _search_project(studio, project.id, q, items)
    return {"items": items[:_MAX]}
