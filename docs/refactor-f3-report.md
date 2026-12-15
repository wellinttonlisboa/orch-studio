# Phase F3 — Tailwind v4, primitives, and Ladle (report)

## Goal

Introduce **Tailwind CSS v4** (official Vite plugin), **tokens** in `@theme`, **base components** in `web/src/shared/ui/primitives` (Radix + cva + `cn()`), a **Ladle catalog**, and **tests** with Testing Library — **without changing** the look of current screens and **without using primitives in production screens** (that comes in redesign phases).

## `legacy` layer

CSS that screens use today moved to `web/src/ui/legacy.css` (faithful copy of the old monolithic `styles.css`). New `web/src/ui/styles.css` imports Tailwind and then:

```css
@import "./legacy.css" layer(legacy);
```

The **`legacy` layer is temporary**: as each screen migrates to Tailwind/primitives, the matching block leaves `legacy.css` until the file disappears. No production screen imports primitives in this phase.

### Preflight

Full `@import "tailwindcss"` includes **Preflight** (global reset). In tests this shifted pixels even with `layer(legacy)`. The entry therefore uses **`tailwindcss/theme.css`** and **`tailwindcss/utilities.css`** without `preflight.css` — functionally equivalent to the requested Tailwind core with **zero visual regression**. When screens leave legacy, preflight can return in a controlled way.

## New dependencies

| Package | Use |
| --- | --- |
| `tailwindcss`, `@tailwindcss/vite` | Tailwind v4 + Vite |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Variants and `cn()` |
| `@radix-ui/react-*` | Accessibility (dialog, menu, select, tabs, tooltip, avatar, toggle-group, slot) |
| `@ladle/react` | Component catalog |
| `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom` | Primitive tests |

## Tokens (`@theme` in `styles.css`)

| Token | Value |
| --- | --- |
| `--color-bg` | `#070a16` |
| `--color-rail` | `#0b1020` |
| `--color-panel` | `#151c36` |
| `--color-panel-2` | `#1a2240` |
| `--color-raised` | `#1c2444` |
| `--color-line` | `#2e3860` |
| `--color-line-2` | `#3a4570` |
| `--color-text` | `#f7f8fc` |
| `--color-text-2` | `#e3e7f3` |
| `--color-muted` | `#c5cbe0` |
| `--color-faint` | `#b4bcd6` |
| `--color-statusbar` | `#0a0e1d` |
| `--color-you` / `--color-you-ink` | `#f5a524` / `#f5c46a` |
| `--color-agent` / `--color-agent-ink` | `#60a5fa` / `#93c5fd` |
| `--color-ok` / `--color-ok-ink` | `#4ade80` / `#86efac` |
| `--color-bad` / `--color-bad-ink` | `#f87171` / `#fca5a5` |
| `--color-violet` / `--color-violet-2` | `#8b7bff` / `#5b6cff` |
| `--color-icon-ink` | `#4338ca` |
| `--radius-card` | `12px` |
| `--font-sans` | Inter, ui-sans-serif, system-ui, sans-serif |
| `--font-mono` | JetBrains Mono, ui-monospace, monospace |

## Primitives (`web/src/shared/ui/primitives`)

| Component | Variants / notes |
| --- | --- |
| **Button** | `attention` (amber), `primary` (violet), `neutral`, `ghost`, `danger` (outline + red icon); sizes `sm`, `md`. No blue on actions. |
| **IconButton** | `tone`: `closed` / `open` (white background + `#4338ca` icon); sizes `sm`, `md`; required `label`. |
| **Input** | Dark, `color-scheme: dark`. |
| **Select** | Radix Select, dark panel. |
| **Chip** | `neutral`, `you`, `ok`, `bad`, `status` (blue status only). |
| **Badge** | `you`, `ok`, `bad`, `neutral`; `sm`, `md`. |
| **Avatar** / **AvatarStack** | White border, `#c4b5fd` semibold initials. |
| **Tooltip** | Radix Tooltip. |
| **Dialog** | Radix Dialog. |
| **Menu** | Radix Dropdown Menu. |
| **Tabs** | Radix Tabs. |
| **Segmented** | Replaced by SegGroup (Radix Toggle Group), the one segmented/toggle control. |

Utility: `web/src/shared/lib/cn.ts` (`clsx` + `tailwind-merge`).

## Ladle catalog

Stories: `web/src/shared/ui/primitives/primitives.stories.tsx` (one export per relevant variant).

```bash
cd web
npm run ladle        # dev (Ladle default port)
npm run ladle:build    # static build in web/build/
```

Configuration: `web/.ladle/config.mjs`, `web/vite.ladle.config.ts`, global provider in `web/.ladle/components.tsx` (imports `styles.css`).

## Tests

| When | Vitest total |
| --- | --- |
| After F1 (main) | **55** |
| F3 | **65** (+10 primitives) |

New file: `web/test/primitives.test.tsx` (`@vitest-environment jsdom`). Other tests remain in `node` environment.

## Proof the UI did not change

Pixel comparison (1440×900) between **main** and **F3** builds, serving static assets via `orch serve` and demo project (`tests/demo_project.py`):

| Screen | Route | Different pixels |
| --- | --- | --- |
| Splash (no token) | `/` | **0** |
| Projects | `/#token=…` | **0** |
| Project board | `/p/orch-demo-…` | **0** |
| Terminal | `/terminal?view=journal` | **0** |

Screenshots in `docs/refactor-f3/screenshots/` (`*-before-main.png` × `*-after-f3.png`).

Historical screenshots only (see `docs/refactor-f3/screenshots/`). Automated capture scripts were removed after design screenshots were suspended.

## CI

`.github/workflows/ci.yml`: `web` job runs lint, typecheck, test, and production build.

## How to run local checks

```bash
cd web
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run ladle:build

# Repository root
python3 -m pip install -e ".[dev]"
pytest
```

Production build still lands in `scripts/orchstudio/interface/web`.

## Rollback

Reverting the PR removes Tailwind, primitives, Ladle, and restores monolithic `styles.css`; `legacy.css` goes away with it. Isolated commits ease partial rollback.