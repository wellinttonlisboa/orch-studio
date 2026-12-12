"""This terminal's own database (~/.config/orch/orch.db): what never comes from the repository files, so it is not
rebuilt with the index (.orch/orch.db) and is kept as written, ready to be synchronized with a central database later.

- health_runs / health_checks: every orch doctor run, for this machine and for each repository, what failed and what
  was fixed, how and by whom. The latest run of each scope decides whether orch runs (application/use_cases/health.py).
- profiles: the developer's avatar (name and e-mail come from git and are only copied here, with the date).
- terminal_commands: what the developer sent with Enter in a terminal of Orch Studio (the journal of the terminals).
"""

from __future__ import annotations

import sqlite3
import uuid
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS health_runs (
  id TEXT PRIMARY KEY, ts TEXT, scope TEXT, root TEXT, version TEXT, fingerprint TEXT,
  user_id TEXT, client_id TEXT, blocking INTEGER, warnings INTEGER, fixed INTEGER);
CREATE INDEX IF NOT EXISTS health_runs_latest ON health_runs (scope, root, ts);
CREATE TABLE IF NOT EXISTS health_checks (
  run_id TEXT, key TEXT, name TEXT, ok INTEGER, required INTEGER, detail TEXT, how TEXT, fix TEXT, fixed TEXT,
  PRIMARY KEY (run_id, key));
CREATE TABLE IF NOT EXISTS terminal_commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, root TEXT, terminal TEXT, cwd TEXT, card TEXT, user_id TEXT,
  name TEXT, command TEXT);
CREATE INDEX IF NOT EXISTS terminal_commands_root ON terminal_commands (root, ts);
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY, name TEXT, email TEXT, avatar BLOB, avatar_type TEXT, updated TEXT);
"""


class LocalDatabase:
    def __init__(self, path: Path):
        self.path = path

    def _connect(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(self.path, timeout=10)
        con.row_factory = sqlite3.Row
        con.executescript(SCHEMA)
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
