# Design fundamentals — report (Orch Studio)

## Goal

Introduce the **approved visual source** (versioned proposal), Tailwind v4 **tokens**, **icons**, and the **14 shared components** from the catalog, and wire the **shell** (64px TopBar + rail) to the router — **without migrating content screens** yet.

## What changed

### Versioned reference

- `docs/design/screen-proposal.tsx` — faithful copy of the approved proposal (`grok/canvas`, inline styles). **Not part of the Vite build.**

### Tokens (`web/src/ui/styles.css` + `:root` in `legacy.css`)

| Tailwind token | Hex (dark) | Use |
| --- | --- | --- |
| `bg` | `#070a16` | Background |
| `rail` | `#0b1020` | Rail |
| `panel` / surface | `#151c36` | Surface |
| `panel-2` | `#1a2240` | Panel 2 |
| `raised` | `#1c2444` | Elevated surface |
| selected | AA-safe violet gradient `#6c57ff` to `#4e61ff`, white text (desktop and mobile) | Selected/active tabs, segments, choices and rows (`ds/selected.ts`) |
| `line` | `#2e3860` | Border |
| `line-2` | `#3a4570` | Line 2 |
| `statusbar` | `#0a0e1d` | Status bar |
| `text` / `text-2` | `#f7f8fc` / `#e3e7f3` | Text |
| `muted` / `faint` | `#c5cbe0` / `#b4bcd6` | Labels / metadata |
| `you` / `you-ink` | `#f5a524` / `#f5c46a` | Needs you |
| `ok-ink` | `#86efac` | Complete |
| `bad-ink` | `#fca5a5` | Error |
| `agent-ink` | `#93c5fd` | Status (never on actions) |
| `violet` / `violet-2` | `#8b7bff` / `#5b6cff` | Primary action |

**Light theme:** `html[data-theme="light"]` in `styles.css` and `prefs.ts` (`AppTheme`). `input` / `select` / `textarea` and `.color-scheme-dark` keep **dark color-scheme** on the light theme, as in the proposal.

### Icons (`web/src/shared/ui/icons/`)

- **1.5** stroke, rounded caps/joins, paths from the proposal (`Ico` + `EX` catalog).
- `OrchMark` — 36px on rail and bar.
- `term` — legacy path preserved: `M4 6l6 6-6 6M13 18h7`.
- `web/src/ui/icons.tsx` **remains** while old screens import `Icon`; **shell** and **DS** use `DsIcon`.

### Shared components (`web/src/shared/ui/ds/`)

Implementation with **cva**, Radix (ToggleGroup in SegGroup, existing primitives where applicable), Vitest in `web/test/ds/`.

| Proposal (catalog) | Code | Notes |
| --- | --- | --- |
| `Button` | `ds/button.tsx` | `primary`, `you`→`attention`, `neutral`, `ghost`, `destructive`; 36 and 32px |
| `IconButton` | `ds/icon-button.tsx` | 36/32; open = selected violet gradient, white icon |
| `TopActions` | `ds/top-actions.tsx` | Doctor, bell, **Settings**, account menu (dark/light/system theme) |
| `SegGroup` | `ds/seg-group.tsx` | 36px, radius 10, gap 8, active = selected violet gradient with white text |
| `FilterField` | `ds/filter-field.tsx` | Placeholder “Search or filter…”, Filters and tokens |
| `PeopleCombo` | `ds/people-combo.tsx` | Multi-select, “Me” first, keyboard, summarized tokens |
| `StatusChip` | `ds/status-chip.tsx` | 3px rail; amber for “Needs you” |
| `TypeChip` | `ds/type-chip.tsx` | Only `feature`, `bug`, `hotfix` |
| `Card` / KPI | `ds/kpi-card.tsx` | Neutral + 3px rail |
| `ListRow` / table | `ds/data-table.tsx` | Header + rows |
| `PageHead` / `Panel` | `ds/page-head.tsx`, `panel.tsx` | Page and side panel headers |
| `Toast` | `ds/toast.tsx` | Short notice |
| `EmptyState` / `Skeleton` | `ds/empty-state.tsx`, `skeleton.tsx` | |
| `Kbd` / `Count` / `ProgressBar` | `ds/kbd.tsx`, `count.tsx`, `progress-bar.tsx` | Catalog helpers |

**Color rules** (tones in `ds/tones.ts`): amber only for user action; red error; blue status; green complete; neutral totals.

### Shell (`web/src/ui/components/shell.tsx`)

- **TopBar** 64px (`shell-topbar`), logo + 36px `OrchMark`, project menu, tabs, center search, **TopActions** on the right (Settings **between** bell and avatar).
- **Rail:** 36px `OrchMark`; project icons with `DsIcon`; **Settings removed from rail**; Terminal with **blue** badge (`rail-badge.term-count`); Update/About in footer.
- **WL avatar:** white ring, `#c4b5fd` semibold initials (`TopActions`).
- Router and existing screens unchanged in content; wrapper only.

### Ladle catalog

- `web/.ladle/component-catalog.stories.tsx` — proposal catalog rows.
- `web/.ladle/shell-preview.stories.tsx` — static shell for screenshots.

## How to validate

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build && npm run ladle:build
cd .. && python -m pip install -e ".[dev]" && python scripts/export_openapi.py --check && python -m ruff check scripts tests && pytest tests/ -q
# Local app (other terminal)
orch serve   # port 4317
```

## How to revert

1. **Git:** close the PR and `git revert` the merge (or reset the fundamentals branch).
2. **Theme:** remove `data-theme` from `prefs.ts` and `html[data-theme="light"]` blocks in `styles.css` / `legacy.css`.
3. **Shell:** restore `shell.tsx` and `App.tsx` from `main` if the new shell breaks a flow.
4. **Reference:** delete `docs/design/screen-proposal.tsx` only if the proposal is no longer needed (does not affect runtime).

## Open items (first screen: splash)

| Item | Detail |
| --- | --- |
| Splash | Replace `main.tsx` / key warning with proposal `SplashDemo` (`STEPS`, error/token/reduced-motion states). |
| Screens | Move `Icon` → `DsIcon` and legacy buttons → `ds/Button` screen by screen (starting with Projects/home). |
| `icons.tsx` | Remove when no screen imports `Icon`. |
| Doctor popover | Align copy and checks with `HealthDialog` / real API (TopActions uses the same health domain today). |
| Notifications | Full proposal screen (popover already in TopActions). |
| About | Version/update: rail popover vs removing “About” from Settings. |

## Decisions in this PR

1. **Light palette** inferred where the proposal only describes semantics; light surfaces without changing text fields (dark).
2. **`you` in DS** maps to primitive variant `attention` (same amber).
3. **Full rail** kept (Sprints, Files, etc.) — proposal simplifies only in mockups; current functionality preserved.
4. **Doctor + notifications** reuse existing domain components; `TopActions` accepts `notifications` as `ReactNode` to avoid duplicating `notifications.tsx`.
5. **Proposal** stays outside build `tsconfig` (file under `docs/design/`).

## Screenshots (PR)

![Shared shell](../docs/design/screenshots/fundamentos-shell.png)

![Component catalog](../docs/design/screenshots/fundamentals-catalog.png)