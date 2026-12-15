"""Migrações SQL versionadas do banco local do terminal (~/.config/orch/orch.db)."""

from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
from pathlib import Path

from ..domain.timeutil import to_utc_z, utc_now_iso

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
    db_path = home / "orch.db"
    if db_path.is_file():
        try:
            con = sqlite3.connect(db_path, timeout=5)
            row = con.execute("SELECT value_json FROM machine_settings WHERE key='identity'").fetchone()
            con.close()
            if row:
                data = json.loads(row[0])
                if isinstance(data, dict) and data.get("user"):
                    return str(data["user"]), str(data.get("name") or "")
        except Exception:
            pass
    return "", ""


def _import_machine_settings(con: sqlite3.Connection, home: Path) -> None:
    """Importa JSON legados uma vez e remove os arquivos."""
    mapping = {
        "models": home / "models.json",
        "models_available": home / "models-available.json",
        "identity": home / "identity.json",
        "terminal_studio": home / "terminal-studio.json",
    }
    now = utc_now_iso()
    for key, path in mapping.items():
        if not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            path.unlink(missing_ok=True)
            continue
        if not isinstance(data, dict):
            path.unlink(missing_ok=True)
            continue
        con.execute(
            "INSERT OR REPLACE INTO machine_settings (key, value_json, updated_at) VALUES (?,?,?)",
            (key, json.dumps(data, ensure_ascii=False), now),
        )
        path.unlink(missing_ok=True)

    projects = home / "projects.json"
    if not projects.is_file():
        return
    try:
        existing = int(con.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])
    except sqlite3.Error:
        existing = 0
    if existing == 0:
        try:
            payload = json.loads(projects.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            payload = []
        if isinstance(payload, list):
            for item in payload:
                if not isinstance(item, dict):
                    continue
                try:
                    owner = str(item.get("owner") or "").strip().lower()
                    if not owner:
                        continue
                    opened = item.get("opened_at", 0)
                    opened_iso = to_utc_z(opened) or utc_now_iso()
                    con.execute(
                        "INSERT OR REPLACE INTO open_projects (id, name, path, opened_at, owner, owner_name, removed_at) "
                        "VALUES (?,?,?,?,?,?,NULL)",
                        (
                            str(item["id"]),
                            str(item["name"]),
                            str(item["path"]),
                            opened_iso,
                            owner,
                            str(item.get("owner_name") or ""),
                        ),
                    )
                except (KeyError, TypeError, sqlite3.Error):
                    continue
    projects.unlink(missing_ok=True)


def _migrate_utc_local_db(con: sqlite3.Connection) -> None:
    cols = {row[1]: row[2] for row in con.execute("PRAGMA table_info(open_projects)")}
    if cols.get("opened_at") == "REAL":
        rows = [dict(r) for r in con.execute("SELECT * FROM open_projects")]
        con.execute("DROP TABLE open_projects")
        con.execute(
            "CREATE TABLE open_projects ("
            "id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, "
            "opened_at TEXT NOT NULL, owner TEXT NOT NULL CHECK (trim(owner) <> ''), "
            "owner_name TEXT NOT NULL DEFAULT '', removed_at TEXT)"
        )
        con.execute("CREATE INDEX IF NOT EXISTS open_projects_opened ON open_projects (opened_at DESC)")
        con.execute(
            "CREATE INDEX IF NOT EXISTS open_projects_path_active ON open_projects (path) WHERE removed_at IS NULL"
        )
        con.execute(
            "CREATE TRIGGER open_projects_owner_immutable "
            "BEFORE UPDATE OF owner ON open_projects "
            "FOR EACH ROW "
            "WHEN lower(trim(NEW.owner)) <> lower(trim(OLD.owner)) "
            "BEGIN SELECT RAISE(ABORT, 'open_projects.owner is immutable'); END"
        )
        for row in rows:
            opened = to_utc_z(row.get("opened_at")) or utc_now_iso()
            removed = to_utc_z(row.get("removed_at")) if row.get("removed_at") not in (None, "", 0) else None
            con.execute(
                "INSERT INTO open_projects (id, name, path, opened_at, owner, owner_name, removed_at) "
                "VALUES (?,?,?,?,?,?,?)",
                (
                    row["id"],
                    row["name"],
                    row["path"],
                    opened,
                    row["owner"],
                    row.get("owner_name") or "",
                    removed,
                ),
            )

    for table, column in (
        ("health_runs", "ts"),
        ("terminal_commands", "ts"),
        ("profiles", "updated"),
        ("sprints", "created_at"),
        ("sprints", "closed_at"),
        ("schema_migrations", "applied_at"),
    ):
        try:
            for row in con.execute(
                f"SELECT rowid, {column} FROM {table} WHERE {column} IS NOT NULL AND {column} <> ''"
            ):
                norm = to_utc_z(row[1])
                if norm and norm != row[1]:
                    con.execute(f"UPDATE {table} SET {column}=? WHERE rowid=?", (norm, row[0]))
        except sqlite3.Error:
            continue


def _move_terminal_commands(con: sqlite3.Connection) -> None:
    """Version 12: the terminal commands move to journal_entries, with the project id instead of the folder path."""
    tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if "terminal_commands" not in tables:
        return
    by_path: dict[str, str] = {}
    if "open_projects" in tables:
        for row in con.execute("SELECT id, path FROM open_projects ORDER BY removed_at IS NULL, opened_at"):
            for path in {str(row[1]), _resolved(str(row[1]))}:
                by_path[path] = str(row[0])
    for row in con.execute(
        "SELECT id, ts, root, terminal, cwd, card, user_id, name, command FROM terminal_commands"
    ).fetchall():
        root = str(row[2] or "")
        project = "" if not root else by_path.get(root) or by_path.get(_resolved(root))
        if project is None:  # a folder no longer opened in the studio: its rows never showed
            continue
        con.execute(
            "INSERT INTO journal_entries (source, source_key, ts, project, card, actor, name, user_id, command, cwd, "
            "terminal, result, origin) VALUES ('terminal', ?, ?, ?, ?, 'developer', ?, ?, ?, ?, ?, 'sent', 'terminal')",
            (
                f"terminal:v12-{row[0]}",
                str(row[1] or ""),
                project,
                str(row[5] or ""),
                str(row[7] or ""),
                str(row[6] or ""),
                str(row[8] or ""),
                str(row[4] or ""),
                str(row[3] or ""),
            ),
        )
    con.execute("DROP TABLE terminal_commands")


def _resolved(path: str) -> str:
    try:
        return str(Path(path).resolve())
    except (OSError, RuntimeError):
        return path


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
    empty = con.execute("SELECT COUNT(*) FROM open_projects WHERE trim(coalesce(owner, '')) = ''").fetchone()[0]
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
        now = utc_now_iso()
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
                if version == 6:
                    _import_machine_settings(con, home)
                if version == 7:
                    _migrate_utc_local_db(con)
                if version == 12:
                    _move_terminal_commands(con)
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
