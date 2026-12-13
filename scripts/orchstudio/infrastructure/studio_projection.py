"""Projeção de leitura do Orch Studio no .orch/orch.db (cards, decisões pendentes, execuções, custo diário)."""

from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from pathlib import Path

from ..application.use_cases.questions import ListQuestions
from ..domain.sprints import Sprint, card_sprint
from ..domain.timeutil import to_utc_z, utc_now_iso
from .card_owner import (
    backfill_entry_owner,
    backfill_sprint_ref,
    owner_name,
    resolve_owner,
    sprint_ref_from_entry,
)
from .migrations import configure_sqlite_connection
from .projection_sources import card_ids_from_sources, collect_sources, dirty_cards

PROJECTION_VERSION = "3"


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
CREATE TABLE IF NOT EXISTS projection_sources (
  path TEXT PRIMARY KEY,
  mtime_ns INTEGER NOT NULL,
  size INTEGER NOT NULL,
  digest TEXT NOT NULL,
  card_id TEXT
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
        """Garante projeção na versão atual; rebuild é um callable sem argumentos (reconstrução completa)."""
        if not self._path.is_file():
            rebuild()
            return
        with closing(self._connect()) as con:
            row = con.execute("SELECT value FROM projection_meta WHERE key='version'").fetchone()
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
            for row in con.execute(f"SELECT day, cost FROM cost_daily WHERE day IN ({placeholders})", days):
                out[str(row["day"])] = float(row["cost"])
        return out

    def cost_before(self, first_day: str) -> float:
        with closing(self._connect()) as con:
            row = con.execute("SELECT COALESCE(SUM(cost), 0) FROM cost_daily WHERE day < ?", (first_day,)).fetchone()
        return float(row[0] or 0)

    def project_cards(self) -> list[dict]:
        with closing(self._connect()) as con:
            return [dict(r) for r in con.execute("SELECT id, owner, owner_name, sprint_id, summary_json FROM cards")]

    def _stored_sources(self, con: sqlite3.Connection) -> dict[str, tuple[int, int, str]]:
        rows = con.execute("SELECT path, mtime_ns, size, digest FROM projection_sources").fetchall()
        return {str(r["path"]): (int(r["mtime_ns"]), int(r["size"]), str(r["digest"])) for r in rows}

    def _replace_sources(self, con: sqlite3.Connection, current: dict) -> None:
        con.execute("DELETE FROM projection_sources")
        con.executemany(
            "INSERT INTO projection_sources VALUES (?,?,?,?,?)",
            [(p, v[0], v[1], v[2], v[3]) for p, v in sorted(current.items())],
        )

    def _collect_pending_and_runs(
        self, card: str, summary: dict, queries, journal
    ) -> tuple[list[tuple], list[tuple], dict[str, float]]:
        pending_rows: list[tuple] = []
        agent_rows: list[tuple] = []
        cost_part: dict[str, float] = {}
        if summary.get("situation") == "you":
            pending_rows.append(
                (
                    card,
                    "gate",
                    _gate_ask(summary),
                    to_utc_z(summary.get("updatedAt")) or "",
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
                        to_utc_z(summary.get("updatedAt")) or "",
                        json.dumps(q.to_dict(), ensure_ascii=False),
                    )
                )
        runs: dict[str, dict] = {}
        for e in journal.read(card):
            kind = e.get("type", "")
            if kind == "workflow_started":
                runs[e.get("run")] = {
                    "trigger": e.get("trigger"),
                    "started_at": to_utc_z(e.get("ts")),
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
                        to_utc_z(e.get("ts")),
                        float(e.get("cost") or 0),
                        run.get("user") or e.get("user"),
                    )
                )
            elif kind == "activity_completed" and e.get("cost"):
                when = (to_utc_z(e.get("ts")) or "")[:10]
                if when:
                    cost_part[when] = cost_part.get(when, 0.0) + float(e["cost"])
        return pending_rows, agent_rows, cost_part

    def _summarize_card(
        self,
        card: str,
        queries,
        *,
        events,
        calendar,
        sprint_store,
        global_sprints,
        repo_root: Path,
        clock,
        sprint_refs: list[Sprint],
    ) -> dict | None:
        ev = events.read(card)
        task = queries._repo.load(card)
        entry_fm = task.entry.frontmatter if task.entry else {}
        owner = resolve_owner(entry_fm, ev, repo_root=repo_root, card=card, env=self._env)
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
        if summary.get("updatedAt"):
            summary["updatedAt"] = to_utc_z(summary["updatedAt"]) or summary["updatedAt"]
        return summary

    def sync(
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
        force_full: bool = False,
    ) -> int:
        """Ingestão incremental: reprocessa só cards/arquivos alterados; remove cards apagados do git."""
        cards_dir = queries._repo._config.cards_dir
        team_path = repo_root / ".orch" / "team.json"
        team_rel = team_path.relative_to(repo_root).as_posix() if team_path.is_file() else ".orch/team.json"
        current = collect_sources(cards_dir, team_path)
        fs_cards = card_ids_from_sources(current, cards_dir)

        with closing(self._connect()) as con:
            row = con.execute("SELECT value FROM projection_meta WHERE key='version'").fetchone()
            if force_full or not row or row[0] != PROJECTION_VERSION:
                con.close()
                return self.rebuild(
                    queries,
                    events=events,
                    journal=journal,
                    team=team,
                    sprint_store=sprint_store,
                    global_sprints=global_sprints,
                    repo_root=repo_root,
                    clock=clock,
                )
            cards_n = con.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
            if cards_n == 0 and fs_cards:
                con.close()
                return self.rebuild(
                    queries,
                    events=events,
                    journal=journal,
                    team=team,
                    sprint_store=sprint_store,
                    global_sprints=global_sprints,
                    repo_root=repo_root,
                    clock=clock,
                )
            stored = self._stored_sources(con)
            if not stored and fs_cards:
                con.close()
                return self.rebuild(
                    queries,
                    events=events,
                    journal=journal,
                    team=team,
                    sprint_store=sprint_store,
                    global_sprints=global_sprints,
                    repo_root=repo_root,
                    clock=clock,
                )

            team_fp = stored.get(team_rel)
            cur_team = current.get(team_rel)
            team_changed = cur_team and team_fp != cur_team[:3]
            need = fs_cards if team_changed else dirty_cards(stored, current, team_rel=team_rel)
            db_cards = {r[0] for r in con.execute("SELECT id FROM cards").fetchall()}
            removed = db_cards - fs_cards
            need |= removed
            if not need and stored == {p: v[:3] for p, v in current.items()}:
                return len(db_cards)

        return self._apply_partial(
            queries,
            events=events,
            journal=journal,
            team=team,
            sprint_store=sprint_store,
            global_sprints=global_sprints,
            repo_root=repo_root,
            clock=clock,
            current_sources=current,
            dirty=need,
            removed=removed,
            fs_cards=fs_cards,
        )

    def _apply_partial(
        self,
        queries,
        *,
        events,
        journal,
        team,
        sprint_store,
        global_sprints,
        repo_root,
        clock,
        current_sources,
        dirty: set[str],
        removed: set[str],
        fs_cards: set[str],
    ) -> int:
        calendar = sprint_store.calendar()
        sprint_refs: list[Sprint] = []
        summaries: dict[str, dict] = {}

        for card in sorted(dirty & fs_cards):
            summary = self._summarize_card(
                card,
                queries,
                events=events,
                calendar=calendar,
                sprint_store=sprint_store,
                global_sprints=global_sprints,
                repo_root=repo_root,
                clock=clock,
                sprint_refs=sprint_refs,
            )
            if summary:
                summaries[card] = summary

        if global_sprints and sprint_refs:
            global_sprints.upsert_many(sprint_refs)

        users = (team or {}).get("users") or team or {}
        with closing(self._connect()) as con, con:
            for card in removed:
                con.execute("DELETE FROM cards WHERE id=?", (card,))
                con.execute("DELETE FROM pending_decisions WHERE card_id=?", (card,))
                con.execute("DELETE FROM agent_runs WHERE card_id=?", (card,))
            for card, summary in summaries.items():
                ev = events.read(card)
                entry_fm = queries._repo.load(card).entry
                entry_fm = entry_fm.frontmatter if entry_fm else {}
                owner = resolve_owner(entry_fm, ev, repo_root=repo_root, card=card, env=self._env)
                oname = owner_name(owner, ev, users)
                sid = card_sprint(ev) or (sprint_ref_from_entry(entry_fm) or {}).get("id")
                sprint = calendar.get(sid) if sid else None
                ref = sprint_ref_from_entry(entry_fm) if entry_fm else None
                summary = dict(summary)
                summary["owner"] = owner
                summary["ownerName"] = oname
                con.execute("DELETE FROM pending_decisions WHERE card_id=?", (card,))
                con.execute("DELETE FROM agent_runs WHERE card_id=?", (card,))
                pending, agents, _ = self._collect_pending_and_runs(card, summary, queries, journal)
                con.executemany("INSERT INTO pending_decisions VALUES (?,?,?,?,?)", pending)
                con.executemany("INSERT INTO agent_runs VALUES (?,?,?,?,?,?,?,?)", agents)
                con.execute(
                    "INSERT OR REPLACE INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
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
                        to_utc_z(summary.get("updatedAt")),
                        json.dumps(summary, ensure_ascii=False),
                    ),
                )

            con.execute("DELETE FROM cost_daily")
            cost_rows: dict[str, float] = {}
            for card in sorted(fs_cards):
                for e in journal.read(card):
                    if e.get("type") == "activity_completed" and e.get("cost"):
                        when = (to_utc_z(e.get("ts")) or "")[:10]
                        if when:
                            cost_rows[when] = cost_rows.get(when, 0.0) + float(e["cost"])
            con.executemany("INSERT INTO cost_daily VALUES (?,?)", list(cost_rows.items()))
            self._replace_sources(con, current_sources)
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('version', ?)",
                (PROJECTION_VERSION,),
            )
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('synced_at', ?)",
                (utc_now_iso(),),
            )
            total = con.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
        return int(total)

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
        from .utc_files import migrate_repo_timestamps

        migrate_repo_timestamps(repo_root, queries._repo._config.cards_dir)
        cards_dir = queries._repo._config.cards_dir
        team_path = repo_root / ".orch" / "team.json"
        current = collect_sources(cards_dir, team_path)

        calendar = sprint_store.calendar()
        summaries = []
        sprint_refs: list[Sprint] = []

        for card in queries._repo.cards():
            summary = self._summarize_card(
                card,
                queries,
                events=events,
                calendar=calendar,
                sprint_store=sprint_store,
                global_sprints=global_sprints,
                repo_root=repo_root,
                clock=clock,
                sprint_refs=sprint_refs,
            )
            if summary:
                summaries.append(summary)

        if global_sprints and sprint_refs:
            global_sprints.upsert_many(sprint_refs)

        pending_rows = []
        agent_rows = []
        cost_rows: dict[str, float] = {}

        users = (team or {}).get("users") or team or {}
        for summary in summaries:
            card = summary["id"]
            ev = events.read(card)
            owner = resolve_owner(
                (queries._repo.load(card).entry.frontmatter if queries._repo.load(card).entry else {}),
                ev,
                repo_root=repo_root,
                card=card,
                env=self._env,
            )
            oname = owner_name(owner, ev, users)
            summary["owner"] = owner
            summary["ownerName"] = oname
            p_rows, a_rows, c_part = self._collect_pending_and_runs(card, summary, queries, journal)
            pending_rows.extend(p_rows)
            agent_rows.extend(a_rows)
            for d, cost in c_part.items():
                cost_rows[d] = cost_rows.get(d, 0.0) + cost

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
                        to_utc_z(summary.get("updatedAt")),
                        json.dumps(summary, ensure_ascii=False),
                    ),
                )
            con.executemany("INSERT INTO pending_decisions VALUES (?,?,?,?,?)", pending_rows)
            con.executemany("INSERT INTO agent_runs VALUES (?,?,?,?,?,?,?,?)", agent_rows)
            con.executemany("INSERT INTO cost_daily VALUES (?,?)", list(cost_rows.items()))
            self._replace_sources(con, current)
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('version', ?)",
                (PROJECTION_VERSION,),
            )
            con.execute(
                "INSERT OR REPLACE INTO projection_meta VALUES ('rebuilt_at', ?)",
                (utc_now_iso(),),
            )
        return len(summaries)
