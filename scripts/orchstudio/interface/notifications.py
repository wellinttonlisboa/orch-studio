"""Cross-project notifications for the studio (GET /api/notifications, POST /api/notifications/read)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import TYPE_CHECKING

from ..application.errors import FlowError
from .attention import _age_seconds, _link
from .claude_mod.pane import status_line

if TYPE_CHECKING:
    from .server import Studio

_KIND_YOU = "you"
_KIND_BAD = "bad"
_KIND_OK = "ok"

_GATE_TEXT = {
    "feature": "Confira o card refinado: critérios, tamanho e dúvidas",
    "bug": "Confira o diagnóstico do bug e os testes que provam a correção",
    "spec": "Leia juntos a análise técnica, o plano de testes e o plano de desenvolvimento",
    "commit": "Revisar e commitar",
    "prompts": "Aprove os prompts: o build de cada task começa depois",
    "review": "Confira o review: achados abertos e o que foi corrigido",
    "test-report": "Confira o relatório de testes",
    "signoff": "Dar o veredito da revisão",
    "homolog": "Publicar em homologação e registre a versão",
    "validation": "Validar em homologação",
    "deploy": "Publicar em produção",
    "release": "Confirme o deploy e a janela de observação",
    "postmortem": "Aprove o postmortem do hotfix",
}


def _read_store(home: Path) -> set[str]:
    path = home / "notifications-read.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        ids = data.get("ids") if isinstance(data, dict) else []
        return {str(x) for x in ids} if isinstance(ids, list) else set()
    except (OSError, ValueError, TypeError, json.JSONDecodeError):
        return set()


def _write_store(home: Path, ids: set[str]) -> None:
    path = home / "notifications-read.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps({"ids": sorted(ids)}, ensure_ascii=False, indent=2) + "\n"
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(body, encoding="utf-8")
    os.replace(tmp, path)


def _day_label(age: float | None) -> str:
    if age is None:
        return "Antes"
    if age < 86_400:
        return "Hoje"
    if age < 172_800:
        return "Ontem"
    return "Antes"


def _type_label_you(summary: dict) -> str:
    gate = summary.get("gate") or {}
    questions = gate.get("openQuestions") or []
    if questions:
        return "Responder dúvidas"
    name = str(gate.get("name") or "")
    if name in _GATE_TEXT:
        return _GATE_TEXT[name].split(":")[0].split("·")[0][:80]
    choice = str(gate.get("choice") or "")
    if choice == "commit":
        return "Revisar e commitar"
    if choice == "validate":
        return "Validar em homologação"
    if choice == "verdict":
        return "Veredito da revisão"
    if choice == "deploy":
        return "Publicar em homologação" if name == "homolog" else "Publicar em produção"
    return "Precisa de você"


def _type_label_bad(summary: dict) -> str:
    raw = str(summary.get("blockedDetail") or summary.get("blocked") or "").lower()
    if "claude" in raw or "limite" in raw or "limit" in raw:
        return "Card parado · limite do Claude"
    if "falha" in raw or "test" in raw:
        return "Card parado · falhas seguidas"
    return "Card parado"


def _text_you(summary: dict) -> str:
    gate = summary.get("gate") or {}
    questions = gate.get("openQuestions") or []
    if questions:
        return f"Responder {len(questions)} dúvida(s) do refinamento"
    name = gate.get("name")
    if name and name in _GATE_TEXT:
        return _GATE_TEXT[name]
    return status_line(summary).lstrip("◆ ").lstrip("? ").lstrip("⎇ ")


def _text_bad(summary: dict) -> str:
    detail = str(summary.get("blockedDetail") or summary.get("blocked") or "bloqueado")
    if not detail.startswith("Parou"):
        return f"Parou: {detail[:240]}"
    return detail[:280]


def _items_for_card(pid: str, project_name: str, summary: dict, c) -> list[dict]:
    card = str(summary.get("id") or "")
    since = summary.get("updatedAt") or (summary.get("facts") or {}).get("createdAt")
    age = _age_seconds(str(since) if since else None)
    base = {
        "pid": pid,
        "projectName": project_name,
        "card": card,
        "title": summary.get("title") or card,
        "since": str(since or ""),
        "ageSeconds": age,
        "day": _day_label(age),
        "href": _link(pid, card),
    }
    situation = summary.get("situation") or "ready"
    out: list[dict] = []
    if situation == "you":
        out.append(
            {
                **base,
                "id": f"{pid}/{card}/you",
                "kind": _KIND_YOU,
                "type": _type_label_you(summary),
                "text": _text_you(summary),
            }
        )
    elif situation == "blocked":
        out.append(
            {
                **base,
                "id": f"{pid}/{card}/blocked",
                "kind": _KIND_BAD,
                "type": _type_label_bad(summary),
                "text": _text_bad(summary),
            }
        )
    elif situation == "done":
        try:
            prod = c.rollout().status(card).production
        except FlowError:
            prod = None
        if prod:
            at = str(prod.get("at") or since or "")
            age_d = _age_seconds(at or None)
            if age_d is not None and age_d > 14 * 86_400:
                return out
            out.append(
                {
                    **base,
                    "id": f"{pid}/{card}/delivered",
                    "kind": _KIND_OK,
                    "type": "Entregue",
                    "text": "Entregue em produção",
                    "since": at or base["since"],
                    "ageSeconds": age_d,
                    "day": _day_label(age_d),
                }
            )
    return out


def _collect_items(studio: Studio) -> list[dict]:
    items: list[dict] = []
    for project in studio.projects.all():
        root = Path(project.path)
        if not root.is_dir() or not (root / ".orch").is_dir():
            continue
        try:
            c = studio.container(project.id)
            board = c.studio().board()
        except FlowError:
            continue
        for summary in board:
            items.extend(_items_for_card(project.id, project.name, summary, c))

    def sort_key(row: dict) -> tuple:
        kind_order = {_KIND_BAD: 0, _KIND_YOU: 1, _KIND_OK: 2}
        age = row.get("ageSeconds")
        return (kind_order.get(row.get("kind") or "", 9), -(age if age is not None else 0))

    items.sort(key=sort_key)
    return items


FILTERS = ("all", "unread", "needsYou")
DEFAULT_LIMIT = 30
MAX_LIMIT = 100


GROUPS = ("none", "date", "project")
_DATE_KEYS = {"Hoje": "today", "Ontem": "yesterday"}


def _group_of(row: dict, group: str) -> tuple[str, str | None]:
    """The group key of a notification and, for projects, the project name as its label."""
    if group == "date":
        return _DATE_KEYS.get(str(row.get("day") or ""), "before"), None
    if group == "project":
        return str(row.get("pid") or ""), str(row.get("projectName") or "")
    return "", None


def _order_by_group(items: list[dict], group: str) -> tuple[list[dict], list[dict]]:
    """Items ordered so each group is contiguous (groups in order of first appearance), plus the group totals."""
    if group == "none":
        return [{**x, "groupKey": None} for x in items], []
    order: list[str] = []
    buckets: dict[str, list[dict]] = {}
    labels: dict[str, str | None] = {}
    for row in items:
        key, label = _group_of(row, group)
        if key not in buckets:
            order.append(key)
            buckets[key] = []
            labels[key] = label
        buckets[key].append({**row, "groupKey": key})
    ordered = [row for key in order for row in buckets[key]]
    groups = [{"key": key, "label": labels[key], "total": len(buckets[key])} for key in order]
    return ordered, groups


def _page_args(query: dict) -> tuple[str, int, int, str]:
    flt = str(query.get("filter") or "all")
    if flt not in FILTERS:
        raise FlowError(f"unknown notifications filter: {flt}")
    try:
        offset = int(str(query.get("cursor") or "0"))
        limit = int(str(query.get("limit") or DEFAULT_LIMIT))
    except ValueError as error:
        raise FlowError("cursor and limit must be integers") from error
    if offset < 0 or limit < 1:
        raise FlowError("cursor must be >= 0 and limit >= 1")
    grp = str(query.get("group") or "none")
    if grp not in GROUPS:
        raise FlowError(f"unknown notifications group: {grp}")
    return flt, offset, min(limit, MAX_LIMIT), grp


def _apply_filter(items: list[dict], flt: str) -> list[dict]:
    if flt == "unread":
        return [x for x in items if x["unread"]]
    if flt == "needsYou":
        return [x for x in items if x.get("kind") == _KIND_YOU]
    return items


def notifications_view(studio: Studio, query: dict | None = None) -> dict:
    """One page of notifications for a filter, with the counts of every filter and the next cursor."""
    flt, offset, limit, grp = _page_args(query or {})
    read = _read_store(studio.home)
    items = [{**row, "unread": row["id"] not in read} for row in _collect_items(studio)]
    matching, groups = _order_by_group(_apply_filter(items, flt), grp)
    page = matching[offset : offset + limit]
    end = offset + limit
    unread_actions = [x for x in items if x["unread"] and x.get("kind") != _KIND_OK]
    unread = sum(1 for x in items if x["unread"])
    return {
        "items": page,
        "filter": flt,
        "group": grp,
        "groups": groups,
        "total": len(matching),
        "counts": {
            "all": len(items),
            "unread": unread,
            "needsYou": sum(1 for x in items if x.get("kind") == _KIND_YOU),
        },
        "unread": unread,
        "actionUnread": len(unread_actions),
        "actionError": any(x.get("kind") == _KIND_BAD for x in unread_actions),
        "nextCursor": str(end) if end < len(matching) else None,
    }


def notifications_mark_read(studio: Studio, body: dict) -> dict:
    read = _read_store(studio.home)
    if body.get("all"):
        for row in _collect_items(studio):
            read.add(row["id"])
    else:
        nid = str(body.get("id") or "")
        if nid:
            read.add(nid)
    _write_store(studio.home, read)
    return notifications_view(studio)
