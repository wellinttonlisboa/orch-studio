# Report — Renaming “kit” → Orch Studio / files (2.13.0)

## Goal

Align code, CLI, doctor, web studio, installers, and active documentation with the **Orch Studio** identity. What each repository receives on install is no longer called “kit” and becomes **Orch Studio files** (English: *Orch Studio files*). There are no permanent aliases in code (`--update-kit`, check `kit`, route `/kit`, module `kit.py`, etc.).

## Step 0 (previous commit)

`main` failed CI on `ruff format --check` because of pending formatting from PR #8. Applied the equivalent cherry-pick of commit `c0b998f` from the F4b projection branch (`style: apply ruff format (CI)`).

## Main changes

| Before | After |
| --- | --- |
| `infrastructure/kit.py`, `PackagedKit`, `is_kit_source` | `project_files.py`, `PackagedProjectFiles`, `is_studio_source` |
| `orch init --update-kit` | `orch init --update-files` |
| Doctor: check `kit`, `orch doctor --fix kit` | check `files`, label “Orch Studio files”, `--fix files` |
| `POST /api/projects/{id}/kit`, `kit_outdated` | `POST .../files`, `files_outdated` |
| Studio update step `kit` | `files` |
| SQLite history `health_checks.key = 'kit'` | migration `005` rewrites to `files` |

## Data migration

File `scripts/orchstudio/infrastructure/migrations/005_health_kit_to_files.sql`: updates keys and names in doctor history and replaces `orch init --update-kit` in stored fix text. Runs once on database startup; no permanent dual read.

## `orch-init` skill

Copy and `argument-hint` use `--update-files`. Release **1.3.3** recorded in `.orch/skills.lock.json`.

## What did not change

- **spec-kit** (external project) and the `spec.md` / `plan.md` / `tasks.md` artifact flow.
- Older `CHANGELOG.md` entries and history in `skills.lock.json`.
- Legacy **sdd-kit** package names in installers (uninstall during 2.0.0 migration).
- `ORCH_KIT_INDEX` / `ORCH_KIT_PIP` environment variables (PyPI registry).

## How to validate

```bash
python -m pip install -q -e ".[dev]"
python -m ruff check scripts tests
python -m ruff format --check scripts tests
pytest
python scripts/export_openapi.py --check
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm run test && npm run build
```

Search for “kit” (except history): allowed mentions are **spec-kit**, **sdd-kit**, older `CHANGELOG.md` entries, the new **2.13.0** section, migration `005` (SQL literals), and history in `.orch/skills.lock.json`.

## Suggested manual verification

1. `orch doctor` in a project: row “Orch Studio files”.
2. `orch doctor --fix files` and `orch init --update-files` in a test repository.
3. Studio: update dialog with **files** step and button to refresh project files.
4. After upgrading from an older version: confirm older doctor records show as `files` in SQLite.