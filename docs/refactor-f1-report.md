# Phase F1 — Vite 8 + Vitest (report)

## Goal

Migrate the web front-end build from esbuild (`build.mjs`) to **Vite 8** and tests from **node:test/tsx** to **Vitest**, with no visual or behavioral change in the UI.

## Tests (count)

| When | Runner | Tests |
| --- | --- | --- |
| Before (main, F0) | `tsx --test test/*.test.ts` (node:test) | **55** |
| After (F1) | `vitest run` | **55** |

Test files: 12 (`web/test/*.test.ts`).

## What changed

### Build and dev

- Removed `web/build.mjs`, `esbuild`, and `tsx` (dependencies and scripts).
- Added `vite@^8.4.2`, `vitest@^5.1.2`, `@vitejs/plugin-react`.
- New `web/vite.config.ts`:
  - `npm run build` → output in `scripts/orchstudio/interface/web` with `assets/app.js`, `assets/app.css`, `index.html`, icons at repo root, and `__init__.py` (contract for `orch serve`).
  - `npm run dev` → Vite on port **5173** with **`/api`** proxy to `http://127.0.0.1:4317` (`changeOrigin`, `ws: true` for SSE/EventSource and optional WebSocket).
- `web/index.html` points to `/src/main.tsx` (Vite injects CSS/JS on build).

### Tests

- Replaced `node:test` imports with `vitest` in all 12 files; kept assertions with `node:assert/strict`.
- Script `test`: `vitest run`.

### Documentation

- `web/README.md` and `README.md` (Orch Studio section): updated dev/build/test commands.

### CI

- `.github/workflows/ci.yml` unchanged: still runs `npm run lint`, `typecheck`, `test`, `build` in `web/`.

### Local verification

- `npm run build`, `npm test`, `npm run typecheck`, `npm run lint` in `web/`.
- `python3 -m pytest tests/test_server.py` — API and studio HTTP server.

## How to run

```bash
cd web
npm ci

# Terminal 1: backend
orch serve   # port 4317

# Terminal 2: frontend with /api proxy
npm run dev  # http://localhost:5173

npm run build   # artifacts in ../scripts/orchstudio/interface/web
npm test
npm run typecheck
npm run lint
```

To serve only the Python build (no Vite): `npm run build` and `orch serve` — same origin as before.

## Rollback

Reverting this PR restores `build.mjs`, esbuild/tsx, and `node:test` imports; git history preserves the rollback path.