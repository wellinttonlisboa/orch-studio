# Phase F2 — SQLite migrations and open projects (report)

## Goal

Introduce versioned SQL migrations in the terminal local database (`~/.config/orch/orch.db`) and move the open-project list from `projects.json` to SQLite, with dual-write during the transition. No visual change and no change to `/api` route contracts.

## Schema

### Version control

| Table | Columns |
| --- | --- |
| `schema_migrations` | `version` (INTEGER PK), `applied_at` (TEXT ISO UTC) |

### Existing tables (migration `001_local_baseline.sql`)

Behavior unchanged: `health_runs`, `health_checks`, `terminal_commands`, `profiles` (same layout as before embedded `CREATE TABLE IF NOT EXISTS` in `local_db.py`).

### New table (migration `002_open_projects.sql`)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | studio project identifier |
| `name` | TEXT | folder name |
| `path` | TEXT UNIQUE | absolute path |
| `opened_at` | REAL | unix timestamp |
| `owner` | TEXT | email (git) of who opened |
| `owner_name` | TEXT | display name |

Index: `open_projects_opened` on `opened_at DESC`.

## Migrations

- Files in `scripts/orchstudio/infrastructure/migrations/*.sql`, numeric prefix (`001_…`, `002_…`).
- Runner: `scripts/orchstudio/infrastructure/migrations.py` → `run_migrations(path)`.
- Applied on **first connection** of `LocalDatabase` (server, doctor, profile, terminals, project registry).
- Each file runs in a **transaction** (`BEGIN IMMEDIATE`); version recorded only after success.
- **Idempotent**: re-applying does not change the database; migrations use `IF NOT EXISTS`.
- **Existing database** (health/profile/terminal tables only): `001` does not delete data; `002` only adds `open_projects`.

## Open projects: read, import, and dual write

| Step | Behavior |
| --- | --- |
| Initial import | If `open_projects` is empty and valid `projects.json` exists, import once when creating `ProjectRegistry`. |
| Read | Priority: SQLite. If the database fails (`sqlite3.Error`), fall back to `projects.json`. |
| Write | Writes SQLite; if `ORCH_PROJECTS_JSON_SYNC` is on **or** SQLite fails, also updates `projects.json`. |

### Flag to complete the switch

| Variable | Default | Effect |
| --- | --- | --- |
| `ORCH_PROJECTS_JSON_SYNC` | `1` | Dual write (database + JSON). |

**To confirm the switch** (after validating the studio lists and opens projects normally):

```bash
export ORCH_PROJECTS_JSON_SYNC=0
# restart orch serve / sessions using the studio
```

With `0`, new changes go only to the database. Old `projects.json` can be archived manually; it is not deleted automatically.

### Rolling back this phase (code)

1. Revert the PR in git.
2. Mirrored `projects.json` during the transition remains usable by older code.
3. Optional: copy `open_projects` rows back to JSON (SQLite query) if sync was disabled before revert.

### Operational rollback (data)

- While `ORCH_PROJECTS_JSON_SYNC=1` (default), JSON and database stay aligned.
- To use JSON only without reverting code: stop the studio, copy `open_projects` into `projects.json`, restore an older orch version.

## Tests

New file `tests/test_migrations.py`:

- migrate from scratch and idempotent re-application;
- preserve `health_runs` on a pre-existing database;
- import `projects.json` (missing, empty, corrupt);
- dual write and `ORCH_PROJECTS_JSON_SYNC=0`;
- read/write fallback when the database is unavailable (mock).

All tests use a temporary directory (`ORCH_HOME` / `tempfile`), never `~/.config/orch`.

Full suite: `pytest`, `ruff`, Biome/Vitest in existing CI.

## Main files

- `scripts/orchstudio/infrastructure/migrations.py`
- `scripts/orchstudio/infrastructure/migrations/001_local_baseline.sql`
- `scripts/orchstudio/infrastructure/migrations/002_open_projects.sql`
- `scripts/orchstudio/infrastructure/local_db.py` — migrations + `open_projects` CRUD
- `scripts/orchstudio/infrastructure/workspace.py` — `ProjectRegistry`, `projects_json_sync_enabled`
- `scripts/orchstudio/interface/server.py` — passes `env` to registry
- `pyproject.toml` — packages `migrations/*.sql`

## How to validate locally

```bash
python3 -m pip install -e ".[dev]"
python3 -m ruff check scripts tests
python3 -m pytest tests/test_migrations.py -v
python3 -m pytest -q

cd web && npm ci && npm run lint && npm run test && npm run build
ORCH_HOME=$(mktemp -d) orch serve   # port 4317; open/close projects in the studio
```

## F2 addendum — per-machine owner, soft delete, and pragmas (migration `003`)

### Owner business rules

- Each folder opened in Orch Studio has **one owner** (lowercase Git email), stored only in this machine’s global database (`~/.config/orch/orch.db`, `open_projects` table). The owner does **not** go to repository files or the project’s git.
- **Open** (or reopen) the same folder: updates `opened_at` and restores the row if it was removed from the list; the **owner does not change**, even if another developer is logged into Git on this machine.
- **Open without identity** (no `user.email` in project or global git, no `identity.json`, no local profile): fails with a message asking for `git config --global user.email`.
- Identity resolution order on open: `git -C <folder> config`, global Git, `identity.json`, latest profile in `profiles`.

### Migration `003_open_projects_owner_soft_delete.sql`

| Column / object | Effect |
| --- | --- |
| `owner` | `NOT NULL` + `CHECK (trim(owner) <> '')`; values always lowercase |
| `removed_at` | optional `REAL`; set on **forget** (logical removal) |
| Trigger `open_projects_owner_immutable` | `UPDATE` that changes `owner` is rejected |
| Backfill (Python, before SQL) | Rows with empty `owner` get machine identity (same as `claim()`); if no identity, `legacy@orch.sem-identidade` (keeps the row; `claim()` or reopen with Git configured fixes later) |

### Soft delete (`forget`)

- **forget** does not delete the row: sets `removed_at`.
- Projects with `removed_at` are excluded from `list_open_projects`, `/api/projects`, and mirror `projects.json` (with sync on).
- Reopening the same folder clears `removed_at` and keeps the original owner.

### SQLite pragmas (`LocalDatabase` and migration runner)

Every connection applies:

| PRAGMA | Value |
| --- | --- |
| `journal_mode` | `WAL` |
| `foreign_keys` | `ON` |
| `busy_timeout` | `5000` (ms) |

### Dual `projects.json` generation

Unchanged: with `ORCH_PROJECTS_JSON_SYNC=1` (default), JSON lists only **active** projects (`removed_at IS NULL`); fallback and import behave the same.

### Rolling back this addendum

1. Revert the PR in git (code returns to migration `002` and physical forget).
2. **Data:** before revert, with sync on, `projects.json` reflects only active rows; to keep removed history, export full `open_projects` from SQLite.
3. **Schema only** (advanced): restore `orch.db` backup or recreate `open_projects` without `removed_at` and without `CHECK` (loses soft-deleted rows). Prefer backup taken before migration `003`.
4. Rows with owner `legacy@orch.sem-identidade` can be fixed manually in SQLite or by opening the project with Git configured (valid owners are not overwritten).