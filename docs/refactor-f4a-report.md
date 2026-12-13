# Phase F4a — Incremental FastAPI and new endpoints (report)

## Goal

Start migrating the `orch serve` back end (port 4317, `orchstudio` package 2.12.0) to **FastAPI + Pydantic v2** without changing React app behavior or breaking existing `/api` routes. Includes a versioned OpenAPI contract, Zod 4 schema generation in `web/`, endpoints required by home and project-not-found mockups, pytest coverage, and investigation of **card owner** (F4b not implemented).

## Migration strategy (reversible)

| Layer | Role |
| --- | --- |
| **FastAPI** (`fastapi_app.py`) | HTTP termination: host `127.0.0.1`, `Host` header, `X-Orch-Token`, SSE `/api/projects/{pid}/stream`, static `interface/web`, docs at `/api/docs` and `/api/openapi.json`. |
| **`Studio.get` / `Studio.post`** (`server.py`) | Still the **business logic source** and logical router for all existing `/api` routes. |
| **`api_dispatch.py`** | Shared dispatch and error mapping between FastAPI and (optionally) the legacy handler. |

**Pattern:** FastAPI in front, **route-by-route delegation** — each request hits the same `Studio.get`/`post` as before; only the HTTP server changed (uvicorn instead of `ThreadingHTTPServer`).

### Authentication and token

- Same as F3: per-session token, only in `#token=…` link and `X-Orch-Token` header.
- On studio startup, token is written to `$ORCH_HOME/studio-token` with mode **600** (`write_secret_file`). Claude Code mod `terminal-studio.json` uses the same helper.

### Rolling back this phase

1. **HTTP server only:** `export ORCH_LEGACY_HTTP=1` and restart `orch serve` — old `ThreadingHTTPServer` returns (same `Studio`, same routes).
2. **Code:** revert the PR; FastAPI dependencies leave `pyproject.toml`.

## HTTP routes

### Already served by FastAPI (delegating to `Studio`)

All routes the legacy `Studio.get` / `Studio.post` handled, including among others:

- `GET/POST /api/projects`, `GET/POST /api/projects/{pid}/…` (cards, git, health, sprints, sessions, knowledge, …)
- `GET /api/session`, `/api/folders`, `/api/profile`, `/api/models`, `/api/terminals`, `/api/update`, …
- `GET /api/projects/{pid}/stream` (SSE, dedicated FastAPI implementation with the same `LiveFeed`)

### New in this phase (also in `Studio.get`/`post`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/attention` | Global queue of items needing the user across open projects. |
| `GET` | `/api/projects/{pid}/locate` | Folder candidates after move (name + `git remote origin`). |
| `POST` | `/api/projects/{pid}/relocate` | Body `{ "path": "/new/path" }` — updates `open_projects` keeping **id** and **owner**. |

### New fields on `GET /api/projects/{pid}/summary`

Without breaking the current front end (extra JSON fields):

| Field | Meaning |
| --- | --- |
| `findingsOpen` | Sum of `facts.findingsOpen` on board cards. |
| `lastActivityAt` | Max `updatedAt` among cards. |
| `live` | `{ "card", "text" }` for card in `situation: agent`, or `null`. |
| `doctorPending` | Count of mandatory pending `orch doctor` items. |

### Not migrated in code yet (later phases)

- Duplicate legacy handlers in `make_handler` remain for `ORCH_LEGACY_HTTP=1`; F4b+ goal is typed use cases and shrinking the monolithic `server.py` router.
- OpenAPI documents new endpoints + `session` explicitly; the rest appear as catch-all delegated routes (no per-operation schema yet).

## Response examples

### `GET /api/attention`

```json
{
  "projects": [{ "pid": "wallet-a1b2c3", "projectName": "wallet", "count": 2 }],
  "total": 2,
  "items": [
    {
      "pid": "wallet-a1b2c3",
      "projectName": "wallet",
      "card": "42",
      "title": "Statement by period",
      "type": "feature",
      "phase": "specify",
      "kind": "decision",
      "ask": "Approve feature",
      "since": "2026-12-13T10:00:00-03:00",
      "ageSeconds": 3600,
      "href": "/p/wallet-a1b2c3/c/42"
    }
  ]
}
```

`kind` can be: `decision`, `failure`, `wait`, `workflow`, `project` (missing folder / not prepared), `doctor`.

### `GET /api/projects/{pid}/locate`

```json
{
  "candidates": [
    {
      "path": "/home/dev/code/wallet",
      "name": "wallet",
      "origin": "github.com:org/wallet",
      "score": 5,
      "reason": "same remote origin"
    }
  ]
}
```

### `POST /api/projects/{pid}/relocate`

```json
{ "path": "/home/dev/new-path/wallet" }
```

Response: same project object as `GET /api/projects` (`path` updated, `owner` unchanged).

## OpenAPI and Zod 4

| Artifact | Path |
| --- | --- |
| OpenAPI contract | `openapi/orch-studio.openapi.json` |
| Python generation | `python scripts/export_openapi.py` |
| CI check (Python) | `python scripts/export_openapi.py --check` |
| Generated Zod schemas | `web/src/infrastructure/openapi/schemas.generated.ts` |
| Web generation | `cd web && npm run openapi:zod` |
| CI check (web) | `npm run openapi:check` |

The app **does not** import generated schemas in fetches yet (manual `schemas.ts` remains the anti-corruption layer). `tsconfig` **excludes** `src/infrastructure/openapi` until F4b+ wires new types.

**Zod 4:** dependency `zod@^4` in `web/`; `schemas.ts` adjusted (`z.record(key, value)` and `satisfies z.ZodType<…>`).

## Tests

- `tests/test_fastapi_api.py` — attention, summary, locate, relocate, token 600, parity of `/api/session` with legacy handler.
- `tests/test_server.py` — existing suite unchanged (direct legacy handler).
- Always temporary `ORCH_HOME` in tests.

```bash
ORCH_HOME=$(mktemp -d) python3 -m pytest tests/test_fastapi_api.py -q
```

## Investigation: card owner (F4b, not implemented)

### What the front end calls `owner` / `ownerName` / `initials`

On the board and Sprints, owner does **not** come from a single “card owner” file. Current flow:

1. **`specs/<card>/.state/events.jsonl`** — on `type: "create"`, field **`user`** (git email, lowercase) from `Identity.stamp()` when writing the event; **`actor`** is git `user.name` at creation.
2. **`.orch/team.json`** (in the repo, versioned when committed) — map `users[email].name` for `ownerName`; clients/terminals register here too.
3. **API assembly** — `sprint_report._card` and `claude_mod/pane.board` read the `create` event: `owner = created["user"]`, `ownerName` = `team[owner].name` or `created["actor"]`.

Canonical source today: the **first `create` event in `events.jsonl`**, enriched with **`team.json`**.

### Does this travel through git?

| Data | Path | Git |
| --- | --- | --- |
| `create` event with `user` | `specs/<card>/.state/events.jsonl` | Yes, if the team commits `.state` (not ignored by default orch template; under `specs/`). |
| Display name | `.orch/team.json` | Yes when committed (README documents the file). |
| Studio **project** owner | SQLite `open_projects.owner` / `projects.json` | **No** — local to the machine (`ORCH_HOME`), distinct from **card** owner. |

### Implication for F4b

- Project-database projection should use **`user` from `create`** (git email) as canonical creator, aligned with Sprints.
- Clone test on a fresh machine depends on **`events.jsonl` (+ optional `team.json`)** on the remote.
- There is no `owner` field in card markdown artifacts today; only telemetry/events.

## Main files touched

- `scripts/orchstudio/interface/fastapi_app.py`, `api_dispatch.py`, `attention.py`, `schemas_api.py`
- `scripts/orchstudio/interface/server.py` — new routes, `serve()` with uvicorn, `ORCH_LEGACY_HTTP`
- `scripts/orchstudio/infrastructure/workspace.py` — `relocate`, `write_secret_file`
- `scripts/orchstudio/infrastructure/project_locate.py`
- `scripts/export_openapi.py`, `openapi/orch-studio.openapi.json`
- `web/package.json`, `web/src/infrastructure/schemas.ts` (Zod 4), `web/scripts/generate-openapi-zod.mjs`
- `.github/workflows/ci.yml` — OpenAPI checks
- `tests/test_fastapi_api.py`

## CI

Ruff, pytest, Biome, Vitest, Vite build, and OpenAPI checks (Python + generated Zod) should stay green on GitHub Actions. `.gitlab-ci.yml` unchanged.