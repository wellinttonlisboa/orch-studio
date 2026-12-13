"""What changed in a project since the last look: new lines of the journals and of the agent's live output.

orch serve polls this and pushes the items to the browser as server-sent events. Claude Code's stream-json lines
are summarized (text, tool calls, results) so the browser never receives the raw prompt or file contents.
"""

from __future__ import annotations

import json
from pathlib import Path

from ..domain import card_layout as layout

WATCHED = (layout.JOURNAL, layout.EVENTS, layout.ROLLOUT)


class LiveFeed:
    def __init__(self, root: Path, cards_dir: Path, card: str | None = None):
        self._root, self._cards, self._card = root, cards_dir, card
        self._offsets: dict[Path, int] = {}
        self._prime()

    def _files(self) -> list[tuple[str, str, Path]]:
        out = []
        cards = (
            [self._cards / self._card]
            if self._card
            else ([p for p in self._cards.iterdir() if p.is_dir()] if self._cards.is_dir() else [])
        )
        for folder in cards:
            for name in WATCHED:
                out.append((folder.name, name.rsplit("/", 1)[-1].split(".")[0], folder / name))
        live = self._root / ".orch" / "cache" / "live"
        if self._card:
            out.append((self._card, "agent", live / f"{self._card}.jsonl"))
        elif live.is_dir():
            out += [(p.stem, "agent", p) for p in live.glob("*.jsonl")]
        return out

    def _prime(self) -> None:
        """Start from now: only what happens after the browser connected is sent."""
        for _, _, path in self._files():
            self._offsets[path] = path.stat().st_size if path.exists() else 0

    def poll(self) -> list[dict]:
        items = []
        for card, source, path in self._files():
            if not path.exists():
                continue
            size, start = path.stat().st_size, self._offsets.get(path, 0)
            if size < start:  # truncated: a new agent activity started
                start = 0
            if size == start:
                continue
            with path.open("rb") as handle:
                handle.seek(start)
                chunk = handle.read(size - start)
            complete = chunk.rfind(b"\n") + 1
            self._offsets[path] = start + complete
            for raw in chunk[:complete].splitlines():
                try:
                    record = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                item = summarize(record) if source == "agent" else {"kind": source, **_short(record)}
                if item:
                    items.append({"card": card, **item})
        return items


def history(root: Path, card: str, limit: int = 400) -> list[dict]:
    """The agent's current (or last) activity from its start, summarized, for a browser that opens mid-run."""
    path = root / ".orch" / "cache" / "live" / f"{card}.jsonl"
    if not path.exists():
        return []
    items: list[dict] = []
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            item = summarize(json.loads(raw))
        except (json.JSONDecodeError, AttributeError):
            continue
        if item and item.get("event") == "many":
            items += item["items"]
        elif item:
            items.append(item)
    return [{"card": card, **i} for i in items[-limit:]]


def last_action(items: list[dict]) -> dict | None:
    """The newest thing the agent did, for a board tile: a tool call, else what it last said; with when it started."""
    start = next((i for i in reversed(items) if i.get("event") == "start"), None)
    head = {"skill": start.get("skill"), "task": start.get("task"), "started": start.get("started")} if start else {}
    for item in reversed(items):
        if item.get("event") == "tool":
            return {**head, "event": "tool", "tool": item.get("tool"), "detail": item.get("detail")}
        if item.get("event") == "text":
            return {**head, "event": "text", "text": (str(item.get("text") or "").splitlines() or [""])[0][:140]}
    return {**head, "event": "start"} if start else None


def _short(record: dict) -> dict:
    keep = (
        "ts",
        "type",
        "key",
        "skill",
        "step",
        "ok",
        "artifact",
        "stage",
        "gate",
        "message",
        "command",
        "cost",
        "actor",
        "note",
        "env",
        "version",
        "item",
        "model",
        "via",
        "outcome",
    )
    return {k: record[k] for k in keep if k in record}


def summarize(record: dict) -> dict | None:
    kind = record.get("type")
    if kind == "orch_activity":
        return {
            "kind": "agent",
            "event": "start",
            "skill": record.get("skill"),
            "task": record.get("task"),
            "model": record.get("model"),
            "artifact": record.get("artifact"),
            "mode": record.get("mode"),
            "started": record.get("started"),
        }
    if kind == "system" and record.get("subtype") == "init":
        return {"kind": "agent", "event": "init", "model": record.get("model")}
    if kind == "assistant":
        out = []
        for block in (record.get("message") or {}).get("content") or []:
            if block.get("type") == "text" and block.get("text", "").strip():
                out.append({"kind": "agent", "event": "text", "text": block["text"].strip()[:20000]})
            elif block.get("type") == "tool_use" and block.get("name") in TODO_TOOLS:
                out.append({"kind": "agent", "event": "todo", **_todo(block.get("name"), block.get("input") or {})})
            elif block.get("type") == "tool_use":
                out.append(
                    {
                        "kind": "agent",
                        "event": "tool",
                        "tool": block.get("name"),
                        "detail": _tool_detail(block.get("name"), block.get("input") or {}),
                    }
                )
        return out[0] if len(out) == 1 else ({"kind": "agent", "event": "many", "items": out} if out else None)
    if kind == "user":
        for block in (record.get("message") or {}).get("content") or []:
            if isinstance(block, dict) and block.get("type") == "tool_result" and block.get("is_error"):
                text = block.get("content")
                text = text if isinstance(text, str) else json.dumps(text)[:300]
                return {"kind": "agent", "event": "tool_error", "text": str(text)[:300]}
        return None
    if kind == "result":
        return {
            "kind": "agent",
            "event": "result",
            "ok": not record.get("is_error"),
            "cost": record.get("total_cost_usd"),
            "turns": record.get("num_turns"),
            "text": str(record.get("result") or "")[:20000],
        }
    return None


TODO_TOOLS = ("TodoWrite", "TaskCreate", "TaskUpdate")


def _todo(name: str, data: dict) -> dict:
    """The agent's own task list: TodoWrite sends the whole list; TaskCreate and TaskUpdate change one item."""
    if name == "TodoWrite":
        return {
            "op": "set",
            "items": [
                {
                    "text": str(t.get("content") or t.get("activeForm") or "")[:300],
                    "status": str(t.get("status") or "pending"),
                }
                for t in data.get("todos") or []
                if isinstance(t, dict)
            ],
        }
    if name == "TaskCreate":
        return {"op": "add", "text": str(data.get("subject") or data.get("description") or "")[:300]}
    return {
        "op": "update",
        "id": str(data.get("taskId") or ""),
        "status": str(data.get("status") or ""),
        "text": str(data.get("subject") or "")[:300],
    }


def _tool_detail(name: str | None, data: dict) -> str:
    for key in ("command", "file_path", "path", "pattern", "url", "description"):
        if data.get(key):
            return str(data[key])[:200]
    return ""
