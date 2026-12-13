# Phase D5-D7 — Data layer (report)

## Goal

Incremental studio projection ingestion, local settings in the global SQLite database, and canonical UTC timestamps (suffix `Z`), with no dual read of legacy JSON and no UI change.

## What changed

### D5 — Incremental ingestion (`studio_projection`)

- Table `projection_sources` (relative path, `mtime_ns`, `size`, SHA-256 digest, `card_id`).
- `SyncStudioProjection` / `board()` call `StudioProjectionStore.sync()` instead of rebuilding everything on every read.
- Full rebuild (`orch index`, `RebuildStudioProjection`, outdated `PROJECTION_VERSION`, or empty database) remains equivalent and idempotent.
- Cards removed from `specs/` are dropped from projection tables; changes to `.orch/team.json` reprocess all cards.
- `PROJECTION_VERSION` bumped to **`3`**.

### D6 — Settings in the global database

- Migration **`006_machine_settings.sql`**: `machine_settings` table in `~/.config/orch/orch.db`.
- One-time import (hook on migration 006) and removal of:
  - `models.json`, `models-available.json`, `identity.json`, `terminal-studio.json`, `projects.json`
- Read/write only via `MachineSettingsStore` / `LocalDatabase` (`FileIdentityStore`, `JsonModelSettings`, Claude mod terminal).
- `ProjectRegistry` reads and writes SQLite only (no mirror in `projects.json`).

### D7 — UTC

- `SystemClock.now()` and new records use ISO 8601 UTC with suffix `Z` (`domain/timeutil.py`).
- Migration **`007_utc_timestamps.sql`** + hook: `open_projects.opened_at` / `removed_at` as UTC text; normalize `ts` in `health_runs`, `terminal_commands`, `profiles`, `sprints`, `schema_migrations`.
- Projection rebuild normalizes `updatedAt` in summaries and migrates JSONL lines in `specs/*/.state/*.jsonl` when needed (`utc_files.py`).

## Migrations

| Version | Database | File / effect |
| --- | --- | --- |
| 006 | Global (`ORCH_HOME/orch.db`) | `006_machine_settings.sql` + legacy JSON import |
| 007 | Global | `007_utc_timestamps.sql` + UTC conversion on `open_projects` and `ts` columns |
| — | Project (`projection_meta.version`) | **`3`** — rebuild when it changes; new `projection_sources` |

## How to validate

```bash
python3 -m pytest tests/test_d5_d7.py tests/test_f4b_projection.py tests/test_migrations.py -q
python3 -m pytest tests/ -q
cd web && npm run test && npm run openapi:check
python3 scripts/export_openapi.py --check
```

Compare incremental vs full: `tests/test_d5_d7.py::D5IncrementalProjectionTest::test_incremental_matches_full_rebuild`.

## How to revert

1. **Git:** revert the PR; restores JSON under `~/.config/orch` and full rebuild on every `board()` if needed.
2. **Data:** manual export with `SELECT key, value_json FROM machine_settings`; projection tables (`cards`, `projection_sources`, etc.) can be dropped and rebuilt with `orch index`.
3. **Migrations 006/007:** no automatic downgrade; back up `orch.db` before upgrading.

## Open items (next phase)

| Topic | Notes |
| --- | --- |
| Front-end router | Split React routes from the legacy bundle (`web/`) |
| `ReassignCardOwner` endpoint | Use case already exists (F4b) |
| Docs/README | Some paragraphs still mention old `.json` paths historically |

## Main files

- `scripts/orchstudio/infrastructure/studio_projection.py`, `projection_sources.py`, `utc_files.py`, `machine_settings.py`
- `scripts/orchstudio/infrastructure/migrations/006_machine_settings.sql`, `007_utc_timestamps.sql`
- `scripts/orchstudio/application/use_cases/projection.py`
- `scripts/orchstudio/domain/timeutil.py`
- `tests/test_d5_d7.py`