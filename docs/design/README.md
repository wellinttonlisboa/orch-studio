# Orch Studio design reference

This directory holds approved Orch Studio screen redesign proposals as faithful reference during implementation: published proposal page source, screenshots of key screens, and agreed design rules.

> **Mockups are reference material, not production code.** The `.tsx` files are pages built for the Pages environment (they import from `grok/canvas`) and are not part of the app build. Use them for layout, states, copy, colors, and behavior. Implementation should follow the new stack (Vite, Tailwind v4, tokens) with project components.

## Approved pages

| Page | Contents | Link |
| --- | --- | --- |
| Home proposal | Projects (home), all states, update panel, side rail on cards | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/79bcfb88-0c83-46f0-b7bc-39398e2f7893) |
| Inventory, splash, and project screen | Screen/route inventory, splash, project screen and kanban | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/b88385f2-bacd-474d-aeae-6efb1b45af62) |
| Batch 1 | Card journey, review, live agent | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/6cf85f31-38c3-4985-8438-fdb93f83a3ed) |
| Batch 2 | Doctor, new card, sprints | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/4ca9b7e5-17d0-4fb6-b918-d4f6fac86b30) |
| Batch 3 | ⌘K palette, settings, popovers (notifications, New menu, card details, update) | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/b9575975-1a53-4ef8-accf-5c57557da1d5) |
| Batch 4 | Files and git, sessions, knowledge | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/587684b1-18d4-49f9-b753-c25aeb30abff) |
| Batch 5 | Terminal and project not found | [open](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/dbb7126f-2d5c-4662-84ef-e26d81dcb7fb) |

## Files

Files in `mockups/` are the code exactly as published on each page. Each file is self-contained (no external partials), so there is no `parts/` folder.

| File | Source page |
| --- | --- |
| `mockups/home.tsx` | Home proposal |
| `mockups/splash-projeto-kanban.tsx` | Inventory, splash, and project screen |
| `mockups/lote1.tsx` | Batch 1 |
| `mockups/lote2.tsx` | Batch 2 |
| `mockups/lote3.tsx` | Batch 3 |
| `mockups/lote4.tsx` | Batch 4 |
| `mockups/lote5.tsx` | Batch 5 |

Screenshots in `screenshots/` were generated from published code with animations off (final state), at 1440px width.

## Screen inventory

| Screen | Route | Current file | Mockup |
| --- | --- | --- | --- |
| Splash and session key | before the app | `web/src/ui/main.tsx` | `mockups/splash-projeto-kanban.tsx` |
| Projects (home) | `/` | `pages/Projects.tsx` | `mockups/home.tsx` |
| Project home and card board | `/p/:pid` | `pages/Home.tsx`, `board.tsx`, `kpi.tsx` | `mockups/splash-projeto-kanban.tsx` |
| New card (dialog) | `/p/:pid/new?sprint=` | `Home.tsx` · `NewCardDialog` | `mockups/lote2.tsx` |
| Blocking doctor | any `/p/:pid` with `health.ok` false | `components/health.tsx` | `mockups/lote2.tsx` |
| Prepare project (merged into Preparing) | within project home | `components/project-setup.tsx` | `mockups/splash-projeto-kanban.tsx` |
| Card · journey | `/p/:pid/c/:card/:tela?step=` | `CardPage.tsx`, `screens.tsx`, `Refine.tsx`, `journey.tsx` | `mockups/lote1.tsx` |
| Live agent | `/p/:pid/c/:card/live` | `pages/Live.tsx` | `mockups/lote1.tsx` |
| Review | `/p/:pid/c/:card/review?s=&layer=&file=` | `pages/Review.tsx` | `mockups/lote1.tsx` |
| Sprints | `/p/:pid/sprints[/:id]` | `Sprints.tsx`, `components/sprints.tsx` | `mockups/lote2.tsx` |
| Files and git | `/p/:pid/files?path=` or `?panel=git` | `Files.tsx`, `git.tsx`, `diff.tsx`, `commit.tsx` | `mockups/lote4.tsx` |
| Sessions | `/p/:pid/sessions[/:id]` | `Sessions.tsx`, `chat.tsx` | `mockups/lote4.tsx` |
| Knowledge | `/p/:pid/knowledge?tab=` | `pages/Knowledge.tsx` | `mockups/lote4.tsx` |
| Terminal | `/terminal?view=journal&term=` | `pages/Terminal.tsx` | `mockups/lote5.tsx` |
| ⌘K palette | overlay | `components/shell.tsx` | `mockups/lote3.tsx` |
| Settings (includes About) | overlay | `shell.tsx` · `SettingsDialog`, `profile.tsx`, `models.tsx` | `mockups/lote3.tsx` |
| Update | overlay | `components/update.tsx` | `mockups/home.tsx` and `mockups/lote3.tsx` |
| Notifications, New menu, card details | overlays | `notifications.tsx`, `new-menu.tsx`, `board.tsx` · `CardDetails` | `mockups/lote3.tsx` |
| Project not found | invalid `/p/:pid` | `App.tsx` | `mockups/lote5.tsx` |

## Screen implementation order

Screens land after the technical foundation (stack, tokens, shared components). Each screen fully replaces the old one with no legacy left behind.

1. Projects (home)
2. Splash
3. Project home and kanban
4. Card · journey
5. Review
6. Live agent
7. Blocking doctor (Prepare project merged into Preparing)
8. Sprints
9. Modals: New card, ⌘K palette, Settings, Update
10. Files and git, and Sessions
11. Knowledge
12. Terminal
13. Project not found

## Design rules

### Tokens

| Token | Value | Use |
| --- | --- | --- |
| Card surface | `#151c36` | Cards, KPIs, queue, side panel, fields |
| Border | `#2e3860` | Subtle card and field outline |
| Primary text | `#f7f8fc` | Titles and numbers |
| Secondary text | `#e3e7f3` | Supporting copy |
| Labels | `#c5cbe0` | Metric labels, subtitles, inactive chips |
| Metadata | `#b4bcd6` | Dates, paths, helper text |
| Status bar | `#0a0e1d` | Status bar background |

### Cards

- Project and item cards are **neutral**; only state gets color—in pills, dots, and the side rail.
- **3px side rail** on every item card (home and kanban), using state classification color.
- All kanban cards share dimensions (256 × 160px).
- Card type (feature, bug, hotfix) appears in a small neutral chip with icon; it never changes rail color.
- A rail color legend sits near filters.

### Colors by meaning (fixed, not value-dependent)

| Meaning | Color | Note |
| --- | --- | --- |
| Needs you | Amber `#f5a524` (text `#f5c46a`) | The “Needs you” count is always amber, even at zero |
| Error | Red `#f87171` (text `#fca5a5`) | |
| Informational status | Blue `#60a5fa` (text `#93c5fd`) | Status only (agent running, live); **never on actions** |
| Complete or healthy | Green `#4ade80` (text `#86efac`) | |
| Totals and neutrals | Neutral `#8a93b8` | In-progress cards, cost, stopped or idle |

Side rail: amber needs you, red error, blue running agent, green on track or shipped, neutral stopped or idle.

### Buttons

- **Amber:** when the action needs you (e.g. review a decision; Commit with pending changes).
- **Violet:** primary or preparation action (New project, New card, Prepare project, Update).
- **Neutral outline:** navigation.
- **Destructive:** neutral outline with red icon.

### Fields, icons, and top bar

- Search fields and selects are **dark**, background `#151c36`, border `#2e3860`, `color-scheme: dark`.
- Open icon buttons (bell, settings, update) use a **white** background and **`#4338ca` icon baked into the SVG** so they stay visible. Only one stays open at a time.
- Avatar: transparent fill, **white ring**, WL initials in **`#c4b5fd`**.
- **Single shared TopBar**, fixed **64px**, one row; on narrow widths, secondary items hide via *container queries* instead of wrapping.
- Modern Lucide-style icons; Terminal keeps the previous icon shape.
- Animations respect `prefers-reduced-motion`.
- A component becomes shared once a second screen uses it.

## Product decisions

- The **About** dialog was removed: version lives in the update panel and credits are an **About** section inside Settings.
- **Commit** is **amber** when changes are waiting to commit and **disabled** when there are none.
- **Prepare project** merged into the project **Preparing** state on one screen with a linked step flow.
- Card types: only **feature**, **bug**, and **hotfix**.
- Per-column **WIP limit** and kanban **drag** are **proposals**; the app has neither today.

## New back-end needs

- **Error count per project:** project summary should include how many cards are in error, for classification and red rail on home.
- **“Locate folder” endpoint:** for project not found when the folder moved, finding the repo by remote.
- **“Recent” notifications event:** the bell today shows only decisions; Recent needs an additional event on orch serve.
