"""The journal of the terminals (~/.config/orch/orch.db, table journal_entries): what developers sent in a terminal of
Orch Studio and what the agents ran, and the decisions taken, for the cards of every project.

Terminal commands are written here as they are sent. The agent activities and decisions live in each card's files
(workflow.jsonl, events.jsonl); `sync_project` copies them in when the files change (a fingerprint of their size and
mtime), so filters, search, sort, the total and the pages are one indexed SQL query.
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Literal

from .local_db import LocalDatabase

JournalSort = Literal["recent", "oldest", "duration", "cost"]
JournalActor = Literal["developer", "agent"]
SORTS: tuple[str, ...] = ("recent", "oldest", "duration", "cost")
ACTORS: tuple[str, ...] = ("developer", "agent")
MAX_LIMIT = 200
DEFAULT_LIMIT = 100

_ORDER = {
    "recent": "e.ts DESC, e.id DESC",
    "oldest": "e.ts ASC, e.id ASC",
    "duration": "e.seconds IS NULL, e.seconds DESC, e.ts DESC, e.id DESC",
    "cost": "e.cost IS NULL, e.cost DESC, e.ts DESC, e.id DESC",
}


@dataclass(frozen=True)
class JournalQuery:
    """One page of the journal. `projects` holds project ids ('' = the home folder) and `cards` (project, card) pairs;
    empty means every one of them; `terminal` keeps one terminal. `visible` are the projects of the studio:
    rows of other projects never show."""

    visible: tuple[str, ...]
    projects: tuple[str, ...] = ()
    cards: tuple[tuple[str, str], ...] = ()
    actors: tuple[str, ...] = ()
    terminal: str = ""
    q: str = ""
    sort: str = "recent"
    limit: int = DEFAULT_LIMIT
    offset: int = 0

    def __post_init__(self):
        if self.sort not in SORTS:
            raise ValueError(f"unknown sort: {self.sort}")
        if any(a not in ACTORS for a in self.actors):
            raise ValueError("unknown actor")
        if not 1 <= self.limit <= MAX_LIMIT:
            raise ValueError(f"limit must be between 1 and {MAX_LIMIT}")
        if self.offset < 0:
            raise ValueError("offset must not be negative")


def card_key(project: str, card: str) -> str:
    """The value of a card in the filter: '<project>/<card>' (a card id never has a slash)."""
    return f"{project}/{card}"


def parse_card_key(value: str) -> tuple[str, str]:
    project, sep, card = value.rpartition("/")
    if not sep or not card:
        raise ValueError(f"card filter must be <project>/<card>: {value}")
    return project, card


def fingerprint(files: Iterable[tuple[str, int, int]]) -> str:
    digest = hashlib.sha1()
    for path, size, mtime in sorted(files):
        digest.update(f"{path}:{size}:{mtime};".encode())
    return digest.hexdigest()


def _like(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


class TerminalJournal:
    def __init__(self, db: LocalDatabase):
        self._db = db

    # ------------------------------------------------------------ writes
    def record_command(self, row: dict) -> None:
        """A command a developer sent with Enter in a terminal."""
        with self._db._connect() as con:
            con.execute(
                "INSERT INTO journal_entries (source, source_key, ts, project, card, actor, name, user_id, command, cwd, "
                "terminal, result, origin) VALUES ('terminal', ?, ?, ?, ?, 'developer', ?, ?, ?, ?, ?, 'sent', 'terminal')",
                (
                    f"terminal:{uuid.uuid4().hex}",
                    row["ts"],
                    row.get("project", ""),
                    row.get("card", ""),
                    row.get("name", ""),
                    row.get("user", ""),
                    row["command"][:2000],
                    row.get("cwd", ""),
                    row.get("terminal", ""),
                ),
            )

    def is_current(self, pid: str, print_: str) -> bool:
        with self._db._connect() as con:
            row = con.execute("SELECT fingerprint FROM journal_sync WHERE project=?", (pid,)).fetchone()
        return bool(row) and row[0] == print_

    def replace_project(self, pid: str, print_: str, rows: list[dict], titles: dict[str, str]) -> None:
        """The agent activities and decisions of one project, and its card titles, as its files are now."""
        with self._db._connect() as con:
            con.execute("DELETE FROM journal_entries WHERE project=? AND source IN ('activity', 'decision')", (pid,))
            con.executemany(
                "INSERT OR REPLACE INTO journal_entries (source, source_key, ts, project, card, actor, name, command, "
                "cwd, terminal, result, seconds, cost, origin, detail_json) VALUES (?,?,?,?,?,?,?,?,?,'',?,?,?,?,?)",
                [
                    (
                        r["source"],
                        r["key"],
                        r["ts"],
                        pid,
                        r["card"],
                        r["actor"],
                        r.get("name", ""),
                        r["command"],
                        r.get("cwd", ""),
                        r["result"],
                        r.get("seconds"),
                        r.get("cost"),
                        r["origin"],
                        json.dumps(r.get("detail") or {}, ensure_ascii=False),
                    )
                    for r in rows
                ],
            )
            con.execute("DELETE FROM journal_cards WHERE project=?", (pid,))
            con.executemany(
                "INSERT INTO journal_cards (project, card, title) VALUES (?,?,?)",
                [(pid, card, title) for card, title in titles.items()],
            )
            con.execute("INSERT OR REPLACE INTO journal_sync (project, fingerprint) VALUES (?,?)", (pid, print_))

    # ------------------------------------------------------------ reads
    @staticmethod
    def _where(query: JournalQuery, *, with_cards: bool = True, with_actor: bool = True) -> tuple[str, list]:
        visible = ("",) + tuple(query.visible)
        clauses = [f"e.project IN ({','.join('?' * len(visible))})"]
        params: list = list(visible)
        if query.projects:
            clauses.append(f"e.project IN ({','.join('?' * len(query.projects))})")
            params += list(query.projects)
        if with_cards and query.cards:
            clauses.append(f"(e.project, e.card) IN (VALUES {','.join(['(?,?)'] * len(query.cards))})")
            params += [v for pair in query.cards for v in pair]
        if with_actor and query.actors:
            clauses.append(f"e.actor IN ({','.join('?' * len(query.actors))})")
            params += list(query.actors)
        if query.terminal:
            clauses.append("e.terminal = ?")
            params.append(query.terminal)
        if query.q.strip():
            clauses.append("e.command LIKE ? ESCAPE '\\'")
            params.append(_like(query.q.strip()))
        return " AND ".join(clauses), params

    def page(self, query: JournalQuery) -> dict:
        where, params = self._where(query)
        with self._db._connect() as con:
            total = int(con.execute(f"SELECT COUNT(*) FROM journal_entries e WHERE {where}", params).fetchone()[0])
            rows = con.execute(
                "SELECT e.*, coalesce(o.name, '') AS project_name, coalesce(c.title, '') AS card_title "
                "FROM journal_entries e "
                "LEFT JOIN open_projects o ON o.id = e.project "
                "LEFT JOIN journal_cards c ON c.project = e.project AND c.card = e.card "
                f"WHERE {where} ORDER BY {_ORDER[query.sort]} LIMIT ? OFFSET ?",
                [*params, query.limit, query.offset],
            ).fetchall()
        shown = query.offset + len(rows)
        return {
            "rows": [_view(r) for r in rows],
            "total": total,
            "offset": query.offset,
            "limit": query.limit,
            "nextOffset": shown if shown < total else None,
        }

    def options(self, query: JournalQuery) -> dict:
        """The projects and cards that have rows, with how many: the projects for every row the other filters keep,
        the cards only of the chosen projects (all of them with none chosen)."""
        project_query = JournalQuery(visible=query.visible, actors=query.actors, q=query.q)
        p_where, p_params = self._where(project_query)
        c_where, c_params = self._where(query, with_cards=False)
        with self._db._connect() as con:
            projects = con.execute(
                "SELECT e.project AS id, coalesce(o.name, '') AS name, COUNT(*) AS count, MAX(e.ts) AS last "
                "FROM journal_entries e LEFT JOIN open_projects o ON o.id = e.project "
                f"WHERE {p_where} GROUP BY e.project ORDER BY last DESC",
                p_params,
            ).fetchall()
            cards = con.execute(
                "SELECT e.project AS project, coalesce(o.name, '') AS project_name, e.card AS card, "
                "coalesce(c.title, '') AS title, COUNT(*) AS count, MAX(e.ts) AS last "
                "FROM journal_entries e "
                "LEFT JOIN open_projects o ON o.id = e.project "
                "LEFT JOIN journal_cards c ON c.project = e.project AND c.card = e.card "
                f"WHERE {c_where} AND e.card <> '' GROUP BY e.project, e.card ORDER BY project_name, e.project, last DESC",
                c_params,
            ).fetchall()
        return {
            "projects": [{"id": r["id"], "name": r["name"], "count": int(r["count"])} for r in projects],
            "cards": [
                {
                    "key": card_key(r["project"], r["card"]),
                    "project": r["project"],
                    "projectName": r["project_name"],
                    "card": r["card"],
                    "title": r["title"],
                    "count": int(r["count"]),
                }
                for r in cards
            ],
        }


def _view(r: sqlite3.Row) -> dict:
    try:
        detail = json.loads(r["detail_json"] or "{}")
    except json.JSONDecodeError:
        detail = {}
    return {
        "id": str(r["id"]),
        "ts": r["ts"],
        "who": r["actor"],
        "name": r["name"] or r["user_id"],
        "command": r["command"],
        "where": r["cwd"],
        "terminal": r["terminal"],
        "card": r["card"],
        "cardTitle": r["card_title"],
        "result": r["result"],
        "seconds": r["seconds"],
        "cost": r["cost"],
        "origin": r["origin"],
        "project": r["project"],
        "projectName": r["project_name"],
        "detail": detail if isinstance(detail, dict) else {},
    }
