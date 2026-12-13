# Router phase — TanStack Router, Query, and Zustand (report)

## Goal

Replace the custom HTTP router (`web/src/ui/router.tsx`) with **TanStack Router** (typed routes and the same URL paths) and repeated HTTP reads with **TanStack Query** and **Zod** validation (`schemas.ts` / OpenAPI). UI state (palette, settings, about, notifications) moved to **Zustand**. No visual change; `orch serve` behavior (port 4317, `index.html` fallback) preserved.

## What changed

### Navigation

| Before | After |
| --- | --- |
| `history.pushState` + `parse()` + `useRoute` in `router.tsx` | Tree in `web/src/ui/router/tanstack-tree.tsx`, `RouterProvider` in `main.tsx` |
| `Link` / `navigate` / `href` in the same file | `web/src/ui/router/hrefs.ts`, `navigation.tsx`, `types.ts` |
| `App.tsx` mounted screens | `StudioApp.tsx` (shell + implicit `Outlet` per route) |

The legacy `Route` model for the shell is kept via `parseRoute(pathname, search)` fed by TanStack Router state — screens still branch on `route.name`.

### Data

| Before | After |
| --- | --- |
| `Studio.store` with projects, board, cards, health, profile, summaries, knowledge, version | `Studio.store` only with **live**, **connected**, **busy**, **toasts**, **locked** |
| `studio.loadProjects()`, `loadBoard()`, … writing to the store | `queryClient.fetchQuery` / `invalidateQueries` in `application/studio.ts` |
| `useStudioState` for HTTP data | Hooks in `ui/context.tsx`: `useProjects`, `useBoard`, `useCardDetail`, `useProjectHealth`, etc. |

New files: `web/src/infrastructure/query/{keys,options,client}.ts`.

### UI (Zustand)

`web/src/ui/chrome-store.ts`: ⌘K palette, settings dialog, about, and notifications flag (reserved route `/notifications`).

### Removed

- `web/src/ui/router.tsx` (manual router)
- Duplicate HTTP reads in the application `Store`

### Tests

- `web/test/router.test.ts` — parse and `href`
- `web/test/projects-query.test.tsx` — Query + Zod
- `web/e2e/navigation.spec.ts` — Playwright (**skipped** by default; `ORCH_STUDIO_E2E=1` with app running)

## Route map

### Screens in production today (URLs unchanged)

| Screen | Route |
| --- | --- |
| Projects (home) | `/` |
| Project home / kanban | `/p/:pid` |
| New card (dialog) | `/p/:pid/new?sprint=` |
| Blocking doctor | any `/p/:pid` with `health.ok === false` (and explicit route below) |
| Card · journey | `/p/:pid/c/:card/:tela?step=` |
| Live agent | `/p/:pid/c/:card/live` |
| Review | `/p/:pid/c/:card/review?s=&layer=&file=` |
| Sprints | `/p/:pid/sprints[/:id]` |
| Files / git | `/p/:pid/files?path=` or `?panel=git&change=&commit=` |
| Sessions | `/p/:pid/sessions[/:id]` |
| Knowledge | `/p/:pid/knowledge?tab=` |
| Terminal | `/terminal?view=journal&term=` |

### Reserved (approved mockups; same UI until redesign)

| Screen | Route | Current behavior |
| --- | --- | --- |
| Splash | `/splash` | Same as `/` (projects) |
| Connection error | `/connection-error` | Dedicated empty state |
| Settings | `/settings?section=` | Projects + opens settings (Zustand) |
| Notifications | `/notifications` | Projects + opens notifications panel |
| Doctor (explicit) | `/p/:pid/doctor` | Forces doctor screen when `health` requires it |
| Not found | any unmapped path | Empty “Page not found” |

Overlays (palette, settings, about) still need **no mandatory route**; the routes above exist for deep links and later phases.

### Query keys (TanStack Query)

| Key | Endpoint |
| --- | --- |
| `['orch','session']` | `GET /api/session` |
| `['orch','projects']` | `GET /api/projects` |
| `['orch','profile', pid]` | `GET /api/profile` |
| `['orch','health', pid]` | `GET /api/projects/:pid/health` |
| `['orch','summary', pid]` | `GET /api/projects/:pid/summary` |
| `['orch','board', pid]` | `GET /api/projects/:pid/cards` |
| `['orch','card', pid, card]` | `GET /api/projects/:pid/cards/:card` |
| `['orch','knowledge', pid]` | `GET /api/projects/:pid/knowledge` |

## How to validate

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm run test && npm run build
python -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) pytest -q
# Optional E2E (with vite or orch serve):
# cd web && ORCH_STUDIO_E2E=1 npx playwright test
```

Manual: `orch serve` → open link with `#token=` → navigate projects, card, terminal; use browser back and reload on deep routes (`/p/.../c/.../review`).

## How to revert

1. **Git:** revert the PR; restores `router.tsx` and loading via `Studio.store`.
2. **Dependencies:** remove `@tanstack/react-router`, `@tanstack/react-query`, `zustand` (and Playwright/MSW if unused elsewhere) from `web/package.json`.

## Open items for screens (redesign)

| Topic | Notes |
| --- | --- |
| Animated splash | Route `/splash` reserved; today visually redirects to projects |
| New home / kanban | Replace `HomePage` + `board.tsx` keeping routes `/p/:pid` |
| URL overlays | Optional: sync palette/settings with search params |
| Generated OpenAPI schemas | Keep migrating fetches from manual `schemas.ts` to `schemas.generated.ts` when CI includes the directory |
| E2E in CI | `orch serve` fixture or static build + Playwright with `ORCH_STUDIO_E2E=1` |
| Code-splitting | Single `app.js` bundle grew (~TanStack); evaluate lazy routes in the screen phase |

## Main files

- `web/src/main.tsx`, `web/src/ui/StudioApp.tsx`, `web/src/ui/router/*`
- `web/src/infrastructure/query/*`, `web/src/ui/chrome-store.ts`
- `web/src/application/studio.ts`, `web/src/ui/context.tsx`
- `web/test/router.test.ts`, `web/test/projects-query.test.tsx`