"""Projeção de leitura do Orch Studio no .orch/orch.db (cards, decisões pendentes, execuções, custo diário)."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

from ..application.use_cases.questions import ListQuestions
from ..domain.sprints import Sprint, card_sprint
from .card_owner import (
    backfill_entry_owner,
    backfill_sprint_ref,
    owner_name,
    resolve_owner,
    sprint_ref_from_entry,
)
from .migrations import configure_sqlite_connection

PROJECTION_VERSION = "1"


def _gate_ask(summary: dict) -> str:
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
    return "Decisão pendente"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS projection_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  title TEXT,
  type TEXT,
  situation TEXT,
  phase TEXT,
  owner TEXT NOT NULL DEFAULT '',
  owner_name TEXT NOT NULL DEFAULT '',
  sprint_id TEXT,
  sprint_name TEXT,
  sprint_start TEXT,
  sprint_end TEXT,
  updated_at TEXT,
  summary_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pending_decisions (
  card_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ask TEXT,
  since_ts TEXT,
  payload_json TEXT,
  PRIMARY KEY (card_id, kind)
);
CREATE TABLE IF NOT EXISTS agent_runs (
  card_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT,
  trigger TEXT,
  started_at TEXT,
  ended_at TEXT,
  cost REAL,
  user_id TEXT,
  PRIMARY KEY (card_id, run_id)
);
CREATE TABLE IF NOT EXISTS cost_daily (
  day TEXT PRIMARY KEY,
  cost REAL NOT NULL DEFAULT 0
);
"""


class StudioProjectionStore:
    def __init__(self, path: Path, env: dict | None = None):
        self._path = path
        self._env = env or {}

    def _connect(self) -> sqlite3.Connection:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self._path, timeout=10)
        con.row_factory = sqlite3.Row
        configure_sqlite_connection(con)
        con.executescript(_SCHEMA)
        return con

    def ensure(self, rebuild) -> None:
        """Garante projeção na versão atual; rebuild é um callable sem argumentos."""
        if not self._path.is_file():
            rebuild()
            return
        with closing(self._connect()) as con:
            row = con.execute(
                "SELECT value FROM projection_meta WHERE key='version'"
            ).fetchone()
            if not row or row[0] != PROJECTION_VERSION:
                rebuild()
                return
            cards_n = con.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
            if cards_n == 0:
                rebuild()

    def list_board(self) -> list[dict]:
        with closing(self._connect()) as con:
            rows = con.execute("SELECT summary_json FROM cards ORDER BY id").fetchall()
        return [json.loads(r["summary_json"]) for r in rows]

    def get_card_summary(self, card_id: str) -> dict | None:
        with closing(self._connect()) as con:
            row = con.execute("SELECT summary_json FROM cards WHERE id=?", (card_id,)).fetchone()
        return json.loads(row["summary_json"]) if row else None

    def cost_by_day(self, days: list[str]) -> dict[str, float]:
        out = {d: 0.0 for d in days}
        if not days:
            return out
        with closing(self._connect()) as con:
            placeholders = ",".join("?" * len(days))
            for row in con.execute(
                f"SELECT day, cost FROM cost_daily WHERE day IN ({placeholders})", days
            ):
                out[str(row["day"])] = float(row["cost"])
        return out

    def cost_before(self, first_day: str) -> float:
        with closing(self._connect()) as con:
            row = con.execute(
                "SELECT COALESCE(SUM(cost), 0) FROM cost_daily WHERE day < ?", (first_day,)
            ).fetchone()
        return float(row[0] or 0)

    def project_cards(self) -> list[dict]:
        with closing(self._connect()) as con:
            return [dict(r) for r in con.execute(
                "SELECT id, owner, owner_name, sprint_id, summary_json FROM cards"
            )]

    def rebuild(
        self,
        queries,
        *,
        events,
        journal,
        team: dict,
        sprint_store,
        global_sprints,
        repo_root: Path,
        clock,
    ) -> int:
        from ..application.use_cases.developers import today

        calendar = sprint_store.calendar()
        day = today(clock)
        summaries = []
        sprint_refs: list[Sprint] = []

        for card in queries._repo.cards():
            ev = events.read(card)
            task = queries._repo.load(card)
            entry_fm = task.entry.frontmatter if task.entry else {}
            owner = resolve_owner(
                entry_fm, ev, repo_root=repo_root, card=card, env=self._env
            )
            if owner and task.entry and not entry_fm.get("owner"):
                backfill_entry_owner(queries._repo, card, owner)
                task = queries._repo.load(card)
                entry_fm = task.entry.frontmatter if task.entry else {}
            sid = card_sprint(ev) or (sprint_ref_from_entry(entry_fm) or {}).get("id")
            sprint = calendar.get(sid) if sid else None
            if sprint is None and sid:
                ref = sprint_ref_from_entry(entry_fm)
                if ref and ref.get("start") and ref.get("end"):
                    try:
                        sprint = Sprint(
                            id=ref["id"],
                            name=ref.get("name") or f"Sprint {ref['id']}",
                            start=ref["start"],
                            end=ref["end"],
                        )
                    except ValueError:
                        sprint = None
            if sprint:
                sprint_refs.append(sprint)
                backfill_sprint_ref(queries._repo, card, sprint)
            try:
                summary = queries.summary(card)
            except Exception as error:
                summary = {
                    "id": card,
                    "title": card,
                    "error": str(error),
                    "situation": "blocked",
                    "phase": "specify",
                    "phaseIndex": 0,
                }
            summaries.append(summary)

        if global_sprints and sprint_refs:
            global_sprints.upsert_many(sprint_refs)

        pending_rows = []
        agent_rows = []
        cost_rows: dict[str, float] = {}

        for summary in summaries:
            card = summary["id"]
            ev = events.read(card)
            entry_fm = queries._repo.load(card).entry
            entry_fm = entry_fm.frontmatter if entry_fm else {}
            owner = resolve_owner(entry_fm, ev, repo_root=repo_root, card=card, env=self._env)
            users = (team or {}).get("users") or team or {}
            oname = owner_name(owner, ev, users)
            sid = card_sprint(ev) or (sprint_ref_from_entry(entry_fm) or {}).get("id")
            sprint = calendar.get(sid) if sid else None
            ref = sprint_ref_from_entry(entry_fm) if entry_fm else None

            if summary.get("situation") == "you":
                pending_rows.append(
                    (
                        card,
                        "gate",
                        _gate_ask(summary),
                        summary.get("updatedAt") or "",
                        json.dumps(summary.get("gate") or {}, ensure_ascii=False),
                    )
                )
            for q in ListQuestions(queries._repo).execute(card):
                if q.question.status == "open":
                    pending_rows.append(
                        (
                            card,
                            f"question:{q.question.id}",
                            q.question.text[:500],
                            summary.get("updatedAt") or "",
                            json.dumps(q.to_dict(), ensure_ascii=False),
                        )
                    )

            runs: dict[str, dict] = {}
            for e in journal.read(card):
                kind = e.get("type", "")
                if kind == "workflow_started":
                    runs[e.get("run")] = {
                        "trigger": e.get("trigger"),
                        "started_at": e.get("ts"),
                        "user": e.get("user"),
                    }
                elif kind in ("workflow_waiting", "workflow_blocked", "workflow_done", "workflow_cancelled"):
                    run = runs.get(e.get("run"), {})
                    agent_rows.append(
                        (
                            card,
                            e.get("run"),
                            kind.replace("workflow_", ""),
                            run.get("trigger"),
                            run.get("started_at"),
                            e.get("ts"),
                            float(e.get("cost") or 0),
                            run.get("user") or e.get("user"),
                        )
                    )
                elif kind == "activity_completed" and e.get("cost"):
                    when = str(e.get("ts") or "")[:10]
                    if when:
                        cost_rows[when] = cost_rows.get(when, 0.0) + float(e["cost"])

            summary["owner"] = owner
            summary["ownerName"] = oname

        with closing(self._connect()) as con, con:
            con.execute("DELETE FROM cards")
            con.execute("DELETE FROM pending_decisions")
            con.execute("DELETE FROM agent_runs")
            con.execute("DELETE FROM cost_daily")
            for summary in summaries:
                card = summary["id"]
                ev = events.read(card)
                entry_fm = queries._repo.load(card).entry
                entry_fm = entry_fm.frontmatter if entry_fm else {}
                owner = resolve_owner(entry_fm, ev, repo_root=repo_root, card=card, env=self._env)
                users = (team or {}).get("users") or team or {}
                oname = owner_name(owner, ev, users)
                sid = card_sprint(ev) or (sprint_ref_from_entry(entry_fm) or {}).get("id")
                sprint = calendar.get(sid) if sid else None
                ref = sprint_ref_from_entry(entry_fm) if entry_fm else None
                con.execute(
                    "INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        card,
                        summary.get("title"),
                        summary.get("type"),
                        summary.get("situation"),
                        summary.get("phase"),
                        owner,
                        oname,
                        sid or (ref or {}).get("id"),
                        (sprint.name if sprint else (ref or {}).get("name")),
                        (sprint.start if sprint else (ref or {}).get("start")),
                        (sprint.end if sprint else (ref or {}).get("end")),
                        summary.get("updatedAt"),
                        json.dumps(summary, ensure_ascii=False),
                    ),
                )
            con.executemany(
                "INSERT INTO pending_decisions VALUES (?,?,?,?,?)", pending_rows
            )
            con.executemany("INSERT INTO agent_runs VALUES (?,?,?,?,?,?,?,?)", agent_rows)
            con.executemany(
                "INSERT INTO cost_daily VALUES (?,?)", list(cost_rows.items())
            )
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('version', ?)",
                (PROJECTION_VERSION,),
            )
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('rebuilt_at', ?)",
                (datetime.now().astimezone().replace(microsecond=0).isoformat(),),
            )
        return len(summaries)