"""Migrações SQL versionadas do banco local do terminal (~/.config/orch/orch.db)."""

from __future__ import annotations

import os
import re
import sqlite3
import subprocess
from datetime import UTC, datetime
from pathlib import Path

_MIGRATION_NAME = re.compile(r"\A(\d+)_")

# Preenchido na migração 003 quando não há git/identity.json; documentado no relatório F2.
LEGACY_OWNER_FALLBACK = "legacy@orch.sem-identidade"
LEGACY_OWNER_NAME_FALLBACK = "Sem identidade Git"


def migrations_dir() -> Path:
    return Path(__file__).parent / "migrations"


def configure_sqlite_connection(con: sqlite3.Connection) -> None:
    """Pragmas do banco global local (CLI e servidor concorrentes)."""
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA foreign_keys=ON")
    con.execute("PRAGMA busy_timeout=5000")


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


def _git_env(env: dict | None) -> dict[str, str]:
    return {**os.environ, **env} if env else dict(os.environ)


def _global_git_identity(env: dict | None = None) -> tuple[str, str]:
    run_env = _git_env(env)
    try:
        proc = subprocess.run(
            ["git", "config", "user.email"],
            capture_output=True,
            text=True,
            timeout=5,
            env=run_env,
        )
        email = proc.stdout.strip()
        proc = subprocess.run(
            ["git", "config", "user.name"],
            capture_output=True,
            text=True,
            timeout=5,
            env=run_env,
        )
        name = proc.stdout.strip()
        return email, name
    except (OSError, subprocess.TimeoutExpired):
        return "", ""


def git_identity_at(path: Path, env: dict | None = None) -> tuple[str, str]:
    """user.email / user.name do repositório na pasta (como git -C)."""
    run_env = _git_env(env)
    try:
        email = subprocess.run(
            ["git", "-C", str(path), "config", "user.email"],
            capture_output=True,
            text=True,
            timeout=5,
            env=run_env,
        ).stdout.strip()
        name = subprocess.run(
            ["git", "-C", str(path), "config", "user.name"],
            capture_output=True,
            text=True,
            timeout=5,
            env=run_env,
        ).stdout.strip()
        return email, name
    except (OSError, subprocess.TimeoutExpired):
        return "", ""


def _identity_from_home(home: Path) -> tuple[str, str]:
    try:
        from .developers import FileIdentityStore

        stored = FileIdentityStore(home).load()
        if stored and stored.user:
            return stored.user, stored.name or ""
    except Exception:
        pass
    return "", ""


def _profile_fallback(con: sqlite3.Connection) -> tuple[str, str]:
    row = con.execute(
        "SELECT email, name FROM profiles WHERE trim(coalesce(email, '')) <> '' ORDER BY updated DESC LIMIT 1"
    ).fetchone()
    if row is None:
        return "", ""
    return str(row[0] or "").strip(), str(row[1] or "").strip()


def resolve_machine_owner(
    con: sqlite3.Connection, home: Path, *, env: dict | None = None, project_path: Path | None = None
) -> tuple[str, str]:
    """Identidade do desenvolvedor nesta máquina (mesma ordem do claim): git do projeto, git global, identity.json, perfil."""
    email, name = "", ""
    if project_path is not None:
        email, name = git_identity_at(project_path, env)
    if not email:
        email, name = _global_git_identity(env)
    if not email:
        email, name = _identity_from_home(home)
    if not email:
        email, name = _profile_fallback(con)
    return email.strip().lower(), name.strip()


def _backfill_empty_open_project_owners(con: sqlite3.Connection, home: Path) -> None:
    """Antes da migração 003: nenhuma linha pode ficar sem dono (CHECK na tabela nova)."""
    try:
        cols = {row[1] for row in con.execute("PRAGMA table_info(open_projects)")}
    except sqlite3.Error:
        return
    if "owner" not in cols:
        return
    empty = con.execute(
        "SELECT COUNT(*) FROM open_projects WHERE trim(coalesce(owner, '')) = ''"
    ).fetchone()[0]
    if not empty:
        return
    email, name = resolve_machine_owner(con, home)
    if not email:
        email, name = LEGACY_OWNER_FALLBACK, LEGACY_OWNER_NAME_FALLBACK
    con.execute(
        "UPDATE open_projects SET owner=?, owner_name=CASE WHEN trim(coalesce(owner_name,''))='' THEN ? ELSE owner_name END "
        "WHERE trim(coalesce(owner, '')) = ''",
        (email.lower(), name),
    )


def run_migrations(db_path: Path) -> list[int]:
    """Aplica migrações pendentes de forma transacional e idempotente. Retorna as versões aplicadas nesta chamada."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    home = db_path.parent
    con = sqlite3.connect(db_path, timeout=10)
    con.row_factory = sqlite3.Row
    configure_sqlite_connection(con)
    try:
        done = applied_versions(con)
        applied: list[int] = []
        now = datetime.now(UTC).replace(microsecond=0).isoformat()
        for sql_file in sorted(migrations_dir().glob("*.sql"), key=lambda p: _version(p)):
            version = _version(sql_file)
            if version in done:
                continue
            if version == 3:
                _backfill_empty_open_project_owners(con, home)
                con.commit()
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