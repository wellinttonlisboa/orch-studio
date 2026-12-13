"""Migrações SQL versionadas do banco local do terminal (~/.config/orch/orch.db)."""

from __future__ import annotations

import re
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

_MIGRATION_NAME = re.compile(r"\A(\d+)_")


def migrations_dir() -> Path:
    return Path(__file__).parent / "migrations"


def _version(path: Path) -> int:
    match = _MIGRATION_NAME.match(path.name)
    if not match:
        raise ValueError(f"migration file must start with digits_: {path.name}")
    return int(match.group(1))


def _ensure_meta(con: sqlite3.Connection) -> None:
    con.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)")


def applied_versions(con: sqlite3.Connection) -> set[int]:
    _ensure_meta(con)
    return {int(row[0]) for row in con.execute("SELECT version FROM schema_migrations")}


def run_migrations(db_path: Path) -> list[int]:
    """Aplica migrações pendentes de forma transacional e idempotente. Retorna as versões aplicadas nesta chamada."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(db_path, timeout=10)
    con.row_factory = sqlite3.Row
    try:
        done = applied_versions(con)
        applied: list[int] = []
        now = datetime.now(UTC).replace(microsecond=0).isoformat()
        for sql_file in sorted(migrations_dir().glob("*.sql"), key=lambda p: _version(p)):
            version = _version(sql_file)
            if version in done:
                continue
            script = sql_file.read_text(encoding="utf-8")
            con.execute("BEGIN IMMEDIATE")
            try:
                con.executescript(script)
                con.execute(
                    "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                    (version, now),
                )
                con.execute("COMMIT")
                applied.append(version)
                done.add(version)
            except Exception:
                con.execute("ROLLBACK")
                raise
        return applied
    finally:
        con.close()


def list_migration_files() -> list[tuple[int, Path]]:
    files = [(_version(p), p) for p in migrations_dir().glob("*.sql")]
    return sorted(files, key=lambda item: item[0])
