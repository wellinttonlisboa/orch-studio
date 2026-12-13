"""This terminal's own database (~/.config/orch/orch.db): what never comes from the repository files, so it is not
rebuilt with the index (.orch/orch.db) and is kept as written, ready to be synchronized with a central database later.

- health_runs / health_checks: every orch doctor run, for this machine and for each repository, what failed and what
  was fixed, how and by whom. The latest run of each scope decides whether orch runs (application/use_cases/health.py).
- profiles: the developer's avatar (name and e-mail come from git and are only copied here, with the date).
- terminal_commands: what the developer sent with Enter in a terminal of Orch Studio (the journal of the terminals).
- open_projects: folders opened in Orch Studio (during F2 also mirrored in projects.json when sync is on).
"""

from __future__ import annotations

import sqlite3
import uuid
from pathlib import Path

from .migrations import run_migrations


class LocalDatabase:
    def __init__(self, path: Path):
        self.path = path

    def _connect(self) -> sqlite3.Connection:
        run_migrations(self.path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self.path, timeout=10)
        con.row_factory = sqlite3.Row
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
        with self._connect() as con:
            return int(con.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])

    def list_open_projects(self) -> list[dict]:
        with self._connect() as con:
            return [dict(r) for r in con.execute("SELECT * FROM open_projects ORDER BY opened_at DESC")]

    def replace_open_projects(self, rows: list[dict]) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM open_projects")
            if rows:
                con.executemany(
                    "INSERT INTO open_projects (id, name, path, opened_at, owner, owner_name) VALUES (?,?,?,?,?,?)",
                    [
                        (
                            r["id"],
                            r["name"],
                            r["path"],
                            float(r.get("opened_at") or 0),
                            str(r.get("owner") or ""),
                            str(r.get("owner_name") or ""),
                        )
                        for r in rows
                    ],
                )
