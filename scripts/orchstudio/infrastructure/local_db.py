"""This terminal's own database (~/.config/orch/orch.db): what never comes from the repository files, so it is not
rebuilt with the index (.orch/orch.db) and is kept as written, ready to be synchronized with a central database later.

- health_runs / health_checks: every orch doctor run, for this machine and for each repository, what failed and what
  was fixed, how and by whom. The latest run of each scope decides whether orch runs (application/use_cases/health.py).
- profiles: the developer's avatar (name and e-mail come from git and are only copied here, with the date).
- terminal_commands: what the developer sent with Enter in a terminal of Orch Studio (the journal of the terminals).
- open_projects: folders opened in Orch Studio (during F2 also mirrored in projects.json when sync is on).
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from pathlib import Path

from ..domain.timeutil import parse_ts, to_utc_z, utc_now_iso
from .migrations import configure_sqlite_connection, run_migrations


def _opened_at_storage(value) -> str:
    return to_utc_z(value) or utc_now_iso()


def opened_at_epoch(value) -> float:
    when = parse_ts(value)
    return float(when.timestamp()) if when else 0.0


class LocalDatabase:
    def __init__(self, path: Path):
        self.path = path

    def _connect(self) -> sqlite3.Connection:
        run_migrations(self.path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self.path, timeout=10)
        con.row_factory = sqlite3.Row
        configure_sqlite_connection(con)
        return con

    # ------------------------------------------------------------ health
    def save_run(self, run: dict, checks: list[dict]) -> str:
        run_id = run.get("id") or uuid.uuid4().hex
        with self._connect() as con:
            con.execute(
                "INSERT INTO health_runs VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    run_id,
                    run["ts"],
                    run["scope"],
                    run.get("root", ""),
                    run["version"],
                    run["fingerprint"],
                    run.get("user", ""),
                    run.get("client", ""),
                    run["blocking"],
                    run["warnings"],
                    run.get("fixed", 0),
                ),
            )
            con.executemany(
                "INSERT INTO health_checks VALUES (?,?,?,?,?,?,?,?,?)",
                [
                    (
                        run_id,
                        ch["key"],
                        ch["name"],
                        int(ch["ok"]),
                        int(ch["required"]),
                        ch["detail"],
                        ch["how"],
                        ch["fix"],
                        ch.get("fixed", ""),
                    )
                    for ch in checks
                ],
            )
        return run_id

    def latest(self, scope: str, root: str = "") -> dict | None:
        if not self.path.exists():
            return None
        with self._connect() as con:
            row = con.execute(
                "SELECT * FROM health_runs WHERE scope=? AND root=? ORDER BY ts DESC, rowid DESC LIMIT 1", (scope, root)
            ).fetchone()
            if row is None:
                return None
            checks = [
                dict(r) for r in con.execute("SELECT * FROM health_checks WHERE run_id=? ORDER BY rowid", (row["id"],))
            ]
        run = dict(row)
        run["checks"] = [{**ch, "ok": bool(ch["ok"]), "required": bool(ch["required"])} for ch in checks]
        return run

    # ------------------------------------------------------------ profile
    def profile(self, user: str) -> dict | None:
        if not user or not self.path.exists():
            return None
        with self._connect() as con:
            row = con.execute("SELECT * FROM profiles WHERE user_id=?", (user,)).fetchone()
        return dict(row) if row else None

    def save_profile(
        self,
        user: str,
        name: str,
        email: str,
        updated: str,
        avatar: bytes | None = None,
        avatar_type: str | None = None,
        keep_avatar: bool = True,
    ) -> None:
        old = self.profile(user) or {}
        if keep_avatar and avatar is None:
            avatar, avatar_type = old.get("avatar"), old.get("avatar_type")
        with self._connect() as con:
            con.execute(
                "INSERT OR REPLACE INTO profiles VALUES (?,?,?,?,?,?)",
                (user, name, email, avatar, avatar_type, updated),
            )

    # ------------------------------------------------------------ terminals
    def save_command(self, row: dict) -> None:
        with self._connect() as con:
            con.execute(
                "INSERT INTO terminal_commands (ts, root, terminal, cwd, card, user_id, name, command) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (
                    row["ts"],
                    row["root"],
                    row["terminal"],
                    row["cwd"],
                    row.get("card", ""),
                    row.get("user", ""),
                    row.get("name", ""),
                    row["command"][:2000],
                ),
            )

    def commands(self, root: str, limit: int = 300) -> list[dict]:
        if not self.path.exists():
            return []
        with self._connect() as con:
            return [
                dict(r)
                for r in con.execute(
                    "SELECT * FROM terminal_commands WHERE root=? ORDER BY ts DESC, id DESC LIMIT ?", (root, limit)
                )
            ]

    # ------------------------------------------------------------ open projects
    def open_project_count(self) -> int:
        """Projetos ativos (não removidos da lista)."""
        with self._connect() as con:
            return int(con.execute("SELECT COUNT(*) FROM open_projects WHERE removed_at IS NULL").fetchone()[0])

    def list_open_projects(self, *, active_only: bool = True) -> list[dict]:
        with self._connect() as con:
            if active_only:
                sql = "SELECT * FROM open_projects WHERE removed_at IS NULL ORDER BY opened_at DESC"
            else:
                sql = "SELECT * FROM open_projects ORDER BY opened_at DESC"
            return [dict(r) for r in con.execute(sql)]

    def get_open_project_by_path(self, path: str) -> dict | None:
        with self._connect() as con:
            row = con.execute(
                "SELECT * FROM open_projects WHERE path=? ORDER BY removed_at IS NULL DESC, opened_at DESC LIMIT 1",
                (path,),
            ).fetchone()
        return dict(row) if row else None

    def restore_or_insert_open_project(self, row: dict, *, preserve_owner: bool) -> None:
        """Reabre ou insere: preserva dono da linha existente (ativa ou removida)."""
        path = str(row["path"])
        existing = self.get_open_project_by_path(path)
        owner = str(row.get("owner") or "").strip().lower()
        owner_name = str(row.get("owner_name") or "")
        if existing and preserve_owner and str(existing.get("owner") or "").strip():
            owner = str(existing["owner"]).strip().lower()
            owner_name = str(existing.get("owner_name") or owner_name)
        if not owner:
            raise sqlite3.IntegrityError("open_projects.owner is required")
        with self._connect() as con:
            if existing:
                con.execute(
                    "UPDATE open_projects SET name=?, opened_at=?, owner_name=?, removed_at=NULL WHERE path=?",
                    (row["name"], _opened_at_storage(row.get("opened_at")), owner_name, path),
                )
            else:
                con.execute(
                    "INSERT INTO open_projects (id, name, path, opened_at, owner, owner_name, removed_at) "
                    "VALUES (?,?,?,?,?,?,NULL)",
                    (
                        row["id"],
                        row["name"],
                        path,
                        _opened_at_storage(row.get("opened_at")),
                        owner,
                        owner_name,
                    ),
                )

    def mark_open_project_removed(self, project_id: str) -> None:
        with self._connect() as con:
            con.execute(
                "UPDATE open_projects SET removed_at=? WHERE id=? AND removed_at IS NULL",
                (utc_now_iso(), project_id),
            )

    def claim_unowned_open_projects(self, owner: str, owner_name: str) -> None:
        owner = owner.strip().lower()
        if not owner:
            return
        with self._connect() as con:
            con.execute(
                "UPDATE open_projects SET owner=?, owner_name=? "
                "WHERE removed_at IS NULL AND trim(coalesce(owner, '')) = ''",
                (owner, owner_name),
            )

    def replace_open_projects(self, rows: list[dict]) -> None:
        """Substitui só projetos ativos; preserva linhas removidas no histórico."""
        with self._connect() as con:
            con.execute("DELETE FROM open_projects WHERE removed_at IS NULL")
            if rows:
                con.executemany(
                    "INSERT INTO open_projects (id, name, path, opened_at, owner, owner_name, removed_at) "
                    "VALUES (?,?,?,?,?,?,NULL)",
                    [
                        (
                            r["id"],
                            r["name"],
                            r["path"],
                            _opened_at_storage(r.get("opened_at")),
                            str(r.get("owner") or "").strip().lower(),
                            str(r.get("owner_name") or ""),
                        )
                        for r in rows
                    ],
                )

    def get_setting_raw(self, key: str) -> str | None:
        with self._connect() as con:
            row = con.execute("SELECT value_json FROM machine_settings WHERE key=?", (key,)).fetchone()
        return str(row[0]) if row else None

    def get_setting(self, key: str) -> dict | list | None:
        raw = self.get_setting_raw(key)
        if raw is None:
            return None
        try:
            return json.loads(raw)
        except (TypeError, ValueError):
            return None

    def set_setting(self, key: str, value, updated: str) -> None:
        payload = json.dumps(value, ensure_ascii=False)
        with self._connect() as con:
            con.execute(
                "INSERT OR REPLACE INTO machine_settings (key, value_json, updated_at) VALUES (?,?,?)",
                (key, payload, updated),
            )

    def sqlite_pragmas(self) -> dict[str, str]:
        with self._connect() as con:
            journal = con.execute("PRAGMA journal_mode").fetchone()[0]
            fk = con.execute("PRAGMA foreign_keys").fetchone()[0]
            busy = con.execute("PRAGMA busy_timeout").fetchone()[0]
        return {"journal_mode": journal, "foreign_keys": str(fk), "busy_timeout": str(busy)}

    # ------------------------------------------------------------ sprints (global)
    def list_sprints(self) -> list:
        from ..domain.sprints import Sprint

        with self._connect() as con:
            rows = con.execute("SELECT * FROM sprints ORDER BY start_date, id").fetchall()
        out = []
        for row in rows:
            try:
                off = json.loads(row["off_days"] or "[]")
            except (TypeError, ValueError):
                off = []
            out.append(
                Sprint(
                    id=row["id"],
                    name=row["name"],
                    start=row["start_date"],
                    end=row["end_date"],
                    goal=row["goal"] or "",
                    off=tuple(off),
                    created_by=row["created_by"] or "",
                    created_at=row["created_at"] or "",
                    closed_at=row["closed_at"] or "",
                    closed_by=row["closed_by"] or "",
                )
            )
        return out

    def replace_sprints(self, sprints: list) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM sprints")
            con.executemany(
                "INSERT INTO sprints (id, name, start_date, end_date, goal, off_days, created_by, created_at, "
                "closed_at, closed_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
                [
                    (
                        s.id,
                        s.name,
                        s.start,
                        s.end,
                        s.goal or "",
                        json.dumps(list(s.off)),
                        s.created_by or "",
                        s.created_at or "",
                        s.closed_at or "",
                        s.closed_by or "",
                    )
                    for s in sprints
                ],
            )

    def upsert_sprint(self, sprint) -> None:
        existing = {s.id: s for s in self.list_sprints()}
        existing[sprint.id] = sprint
        self.replace_sprints(list(existing.values()))
