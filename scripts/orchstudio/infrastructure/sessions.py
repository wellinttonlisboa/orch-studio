"""Chat sessions with an agent outside the flow of skills: .orch/sessions/SESSION-n/.

session.md   what the session is for, who opened it, the card and task it adjusts (if any), cost, commits
chat.jsonl   the conversation: what the developer said and what the agent did, turn by turn (role developer or agent)

A session is traced like a card: its id goes in the commit message (#SESSION-3: ...) and in the journal of the card it
adjusts. The files are versioned with the repository."""

from __future__ import annotations

import json
import re
from pathlib import Path

from . import markdown

ID = re.compile(r"^SESSION-(\d+)$")
# Sessions written before 2.9.0 call the developer's turns "person": the first read rewrites the file in the current
# format, so every session in the repository ends up with the same roles.
OLD_ROLE = "person"
FIELDS = (
    "id",
    "title",
    "card",
    "task",
    "status",
    "created_at",
    "created_by",
    "agent_session",
    "cost",
    "tokens_in",
    "tokens_out",
    "turns",
    "commits",
)


class FileSessionStore:
    def __init__(self, root: Path):
        self._dir = root / ".orch" / "sessions"

    def _folder(self, session: str) -> Path:
        if not ID.match(session):
            raise KeyError(f"not a session id: {session}")
        return self._dir / session

    def exists(self, session: str) -> bool:
        return ID.match(session or "") is not None and (self._dir / session / "session.md").exists()

    def create(self, title: str, by: str, now: str, card: str | None = None, task: str | None = None) -> str:
        self._dir.mkdir(parents=True, exist_ok=True)
        numbers = [int(m.group(1)) for p in self._dir.iterdir() if (m := ID.match(p.name))]
        session = f"SESSION-{max(numbers, default=0) + 1}"
        folder = self._dir / session
        folder.mkdir()
        self.save(
            session,
            {
                "id": session,
                "title": title,
                "card": card or "",
                "task": task or "",
                "status": "open",
                "created_at": now,
                "created_by": by,
                "agent_session": "",
                "cost": 0.0,
                "tokens_in": 0,
                "tokens_out": 0,
                "turns": 0,
                "commits": "",
            },
        )
        (folder / "chat.jsonl").write_text("", encoding="utf-8")
        return session

    def meta(self, session: str) -> dict:
        text = (self._folder(session) / "session.md").read_text(encoding="utf-8")
        data = markdown.parse_frontmatter(markdown.split(text)[0])
        texts = ("id", "title", "card", "task", "status", "created_at", "created_by", "agent_session", "commits")
        return {
            k: (str(data.get(k) if data.get(k) is not None else "") if k in texts else data.get(k, "")) for k in FIELDS
        }

    def save(self, session: str, meta: dict) -> None:
        lines = ["---"] + [f"{k}: {meta.get(k, '') if meta.get(k) is not None else ''}" for k in FIELDS] + ["---", ""]
        title = str(meta.get("title") or session)
        body = f"# {session}: {title}\n\nSessão de chat com um agente"
        body += (
            f", ajuste do card {meta['card']}" + (f" ({meta['task']})" if meta.get("task") else "")
            if meta.get("card")
            else ""
        )
        body += ". A conversa está em chat.jsonl.\n"
        self._folder(session).joinpath("session.md").write_text("\n".join(lines) + "\n" + body, encoding="utf-8")

    def update(self, session: str, **changes) -> dict:
        meta = {**self.meta(session), **changes}
        self.save(session, meta)
        return meta

    def append(self, session: str, items: list[dict]) -> None:
        with (self._folder(session) / "chat.jsonl").open("a", encoding="utf-8") as handle:
            for item in items:
                handle.write(json.dumps(item, ensure_ascii=False) + "\n")

    def chat(self, session: str) -> list[dict]:
        path = self._folder(session) / "chat.jsonl"
        out = []
        for line in path.read_text(encoding="utf-8").splitlines() if path.exists() else []:
            try:
                out.append(json.loads(line))
            except ValueError:
                continue
        if any(item.get("role") == OLD_ROLE for item in out):
            out = [{**item, "role": "developer"} if item.get("role") == OLD_ROLE else item for item in out]
            path.write_text("".join(json.dumps(item, ensure_ascii=False) + "\n" for item in out), encoding="utf-8")
        return out

    def all(self) -> list[dict]:
        if not self._dir.is_dir():
            return []
        found = [p.name for p in self._dir.iterdir() if ID.match(p.name) and (p / "session.md").exists()]
        return [self.meta(s) for s in sorted(found, key=lambda s: int(ID.match(s).group(1)), reverse=True)]
