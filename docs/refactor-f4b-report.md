# Phase F4b — SQLite projection, card owner, and global sprints (report)

## Goal

Materialize Orch Studio read models in the **project SQLite** (`<repo>/.orch/orch.db`) — board/kanban, project summary, sprints — while keeping **git files** (`specs/`, `.orch/` except `orch.db` and cache) as transport. Move **sprints** to the terminal global database (`~/.config/orch/orch.db`), with references stored on cards. Ensure canonical **card owner** (git email) in artifacts and events.

## What changed

### Projection in the project database

New module `infrastructure/studio_projection.py` with `PROJECTION_VERSION = 1` and tables:

| Table | Contents |
| --- | --- |
| `cards` | Board summary JSON (same contract as `GET /api/projects/{pid}/cards`) + `owner`, sprint, `updated_at` columns |
| `pending_decisions` | Open decisions/questions from gate and `ListQuestions` |
| `agent_runs` | Workflow runs (`workflow.jsonl`) |
| `cost_daily` | Cost aggregated by day (`activity_completed.cost`) |

- **Idempotent rebuild:** `RebuildStudioProjection` / `orch index` / post-command (`_refresh_index`) and each `StudioQueries.board()` rebuilds projection from files (equivalent to old “scan specs/”, but persisted in tables above).
- **Metrics:** legacy index (`SqliteMetricsStore`) stays in the same `orch.db`; metrics rebuild replaces the file and projection rebuilds after.

Endpoints using projection (OpenAPI contract unchanged):

- `GET /api/projects/{pid}/cards` (kanban)
- `GET /api/attention` (via `board()`)
- `GET /api/projects/{pid}/summary` (`costByDay` / `costBefore` via `cost_daily`)
- Sprint reports still call `studio.board()` (now projected)

### Card owner

- **Creation:** `CreateTask` writes `owner` (git email, lowercase) in `spec.md` frontmatter and sprint reference.
- **Canonical in projection:** `infrastructure/card_owner.py` resolves owner: frontmatter → latest `owner` event → `create` event → first git author in `specs/<card>/`.
- **Backfill:** during rebuild, cards without `owner` in files get derivation + frontmatter write (idempotent).
- **Reassignment:** `application/use_cases/card_owner.py` (`ReassignCardOwner`) — `type: owner` event in `events.jsonl` + frontmatter update.

F4a investigation: [refactor-f4a-report.md](./refactor-f4a-report.md).

### Global sprints

- SQL migration **`004_global_sprints.sql`** — `sprints` table in `~/.config/orch/orch.db`.
- `GlobalSprintStore` replaces read/write of `.orch/sprints.json`; one-time migration from legacy JSON to global and **file removal**.
- Cards store `sprint_id`, `sprint_name`, `sprint_start`, `sprint_end` in frontmatter; on index, referenced sprints upsert into global (`upsert_many`).
- **No dual read:** `ManageSprints` uses only the global store.

## Migrations

| Version | Database | File |
| --- | --- | --- |
| 004 | Global (`ORCH_HOME/orch.db`) | `004_global_sprints.sql` |
| — | Project (`projection_meta.version`) | rebuild when `PROJECTION_VERSION` changes |

Pragmas (global and project): `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.

## How to validate

```bash
# F4b tests and suite
python3 -m pytest tests/test_f4b_projection.py tests/test_migrations.py -q
python3 -m pytest tests/ -q

# Manual flow
ORCH_HOME=~/.config/orch orch sprint add
orch new 1 --type feature --title Test
orch index
sqlite3 .orch/orch.db "SELECT id, owner, sprint_id FROM cards"
sqlite3 ~/.config/orch/orch.db "SELECT id, name, start_date, end_date FROM sprints"
```

Clone/copy: `tests/test_f4b_projection.py::F4bCloneTest` — copied project + empty `ORCH_HOME`, rebuild and parity for board/owner/sprints.

## How to revert

1. **Git:** revert the PR; restores direct file reads in `StudioQueries.board()` and `JsonSprintStore`.
2. **Data:** migrated sprints remain in global `orch.db`; optionally recreate `.orch/sprints.json` from `SELECT` on `sprints` (manual script; not in this phase).
3. **Projection:** drop `cards`, `pending_decisions`, `agent_runs`, `cost_daily`, `projection_meta` in project `.orch/orch.db` — app works from files again if legacy code is restored.

## Open items (next phases)

| Phase | Topic |
| --- | --- |
| D5 | Incremental projection ingestion (avoid full rebuild on every `board()`) |
| D6 | Settings in global database |
| D7 | Consistent UTC timestamps in projection |
| — | Rename product/files (2.13.0, see `docs/rename-orch-studio-2.13-report.md`) |
| — | Public CLI/API endpoint for `ReassignCardOwner` (use case exists) |

## Main files

- `scripts/orchstudio/infrastructure/studio_projection.py`, `global_sprints.py`, `card_owner.py`
- `scripts/orchstudio/application/use_cases/projection.py`, `card_owner.py`
- `scripts/orchstudio/infrastructure/migrations/004_global_sprints.sql`
- `scripts/orchstudio/infrastructure/local_db.py` (sprint CRUD)
- `scripts/orchstudio/interface/container.py`, `cli.py`
- `tests/test_f4b_projection.py`, `tests/sprint_fixture.py`