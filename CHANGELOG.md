# Changelog

Uma seção por versão do Orch Studio, da mais nova para a mais antiga. O studio mostra a seção da versão nova em
"O que mudou" quando avisa que há atualização.


## 2.19.3

- **Fix — Project Kanban “My cards”:** Cards list `scope.mine` and board ownership now match the developer’s git e-mail (`summary.owner` / create-event `user`) instead of the display name stored in `facts.createdBy` / `actor`, so a card you just created counts under My cards immediately and after reload.
- **Fix — Project header actions:** Open in editor, Commit, and the + New split control share the same 36px height on desktop (touch sizing only below `lg`).
- **Fix — Cards filter toolbar:** Toolbar layout uses a two-column grid so status pills scroll in their lane without sliding under the Group / view controls on desktop widths.
- **Fix — App shell scroll:** Top bar, left nav rail, and bottom status bar stay pinned to the viewport; only the main content column scrolls (`html` / `body` / `#root` overflow locked, rail in a stretch flex column).

## 2.19.2

- **Fix — Project analysis (Doctor & onboarding):** `POST /api/projects/:id/init/analyze` is idempotent while `__init__` is already running; Claude missing, unprepared project, and git identity errors return structured i18n codes instead of `api.error.generic`. Analyze stays disabled with live `init.running` state in the Health modal.
- **Fix — Onboarding stage 2:** Stage 2 no longer shows DONE when AGENTS.md context is still `needed`; home setup progress respects `contextNeeded` on project summary.
- **Fix — Sprints:** machine-wide sprint report skips projects without `.orch/`; sprint screens resolve API errors through i18n.
- **Fix — Knowledge:** tab bar (Knowledge, RAG, Sources, Gaps) stays visible on empty projects.
- **Fix — Deliverable RAG:** git identity validated before registering a scaffolded project; wizard summaries use translated labels; Open Project deliverable mode keeps the footer pinned with a scrollable body.
- **Fix — Home:** health is not fetched for projects that are not orch-initialized.
- **i18n:** Portuguese leaks removed from studio toasts, Doctor status chips, and standard Doctor check names (en, pt-BR, es).

## 2.19.1

- **UX — Deliverable RAG wizard:** grey step pills replaced with a segmented progress bar, step header (`Step X / 5`), and next-step hint; completed segments are clickable.
- **UX — Open project → Deliverable RAG:** a single sticky footer (Cancel, Back, Next/Generate) with no duplicate Cancel in the outer dialog.
- **UX — Home project grid:** project cards share uniform height with footers aligned at the bottom.
- **Fix — Deliverable RAG registration:** `POST /api/rag/scaffold` defaults `registerProject` to true; the projects list refreshes as soon as a scaffolded project is registered.
- **Fix — Prepare project onboarding:** after **Analyze the project** finishes, the stepper advances to **Check health** (`analyzed` flag on init status; health cache invalidated when analysis completes).

## 2.19.0

- **Phase 1 — Internal RAG:** per-project index under `.orch/cache/rag/`, CLI `orch rag`, Knowledge tabs (RAG, Sources, Gaps), gaps model, and Doctor RAG checks.
- **Phase 2 — MCP expose & MCP-as-source:** `orch mcp serve`, RAG expose API/snippets, read-only MCP tool ingestion into the index.
- **Phase 3 — Deliverable generator:** `orch rag scaffold` / Create RAG UI for Python/Java deliverables across template combinations.
- **Phase 4 — Source adapters & sync:** unified adapters for folder, upload, git, web, SQL, webhook, and MCP sources; `orch rag sync` with per-source schedules, incremental hashing, sensitive-data gate, upload (`POST /rag/documents`) and webhook ingest (`POST /rag/ingest`); propose-only `rag` skill; multi-source catalog in Knowledge → Sources.
- **UX — Deliverable RAG in New Project:** the five-step deliverable wizard lives in **New project → Deliverable RAG** (parent folder picker + scaffold); `POST /api/rag/scaffold` with optional `registerProject`; project-scoped `POST …/rag/scaffold` remains an alias.
- **UX — Opt-in internal RAG:** per-project `enabled` in `.orch/rag.json` (default off); `orch rag enable|disable`, `POST …/rag/enable|disable`; status/read paths avoid creating `.orch/cache/rag/` when disabled; Doctor skips disabled projects; Knowledge → RAG opt-in empty state; MCP **Expose this RAG** prompts to enable first.

## 2.18.0

- Adding MCP servers follows what each entry declares: one click when nothing is needed, a short form for values (tokens, URLs), OAuth sign-in when required. The shipped catalog is one TOML per service (26 entries with logos via Simple Icons, publisher icons, or cached favicons), plus registry search on registry.modelcontextprotocol.io through orch serve.
- Secrets are typed once into the system keychain; configs only reference `${ORCH_MCP_…}`. orch serve exports them to terminals and agents; agents cannot read the keychain.
- Orch Studio signs in to remote MCP servers itself (RFC 9728/8414, dynamic client registration or the developer's registered app, PKCE, loopback callback on orch serve). Tokens stay in the keychain; Claude Code loads them via `orch mcp token` and `headersHelper`. Registered-app services (e.g. Asana) show the redirect URI and store client credentials securely. Server details show sign-in state, renewal, Sign in again, and Sign out; `orch mcp login` and `orch mcp logout` mirror the UI.
- Claude Code plugins are a third source: a Plugins tab lists marketplace plugins (MCP-focused by default), warns about hooks, installs through Claude Code, and tests brought-in servers. Marketplaces can be added from the UI.
- UX and reliability polish from dogfooding: set or rotate keys from server details, optional secrets omitted from config, stable add-dialog layout, registry matches catalog first, clearer sign-in flows, plugin removal confirmation, improved read-tool heuristics, and fail-closed agent tool lists unless the last test status is `ok`.

## 2.17.1

- Shell nav: restore the vertical violet active indicator on selected rail icons (lost when shell chrome moved off legacy CSS).

## 2.17.0

- MCP servers in Orch Studio: an MCP item in the rail (always there, for the whole studio, not tied to a project; in More on mobile) opens the MCP servers screen. With no project chosen it shows the developer's own servers (`~/.claude.json` and plugins) and adds new ones for every project; choosing a project in the screen lists the servers Claude Code reads for it, grouped by origin — the project's `.mcp.json` (shared by the team), the developer's `~/.claude.json` (only here or every project) and plugins (read only) — with status (connected, needs sign-in, missing key, error, not tested, off), tools and an on switch per server. A banner on top says which servers need you.
- Add a server from a catalog (GitHub, Atlassian, Linear, Notion, Sentry, Postgres), by hand (local program or remote server) or by pasting the `mcpServers` JSON of a README. Secrets are only referenced as `${ORCH_MCP_...}` environment variables: a value that looks like a token, a password or a URL with a password is refused and never reaches a file.
- The connection test starts the server (stdio) or calls it (HTTP), lists its tools and keeps the answer in `.orch/cache/mcp/`. A server that needs OAuth shows "Needs sign-in" with the `/mcp` step in Claude Code.
- The agents of the flow use the MCP servers on their own when they need them: headless runs get the allowed tools in `--allowedTools` and the blocked ones in `--disallowedTools`. Reading tools are allowed by default; a tool that writes is allowed only when a developer turns it on in the server's details. The choice is kept in `.orch/mcp.json` (versioned); turning a project server on or off also records it in `.claude/settings.local.json`, so a headless run starts it without asking.
- `orch mcp list|test|add|remove|enable|disable|allow|block`, the API under `/api/mcp` (the developer's own servers) and `/api/projects/{pid}/mcp`, and a doctor check (a warning, never blocking) for servers in use that cannot answer. Agents may list and test servers but never add, remove or allow them (guardrails and hooks).

## 2.16.41

- Shell nav: count badges are borderless 18px circles (widening for two or more digits); the Terminals running-count badge uses dark amber (`bg-you`).
- Destructive buttons: shared primitive and action button use tinted bad styling so Terminate and close is clearly distinct from Cancel.

## 2.16.40

- Journal (desktop): table header row and Detail drawer header share the same height shell so their bottom borders line up across the split.
- Shell nav: terminal running-count badge drops the dark rail ring; border matches the fill, with a light ring on the active Terminals rail item.
- Close terminal confirmation: Cancel and Terminate and close use standard DS neutral and destructive buttons (hover, focus, and padding).

## 2.16.39

- MultiCombobox (Journal Projects and Cards): footer clear action is an icon-only reset button (refresh), matching the Journal filter panel reset, with accessible name and tooltip from i18n.

## 2.16.38

- Journal: collapsible filter sidebar on desktop with one icon-only reset in the panel header; filter chip row and duplicate clear buttons removed. Toolbar filter toggle shows an active count when the sidebar is collapsed; on narrow viewports filters open in a bottom sheet. Cards combobox shows a scoped caption when projects are selected.

## 2.16.37

- Startup splash: all five bootstrap steps (dots 0–4, ring 20%–100%) advance visibly on macOS and in the web splash, including launches at `/` without a project id. Step 4 (doctor) always runs in the progress UI; health loads when an initialized project exists. Short per-step pacing during desktop boot or once the browser splash is visible (skipped with reduced motion or on fast boots under the anti-flash delay). Native macOS splash re-layouts dot pills and ring on each step.

## 2.16.36

- Card header: the view switcher uses the standard framed 36px SegGroup (aligned with the branch button) and a pulse icon on Live instead of the custom live dot.
- Studio shell: from tablet width (768px) the layout is a horizontal row so the 72px nav rail sits beside main content instead of stacked above it.

## 2.16.35

- Component catalog (step 1): approved fundamentals in `styles.css` `@theme` (surface, border, meta, primary and selected gradients, needs-you, done, status, 10px control radius, 36/44px control heights, 20px checkbox, avatar and notification-badge sizes). Deferred catalog values (including `label` and tone-surface hex) live in `catalog-deferred-tokens.css` without emitting `text-label`, `bg-you-bg`, `text-error`, and similar utilities on unmigrated screens.
- CI catalog guards run in Vitest as visible warnings on the current baseline; they turn into errors per directory as screens migrate (`CATALOG_MIGRATED_PREFIXES`, optional `CATALOG_GUARD_MODE=error` for the final pass). Selected-state utilities use `selected-from` / `selected-to` theme colors.

## 2.16.34

- Dialogs and bottom sheets share one footer pattern: optional help on the left, Cancel (neutral outline) and the primary action aligned to the right on desktop; on phone, full-width stacked buttons with the primary on top. Destructive actions use a neutral outline with a red icon. Open project is redesigned (attached Go field, folder list, bottom sheet on narrow viewports). Git discard uses the in-app confirm dialog instead of the browser prompt. Open project folder rows and breadcrumbs reset native button chrome; card details keeps Copy branch and Reassign owner on phone; attention decision sheet buttons are 36px from tablet up.

## 2.16.33

- Sessions (Files): merge main (home per-project setup, card staging, toolbar #127) with Option A; restore 44px Filters control below 1024px on tablet and phone while keeping 36px desktop file-toolbar controls. Shipped web bundle rebuilt.

## 2.16.32

- macOS app startup: the web splash reveal delay is captured once per boot and does not increase after the splash is shown, so clearing the desktop boot handoff and advancing bootstrap no longer blanks the splash for 300 ms after the native overlay fades. The native splash step is monotonic (no backwards mirror onto step 0). Desktop `orch serve` still emits `splash-step: 1` after the studio engine finishes initializing; the shell loads the studio with `orch_desktop_boot=1` for the overlay handoff; step 0 paints before session bootstrap continues.

## 2.16.31

- Home: on phone, project cards use a single-column grid so per-project First steps and sprint labels stay readable; setup actions use 44px touch targets below 1024px (including tablet) via the shared `mobile-touch` class.

## 2.16.28

- Card staging: two-column layout at desktop (validation left, 400px deploy sidebar); steps stack below 1101px. Deploy panel uses four-column metadata and one input row only from 1024px–1100px; below 1024, narrow layout (two-column metadata, full-width version, flag and pipeline paired). KPI pair row, status stripes, checklist criteria, inline guidance callout.

## 2.16.26

- Sessions (Files): Option A review follow-up — 36px desktop control heights for the file filter, Cite in chat and Open in editor; 44px touch targets on the tablet range (768–1023px) for Chat/Code tabs, Send, file filter and Filters. Diff view shows a single Open in editor in the file toolbar only. Merged main (card steps list+detail, New card dialog, Nova 2 strip). Shipped web bundle rebuilt.

## 2.16.23

- Home: with at least one project, the main projects screen (KPIs, filters, list, side panel) always shows. First-run steps live inside each project card until that project has a card, instead of replacing the whole home. Adding a project stays on the list, scrolls to and highlights the new card, and shows a confirmation toast with the correct next step (the project board no longer opens automatically, including the former single-project shortcut).

## 2.16.15

- Sessions (Files): dock the chat panel flush in its column (no floating card), keep a 720px reading column for the welcome state, messages and composer, and preserve composer text when opening files. Tablet Code stays two columns with a file open; header actions use outline styling and 36/44px control heights.

## 2.16.14

- Sessions (Files): Option A layout — conversation centered at ~720px when no file is open; code and diff move to the center with chat on the right at 380px when a file opens; the desktop sessions column is gone in favor of the header session switcher, metadata, End session and New session.
- Sessions explorer: status chips (M, A), folder change dots, footer legend, 36px rows on desktop and 44px on touch.
- Sessions: unanalyzed projects show the amber Needs you banner with Analyze in the composer (field and Send disabled), matching the New card dialog; how-it-works steps use titled cards and shorter copy in en, pt-BR and es.
- Sessions on phone and tablet: full-width session picker, Code tab with tablet two-column explorer plus diff; shipped web bundle rebuilt.

## 2.16.21

- Projects home and project Cards toolbar: fix native button chrome on filter controls (Filters, token remove, popover Clear and type options), keep Filters muted with a count badge instead of painting the whole control violet, make the group menu 36px on desktop (44px touch targets stay on phone), keep one toolbar row on desktop with horizontal scroll when chips overflow, and remove the separate Clear filters button — the Filters popover Clear now resets search, type, owners and status like before. The Filters popover portals to the document so toolbar scrolling cannot clip it (anchored below the control using measured height); inside sheets it stays in the overlay so Type and Clear work; toolbar items keep their size and scroll instead of shrinking.

## 2.16.17

- Card steps (Prompts, Implementation): list + detail layout with a fixed list column (320px from 1440px, 280px from 1024px) and full-width detail; phone stacks list above detail. Prompt documents use a single panel with in-header metadata and continuous prose (up to 760px). Implementation run history uses a columnar activity table. CardJourney (Nova 2 strip) unchanged.

## 2.16.12

- New card dialog: 640px desktop width via Dialog `size`, Origin and Type segmented rows with container-query stacking, two-column Sprint/Severity for bugs, unified disabled field styling, footer hint and button layout, sheet spacing and blocked-banner "Needs you" label, and bottom scroll fade.

## 2.16.11

- Sprints list: standard page margins; desktop shows four KPI cards in one row above a full-width burndown chart; phone and tablet (below 1024px) use the same four KPIs in a 2×2 grid, then the sprint chart panel (170px burndown), then history cards with compact status tags. Burndown legend shows actual vs ideal markers; axis labels stay at 12px and no longer scale with chart width. The current-sprint chart panel has a blue status stripe; ended sprints show a green "Ended" tag. On desktop, the history table status column is content-sized so chips match the compact tags on mobile.

## 2.16.10

- Card detail: the step strip is Nova 2 — the viewed step in large type with step count, state, next-step hint and prev/next arrows, plus a segmented progress bar with labels (green done, violet glow on the current step, gray ahead). On tablet and phone, a label-free bar with an expandable step list; skipped-step notes stack below the panel at full width.

## 2.16.9

- Settings, Models: the dialog body scrolls again on desktop because section blocks no longer shrink inside the flex column (the step table was squeezed instead of scrolling); the shipped web bundle is rebuilt with this fix.
- Settings, Models: on phone, the step table uses wider cost and first-time columns plus header padding so localized labels (for example Custo and De primeira) do not touch.
- Settings, Models: in Fixed mode, every step row shows the model chosen in "Model for everything" (the backend already applied it at run time; the table was still showing the suggested model).

## 2.16.8

- The macOS app shows the approved startup splash (icon in a progress ring, status line and five dots on #070a16) while `orch serve` is starting, then hands off to the WKWebView when the web splash appears or the studio is ready, without an empty window or a double splash.

## 2.16.7

- The project's Cards list follows the list-page standard: one toolbar row with the owner switch (My cards / All), search and Filters, the status chips and the color legend on the left, and a "Group: By status" menu plus the board/list toggle on the right. The legend button now uses the info icon.
- Filtering, search, grouping counts and paging of the cards now happen in the API. `GET /api/projects/{pid}/cards` takes `q`, `status`, `type`, `owner` (several values separated by commas), `scope`, `group`, `column`, `sort`, `order`, `page` and `pageSize`, and answers with the page, the total and the count of every filter. Each board column and the list load their own pages with "Show more". The previous unfiltered list moved to `GET /api/projects/{pid}/board`.
- One status filter on every list: the same frame, 3px marker and filled count badge for projects and cards (amber needs you, red error, blue status, green done; outline at zero). Projects say "Up to date", cards say "Shipped".
- "Clear filters" (neutral outline button with an X and the number of filters on) shows only while a filter is active, on the projects home, the cards list and the phone filter sheet.
- Project header: "Open in editor" is a neutral outline button. "New" and the Git panel commit button are one split button in the primary gradient with the chevron joined to it.

## 2.16.6

- Settings: form fields show the label, then the control, then the helper text below it, in a two-column grid with 8 px gaps, so side-by-side controls line up even when a helper wraps.
- Settings: the modal uses radius 10, the surface, border and label tokens, and dark text fields in both themes; raw colours are gone.
- Settings: the divider above the sidebar user block and the divider above the Profile footer now line up, both full width on a 60 px footer.
- Settings, Models: the per-step table header and rows share the same four grid columns again.
- Switches: the thumb is vertically centred with a 3 px inset in both states; on uses the shared selected violet gradient and off uses the raised track with the neutral border.
- Disabled buttons use a defined style (raised background, neutral border, faint text) instead of an opacity fade, across the app.

## 2.16.5

- Notifications are grouped by the API: GET /api/notifications takes a group (none, date or project), orders the list so each group is together, and returns the groups with their totals across all pages. Each notification carries its group key. The page and the phone tabs show the group headers with those full totals while paging, and the date labels are translated. The grouping in the browser is gone.

## 2.16.4

- The splash shows the app icon inside a progress ring that fills 20% per boot step, with the logo below, one status line and five dots, one per step. The ring never touches the icon: there is a clear gap of about 14px on the desktop and on the phone, on whole pixels.
- The splash no longer waits on purpose: the fixed 1,150 ms pause on the first step and the 450 ms hold at the end are gone. It stays invisible for the first 300 ms, so a fast start goes straight to the app without a flash.
- A step that takes more than 8 seconds changes the status line to "Taking longer than usual…".
- When the start fails, the ring turns red and the error card says which step it stopped at, with "Try again" (primary) and "Show details" (neutral outline). The missing-session-key card uses the same card style.
- With reduced motion the splash has no animation: only the state changes.
- The macOS app's error page uses the app palette (background #070a16, 10px radius) instead of the grey one.

## 2.16.3

- Notifications are filtered and paged by the API: GET /api/notifications takes a filter (all, unread, needsYou), a cursor and a limit, and returns the counts of every filter, the next cursor and whether an unread notification is an error. The page and the phone tabs ask the API for the chosen filter, show a "Load more" button for the next page, and no longer filter in the browser.
- The bell popover asks the API for the unread notifications, and its badge uses the counts from the API. Its "Mark all as read" no longer greys out while the request runs.

## 2.16.2

- The update dialog runs its steps in the order it lists them: on macOS the Orch Studio app is rebuilt last, right before the restart, because rebuilding it quits and reopens the app and its server. Before, the app was rebuilt in the middle (inside install.sh for a checkout, or before the mod and the project files for a package install), so the app reopened while later steps were still pending or never ran.

## 2.16.1

- The shared Banner tone no longer accepts "violet": its tones are only the notice meanings (needs you, error, status, done, neutral), and the card and review action bars type their tone the same way.

## 2.16.0

- Terminals > Journal has a filter panel at the left: search by command, Projects and Cards as searchable multi-select lists with the recent picks first (the cards grouped by project and limited to the chosen projects), and Who (All, Developers, Agents). Each active filter shows as a removable chip, and a "Clear filters" button with the number of filters on shows at the end of the chips and at the bottom of the panel.
- The sort is a menu at the right of the toolbar: newest, oldest, longest or highest cost.
- The server filters, searches, sorts, counts and pages the journal in SQL (new journal_entries table, migration 012): GET /api/terminals/journal takes repeated project, card and actor filters, terminal, q, sort, limit and offset and returns the rows with the total; GET /api/terminals/journal/options lists the projects and cards that have rows, with card titles and counts. The 500-row cap and the filtering in the browser are gone; the terminal commands moved from terminal_commands to journal_entries.
- The table keeps its header in view, the last row is no longer cut by the footer, the footer shows "Showing 1–100 of N rows" with "Load more", and the result is a filled badge (green done, red failed, neutral sent). The first page refreshes every 5 s; after "Load more" the refresh pauses until a filter or the sort changes.
- New shared components: MultiCombobox (searchable multi-select with a virtualized list and keyboard navigation), ClearFiltersButton, FilterChip and SortMenu; Count can be filled.

## 2.15.18

- The update screens follow the approved design. The rail popover and the About dialog show the same panel: a title with a close button, a filled state badge (new, changes, up to date, checking, error), the version in normal text, the last check, the automatic check twice a day, and the origin with a shortened path and a copy button. "Check now" is a neutral outline button and "Update" is the primary one when something new is there.
- The update dialog shows each state as drawn: confirm with the notes and the projects to refresh (new checkboxes), progress with the steps in the order they run (blue running, green done, red failed), a log that opens by itself when the update fails, restarting, and a short confirmation once the studio is back on the new version. On a phone it opens as a bottom drawer. Its notices use the shared Banner.
- Every dialog, sheet and the rail popover closes with the same 36 px X button (44 px where touched).
- Clicking Update in the About dialog no longer loses the update dialog: it opens from one place for every entry point.
- The old update banner and its unused texts and styles were removed, and the status bar update button uses the status blue.


## 2.15.17

- One shared Banner for every inline notice: neutral panel surface and border, radius 10, a 3px left stripe coloured by meaning (amber needs you, red error, blue status, green done, neutral otherwise), a DsIcon and actions on the right. The card and review action bar, the Sprints, Live, New card, Settings, command palette, kanban, pairing, mobile connection, PWA update and mobile read-only notices now use it, and the old ActionBar and per-screen notice styles are gone.
- The card and review action bar sits on the panel surface as a rounded banner instead of a near-black strip, and its icon is 20px.
- When a card needs you at another step, the button that opens that step is amber, like every needs-you action.


## 2.15.16

- Notifications follow the new list-page standard: the title and description, then one toolbar row with the All / Unread / Needs you filter (filled count badges, outline only at zero) on the left and a "Group: Date" menu on the right.
- "Mark all as read" moved next to the list: a slim summary row above the first item ("3 unread · Mark all as read"). It only shows when something is unread, and nothing is greyed out. On a phone the action is 44px high and the old "Filters and actions" sheet is gone.
- The bell popover closes when you click "View all" or whenever the route changes; opening the Notifications page no longer opens the popover over it.
- The shared empty state is a compact strip with a solid border and a 10px radius instead of a large dashed box (the full-pane centered option is kept).
- New shared list-page parts: page actions right-aligned in the page head, the list toolbar, the list summary row, the view menu, and count badges that fill by meaning (blue, amber, red, green; outline only at zero).


## 2.15.15

- Settings > Notifications on the computer lists the paired devices with their push status ("Push on" or "Push off"), a summary of how many receive alerts, and an "Open Devices" button that goes to Settings > Devices. With no paired device it shows a compact empty state with a way to pair.
- GET /api/devices returns pushEnabled for each device: push alerts are on and the device has a push subscription.


## 2.15.14

- The app logo tile in the desktop top bar lines up with the left rail items: it has the same 36px width and sits on the same edges and centre axis, on whole pixels. The wordmark next to it stays where it was.

## 2.15.13

- The empty home is a welcome strip with the four first steps side by side (one per row below 1100px, and on the phone), instead of a big centred panel.
- The steps show their real state (done, next step, later) and the strip stays until the first card exists, reading what the studio knows: the opened folder, git and .orch/, the active sprint and the cards.
- The one action follows the next step: Open repository folder, Start project, New sprint, New card. The top bar hides New project while there are no projects.
- The step texts, the state labels and the progress are translated in pt-BR, en and es; "Passo" and the other hardcoded Portuguese texts are gone.
- The project summary reports the number of cards of the project.

## 2.15.12

- Full-pane empty states sit in the middle of their pane, horizontally and vertically: the Terminal page with no terminal open (desktop, tablet and phone), the Terminal page when the terminal is not available, the Live view with no runs yet or when the run cannot load, and the card error state. The shared empty states gained a `fill` layout option; list-page empty states are unchanged.


## 2.15.11

- The user avatar has no white ring anymore, everywhere it renders: top bar, account menu, project Owner column, Settings, mobile header and kanban card owners. The initials fallback keeps its transparent background and #c4b5fd initials.

## 2.15.10

- One vocabulary across the studio in English, Portuguese and Spanish: "Needs you" ("Precisa de você", "Te necesita") everywhere a card or decision waits for the person, "Idle", "Shipped" for cards and "Up to date" for projects, one empty-state phrasing and one verb for each button action. The terms are written down in docs/design/glossary.md and a test fails when a banned synonym comes back.
- Duplicate and numbered translation keys were merged into stable English keys and the unused translation files were removed.
- The document viewer (review, spec, plan and agent-written files) translates the section headings, the "written by" line, the word count, the approval badge and the decision line, and formats the date for the UI language.
- The first-use steps on Projects, the "one per task" bar, the "{n} of {m} done" counter, the run count, the "no flag" label and the "Select" and "Reason for" labels use the UI language instead of hardcoded Portuguese.
- The translation checks also catch text in JSX, in title, label or detail properties and in labels built with template literals.

## 2.15.9

- One icon set for the whole studio: every icon is the same stroke-1.5, round-capped glyph drawn on a whole-pixel grid at 16, 20 or 24 px, so icons are sharp at every size. The old second icon set and its size and stroke overrides are gone.
- Icons now follow the approved designs: the same action shows the same icon everywhere (open and navigate use the arrow, more actions the kebab, open in editor the code icon, edit the pencil, delete the trash, close the X), and the projects table row shows the labelled action button followed by the more-actions menu again.
- Idle icons use the muted text colour and turn to full text colour on hover and active; colours such as red, green or violet stay only where they carry meaning.
- A test now rejects the old icon component, raw SVG outside the icon folder and charts, and non-standard icon sizes or strokes.

## 2.15.8

- The shared count badge has a red error fill (#fca5a5, dark text). The top bar bell is red when any unread notification is an error; an error wins over needs-you, and needs-you wins over status.

## 2.15.7

- The desktop and tablet rail icons are crisper: 20px at whole-pixel positions, in the higher-contrast neutral colour, and no hover scale.
- The active rail item uses the shared selected gradient with a 10px radius, and the detached left indicator bar is gone.
- The rail and top bar count badges share one filled pill: blue for status counts, amber for decisions waiting for you.
- Sprints is a global rail item, always visible, and opens at /sprints with no project selected.

## 2.15.6

- The AI cost sparkline on the global home stays inside its KPI card at every width.
- The "Now" and "Shortcuts" side cards, the projects table headers and the Doctor table headers use the UI language instead of hardcoded Portuguese.
- The projects table column is "Owner" and shows only the project owner's avatar, on the table and on the cards.
- The no-Portuguese-literals check also catches Portuguese text written directly in JSX and in title, label and placeholder attributes.

## 2.15.5

- Sign out in the account menu now works on a paired remote device: it revokes that device's session, clears its cookie and returns to the pairing or key screen. The local studio session has no sign-in to leave, so the item is not shown there.
- Settings > Devices > Sign out of this device also clears the device cookie.

## 2.15.4

- One segmented control for the whole studio: Terminals/Journal, Files/Git, Diff/File, Reading/Code, Documents, Type and Rollout now share the same 36 px control (44 px on touch) as the filter and view toggles.
- Unselected segments are transparent with a neutral label and icon and get a raised background on hover; the selected one stays violet.

## 2.15.3

- The account menu shows only the email under the name and no longer shows shortcut hints on Profile and Settings.
- Unselected segments and tabs are transparent with a neutral icon instead of the native grey button fill.

- Destructive buttons are neutral outline buttons with a red icon and normal-coloured text, and every destructive confirmation shows its icon.

- The selected state uses the AA-safe violet gradient (#6c57ff to #4e61ff) with white text on desktop and mobile.

## 2.15.0

- The selected or active tab, segment, choice and row is the violet gradient of the rail's active item, with white text, across the app.

## 2.14.2

- The "Open a terminal in..." picker shows each row's title and path on two lines without overlapping the next row; section headers have more room and the list scrolls above the footer.

## 2.14.1

- The update notes list no longer shows list markers or extra indentation: the "and N more" line lines up with the note text.

## 2.14.0

- The Terminal screen answers the shell's queries again: fish no longer waits 10 seconds for the device attributes reply, and typing is no longer held back by the terminal reads.
- Terminal input reaches the shell in the order it was typed.
- The Terminal screen follows the approved design again, and the Journal tab opens.
- The primary buttons use the violet gradient of the design system.
- orch app install quits the running Orch Studio app before replacing it and opens it again afterwards.
- The update notes list what was merged, by title, instead of file paths.

## 2.13.0

O produto deixa de se chamar "kit" no código, na CLI, no doctor, no studio e na documentação ativa. O repositório e
o pacote continuam sendo o **Orch Studio**; o que cada projeto instala (skills, templates, subagentes, hooks, CI)
passa a ser **arquivos do Orch Studio**. Referências históricas em entradas antigas deste changelog e menções a
**spec-kit** (projeto externo) não mudam.

- `orch init --update-kit` virou `orch init --update-files`.
- No doctor, a verificação `kit` virou `files` (rótulo "Orch Studio files"); `orch doctor --fix files` atualiza só
  esses arquivos nos projetos.
- API do studio: `POST /api/projects/{id}/kit` virou `.../files`; campo `kit_outdated` virou `files_outdated`.
- Migração única em `~/.config/orch/orch.db`: histórico do doctor com chave `kit` vira `files`.
- Módulo `infrastructure/kit.py` renomeado para `project_files.py` (`PackagedProjectFiles`, `is_studio_source`, etc.).

## 2.12.0

Ajustes de interface pedidos nos cards de revisão, aplicados em todas as telas parecidas.

**Projeto bloqueado**
- Com o orch parado no projeto, nada cria trabalho novo: a paleta (⌘K) mostra Novo card e Nova sessão com cadeado e o motivo, o menu de Sessões e o chat de sessão desligam o envio, a tela da sprint desliga "Novo card nesta sprint" e a rota de novo card avisa e volta.

**Ícones**
- Colunas do quadro com ícones novos e sem repetição: agentes (robô), você (mão), pronto para continuar (retomar), homologação (frasco), entregues (foguete), bloqueado (cadeado). O mesmo mapa vale na Home, na sprint e em toda contagem por estado.
- Ampulheta redesenhada (próximo passo e estados vazios); o X de limpar a busca é um círculo com X, igual em todos os campos de busca; o tamanho do card usa o ícone de barras em todo lugar.

**Card**
- O painel lateral do card não troca mais de sprint: mover um card de sprint é decisão registrada, feita com `orch sprint move` (a rota do studio saiu).
- Planejamento sem as abas internas: a jornada no topo já escolhe o documento, e a lista "Documentos" ao lado abre cada um.
- Code review e testes sem o botão "Ver os diffs"; as colunas laterais de Etapas, Ao vivo e Revisão ocupam a altura toda, alinhadas em cima e embaixo; tabelas dos documentos usam a largura toda.
- Ao vivo: o resultado fica centralizado e o modelo aparece pelo nome (Opus 4.1, Haiku), igual nos custos.

**Revisão**
- Visão geral: Lead time antes do Custo de IA; o bloco repetido "Etapas do card" saiu.
- Revisão guiada explica o que é cada camada, e "Marcar como revisada" diz que só marca onde você parou, sem aprovar nada.
- Custos: a legenda de primeira passada e retrabalho só aparece com dados e diz o que cada cor é.
- Estados vazios (testes, achados, custos, histórico, Arquivos, Sessões, Git, card) centralizados na área toda, com o mesmo componente.

**Sprints**
- Uma só divisão da jornada em todo o produto: Definição, Planejamento, Construção (prompts, implementação, review e parecer), Entrega (homologação e produção). O painel do terminal usa a mesma.
- Detalhe da sprint: barra de dias na largura toda, "Precisa de você" antes de "Entregues", colunas iguais às da Home, e o time conta também quem decidiu nos cards (aprovou, devolveu, deu parecer, homologou), não só quem é dono.

**Projetos e novo card**
- O dono do projeto (quem abriu no studio) aparece primeiro, com anel; os outros são quem tem cards abertos ali.
- Novo card: a sprint é escolhida num seletor segmentado (a atual marcada), com o dia da sprint e quantos cards ela já tem; com mais de três sprints abertas, uma lista.

**Git**
- Ações do Git com dica ao passar o mouse; o botão Commitar é o mesmo botão dividido do Novo (componente único `SplitButton`).

## 2.11.0

A atualização do Orch Studio faz tudo: libera as skills do kit que mudaram, instala e atualiza os projetos.

- Atualização (checkout): passo novo "Liberar as skills que mudaram no kit", antes de instalar. Clicar em Atualizar é a decisão do desenvolvedor: as skills mudadas saem como patch, no nome dele (git), com uma nota que aponta a versão do orch. Depois o kit dos projetos marcados recebe as skills já liberadas. O diálogo avisa antes quais skills serão liberadas, e o aviso de atualização aparece também quando só há skills por liberar.
- `orch skills release` sem nome libera todas as skills mudadas de uma vez (uma nota, uma confirmação; `--yes` sem perguntar). O `./install.sh` pergunta o mesmo no terminal antes de instalar.
- Rodar o orch na pasta do kit não deixa mais `.orch/orch.db` nem `.orch/team.json` lá: o kit não é um projeto.

## 2.10.1

- `orch init --update-kit` (e "Atualizar o kit" e a correção automática do doctor) recusa quando o próprio kit tem skills mudadas sem release, dizendo quais: o kit é a fonte das skills de todo repositório, então a liberação acontece nele primeiro. Antes, a atualização levava as skills não liberadas para o projeto e, numa segunda vez, desfazia o que o projeto tinha liberado por cima (o registro voltava para a versão do kit).

## 2.10.0

Projeto parado: uma mensagem no centro, como o terminal vazio.

- Com pendência do doctor, a tela do projeto mostra só "O orch está parado neste projeto", quantas pendências há e onde (nesta máquina, no repositório), **Abrir a saúde** (o mesmo diálogo do botão do topo, com cada item e como resolver), **Verificar de novo** e `orch doctor --fix` como alternativa. A lista inteira saiu da tela.
- Máquina ainda não verificada (ou orch e Python mudaram): "Esta máquina ainda não foi verificada" com **Verificar agora**, em âmbar e não em vermelho, também no botão do topo e no diálogo da saúde.
- O botão da saúde ganha um anel quando o orch está parado, e a barra de status diz "orch parado".
- `Empty` (o estado vazio) é um componente só, com tom, tamanho grande, ações e nota: o terminal vazio e o projeto parado usam o mesmo.

## 2.9.0

Quem decide no fluxo é o desenvolvedor, e o Orch Studio passa a dizer isso em todo lugar.

- Interface: "pessoa" saiu. O que espera uma decisão diz "Esperando o desenvolvedor"; listas do time dizem "Time" (filtro "Todo o time", coluna Time em Projetos e Sprints); o histórico do terminal filtra "Desenvolvedores e agentes"; o card bloqueado por cancelamento diz "Parado pelo desenvolvedor".
- Motor e CLI: as mensagens dizem "Next, by the developer: …", "Decision for the developer", "only developers approve"; o relatório por pessoa virou `## By developer`. O código usa `developer`/`developers` (módulos `developers.py`, `DEVELOPERS_ONLY`, chaves `developers` da API, `who`/`kind`/`role` = `developer`).
- Sessões: o `chat.jsonl` grava o papel `developer`. Uma sessão de versão anterior é regravada no formato novo na primeira leitura.
- Documentos: "Decisão do desenvolvedor" no signoff, "Pedido do desenvolvedor" nas sessões, `size_reason: escolhido pelo desenvolvedor ao criar o card`.
- Skills, templates, AGENTS.md e README: o texto fala do desenvolvedor. As 18 skills alteradas precisam ser liberadas pelo desenvolvedor com `orch skills release` (o doctor para o orch até lá).
- O card bloqueado na sprint usa o mesmo texto do resto (o limite do Claude, as falhas seguidas), em vez da frase do motor; o lead time da revisão diz "{t} de espera".
- Projeto de demonstração: `__pycache__/` no `.gitignore`, para não aparecer como arquivo sem commit.
- "Pasta pessoal", "dados pessoais", "terceira pessoa" e o postmortem "sem culpados: não pessoas" ficam como estão: não falam de quem decide.

## 2.8.1

- Projeto de demonstração: `python3 tests/demo_project.py <pasta>` cria `orch-demo` com um card esperando decisão, um parado no limite de uso do Claude (com o Ao vivo), um em homologação, um pronto e duas sprints, rodando o fluxo de verdade com o agente falso dos testes (sem Claude e sem custo).
- Card bloqueado com o mesmo texto em todo lugar (página do card, "Precisa de você", notificações): o limite do Claude com a hora em que volta, ou as falhas seguidas, em vez da frase do motor ou de uma linha vazia. O servidor passa a mandar o motivo também quando a execução parou sozinha (`blocked` e `blockedDetail`).
- Validação em homologação: os campos de evidência um embaixo do outro (passavam da borda do painel), botão "Validar selecionados" traduzido e exemplos neutros.

## 2.8.0

Componentes iguais em todas as telas
- `Segmented` (components/segmented.tsx): um só controle para visões, filtros, abas e escolhas (Grade/Lista, Todas/Abertas/Encerradas, Arquivos/Git, Diff/Arquivo, Leitura/Código, idioma, Só para mim/Time, abas da revisão, documentos), com hover, ícones e dicas. Saíram `.seg` e os estilos soltos.
- `Kpi` e `Stat` (components/kpi.tsx): os números de Início, Sprints, qualidade, revisão e painel do card no mesmo formato. Um tile só é clicável quando há o que abrir.
- `SearchInput`: o filtro de arquivos (Arquivos e Sessões) com botão de limpar (e Esc).
- `NextStep`: o "Próximo passo" do refinamento e do planejamento num só componente; quando o card está pronto ele traz "Continuar com os agentes" e a barra de baixo não repete a ação.
- `Journey`: as etapas do card num só componente, no cabeçalho do card e na revisão (os "gates do fluxo" saíram).
- `words.ts`: um nome por coisa em todas as telas: Agentes trabalhando, Precisa de você, Prontos para continuar, Em homologação, Entregues, Custo de IA, Cards em andamento.
- Dinheiro num formato só: `$0.00` / `$ 0,00`, sem "US$".
- Barra de status com separadores entre os itens, em todas as telas.

Card
- Etapas alinhadas ao fluxo: 9 etapas, com Homologação e Produção unidas em Release (a skill release registra o caminho todo); dentro dela, um seletor Homologação/Produção.
- Bloqueado: o selo do cabeçalho fica vermelho, "Bloqueado", com o motivo na dica; a barra de baixo não repete o bloqueio que o Próximo passo já mostra.
- Saiu o custo do cabeçalho; Arquivos com o ícone da barra lateral.
- Ao vivo: o limite de uso do Claude aparece uma vez, na última linha da execução (sem o aviso vermelho em cima nem a mensagem crua repetida).
- Painel do card: Critérios e Testes só abrem quando existem; Arquivos com o ícone da barra lateral; a sprint é um link e o botão de mover para outra sprint voltou a funcionar (o painel fechava ao abrir o diálogo).

Saúde
- Nova verificação do doctor: contexto do projeto (AGENTS.md com o que o sistema faz, a arquitetura e as convenções). Sem ele o orch roda, mas nenhum card e nenhuma sessão começam (servidor e botões Novo); a análise continua liberada.
- Diálogo da saúde mostra se está tudo em dia, o que bloqueia e todas as verificações (as que passaram também), com Verificar de novo, Resolver as automáticas e Analisar o projeto.
- Botão da saúde no topo com a cor da situação (verde, âmbar, vermelho) e hover.

Modelos
- Saiu "Perguntar o modelo a cada execução" (studio, `orch models set --ask`, `/orch-run` e o painel do mod): o modo em Configurações › Modelos decide toda execução.

Outros
- Projetos: a seta de abrir voltava sem clique por um elemento por cima; agora abre, com hover e dica; dica no ⋯; stack só com nomes (sem o texto em português do scanner).
- Início: o botão de Analisar o projeto centralizado; colunas do quadro com o mesmo fundo dos cards.
- Hover nas abas do topo.
- Notificações: o sino abre a lista do que espera você (neste projeto ou, em Projetos, em todos), com "Limpar tudo" e o estado vazio "Tudo tranquilo"; hover e dica.
- Botões redondos do topo (saúde, notificações e perfil) do mesmo tamanho e com o mesmo hover; dica no perfil e no Novo projeto, que ganhou um ícone de brilho em traço.
- Barra lateral: depois de Projetos, o terminal não traz de volta as seções do último projeto; elas voltam só ao abrir um projeto.

## 2.7.0

- Todo projeto tem dono: quem o abriu no studio (o e-mail do git). Fica em `projects.json` (`owner`, `owner_name`); abrir de novo não troca o dono, e os projetos abertos antes disso passam a ser da pessoa desta máquina.
- Filtro de pessoas: um projeto aparece para o dono e para quem tem card aberto nele, inclusive os que ainda não foram iniciados.
- Filtro de situação: cada opção encontra todos os projetos naquela situação, mesmo quando o card mostra outra mais urgente (ex.: "Agentes trabalhando" acha também o projeto que está em "Precisa de você" com agentes rodando).

## 2.6.2

- Terminal: o botão do centro, sem terminal aberto, agora é "Novo terminal" (com +), o mesmo nome e ícone do cabeçalho.
- Detalhe do Journal: "Novo terminal nesta pasta" virou "Novo terminal" (a dica diz que abre na mesma pasta do comando), sem estourar o botão; os botões do painel ganharam ícones.

## 2.6.1

- Projetos: o botão de funil (que na verdade só mudava a ordem e ficava roxo sem dizer o quê) virou "Ordenar" com o nome da ordem à vista: Mais recentes primeiro, Mais urgentes primeiro, Nome (A–Z). A dica explica que muda só a ordem.
- Filtro de situação ou de pessoa ativo fica destacado, e aparece "Limpar filtros" para voltar a ver todos.
- Hover em Grade/Lista e nos seletores da barra, com dica em cada um.

## 2.6.0

- Journal como tela própria, como no CompozyOS: saiu a aba fixa "Journal" da faixa de abas (ficam só os terminais e o +). O botão Journal do cabeçalho abre o Journal no lugar dos terminais, com "‹ Terminais / Journal"; X, "‹ Terminais" ou Esc voltam ao terminal que estava aberto (Esc fecha antes o detalhe, se aberto). Os terminais continuam rodando.
- No cabeçalho o botão alterna entre Journal e Terminais.
- O botão de journal na barra de cada terminal abre o "Journal deste terminal", já filtrado por ele; o filtro aparece como etiqueta e sai no ×.
- O endereço guarda a tela: `/terminal?view=journal` (e `&term=` com o filtro), então recarregar e o voltar do navegador mantêm o Journal.

## 2.5.1

- Ícone de "Sobre o Orch Studio" na barra lateral trocado por um selo moderno com o "i".

## 2.5.0

- Journal com detalhe: clicar numa linha (ou Enter nela) abre o painel à direita, e a linha fica marcada.
  - Etapa do agente: resultado, início, duração, modelo e como ele foi escolhido (automático, por etapa, fixo ou nesta execução), custo, tokens, cache, tentativas e o erro quando falhou. Ações: Abrir o card e Ver a execução.
  - Comando seu: quando, quem, onde e o terminal (aberto ou encerrado). Ações: Ir para o terminal (ou Novo terminal nesta pasta, se ele já fechou) e Copiar comando. A saída dos comandos não é gravada.
  - Decisão: quem, quando, artefato, veredito ou ambiente e a nota. Ação: Abrir o card.
  - Botões do painel com a mesma altura e largura, no máximo dois por linha.
- O journal (`/api/terminals/journal`) traz esses dados em `detail` em cada linha de agente e de decisão.
- Badge do terminal na barra lateral na mesma cor e estilo dos outros badges.

## 2.4.1

- Terminal responde às perguntas que os programas fazem ao terminal (quem é você, posição do cursor, cores): o fish não mostra mais o aviso "could not read response to Primary Device Attribute query" nem espera 10 segundos ao abrir. Depois de recarregar a página, a saída antiga não é respondida de novo.
- Abrir terminal: a paleta lista todos os projetos do studio, inclusive os ainda não iniciados (shell e Claude Code na raiz); pasta de card e comandos do orch só nos iniciados.
- Aba selecionada (inclusive a do Journal) com destaque: fundo, texto claro e uma linha violeta no topo.
- Dicas no "+", no botão Journal, no Novo terminal e nos botões da barra do terminal, numa camada única que nenhum container corta.

## 2.4.0

- Barra lateral com ícones novos, mais arredondados e modernos (projetos, início, sprints, arquivos, sessões, conhecimento, novo, terminal, sobre e configurações).
- Seleção mais suave (fundo violeta translúcido) com uma barrinha à esquerda indicando a tela atual.
- Hover nos demais botões (fundo, cor e um leve aumento do ícone).
- Dica ao lado de cada botão com o nome e o que ele abre (também pelo teclado, com foco), no lugar da dica nativa do navegador.

## 2.3.0

- Terminal do studio, não do projeto: o botão no rail fica sempre visível, inclusive na tela de Projetos. Abre shell na pasta pessoal, em qualquer projeto iniciado, na pasta de um card, Claude Code e `orch doctor`/`orch status` escolhendo o projeto na paleta. Na tela do terminal o rail mantém as seções do último projeto aberto.
- Journal de todos os projetos (com filtro por projeto); comandos dos terminais na pasta pessoal também entram.
- API: rotas `/api/terminals` (listar, abrir, ler, input, resize, interrupt, close) e `/api/terminals/journal?project=`; as rotas por projeto saíram.
- Modelos em três modos: **Automático** (o studio escolhe o modelo de cada etapa na hora de rodar, sem edição por etapa), **Fixo** (um modelo) e **Por etapa** (novo: cada etapa com o que faz, o modelo sugerido e o porquê, e "Usar os sugeridos"). `orch models set --mode custom`; escolher o modelo de uma etapa já muda para Por etapa.
- Etapas conferidas com as skills do kit: entram `knowledge` e `retro` (parte Aprender); `postmortem` sai (é o modo postmortem do `triage`).
- O tracker registra os modelos usados em cada etapa do card ("Modelos usados: …") no `orch tracker sync`.
- Fable não liberado: o teste dos modelos mostra o motivo do erro (e tenta o alias quando o id completo falha); o card do modelo mostra o motivo.
- Correção: nomes de etapas e selos de disponibilidade não quebram mais linha.

## 2.2.0

- **Terminal** com seção própria na barra lateral (com o número de terminais abertos), como no CompozyOS:
  - abas para vários terminais; o + e Novo terminal abrem "Abrir um terminal em…": o projeto, a pasta de um card,
    a pasta pessoal, o Claude Code (com ou sem card) ou `orch doctor` e `orch status`;
  - cada terminal é um shell de verdade (pseudo-terminal) que continua rodando quando você troca de tela ou
    recarrega a página; a barra tem parar o comando (Ctrl+C), novo terminal na mesma pasta, dividir lado a lado,
    journal e fechar (pede confirmação quando o shell ainda está rodando);
  - **Journal**: tabela do que pessoas rodaram nos terminais (o que foi enviado com Enter) e do que os agentes
    rodaram nos cards (etapas e testes, com resultado, tempo e custo) e das decisões, com filtro por card e por
    pessoas ou agentes. Os comandos dos terminais ficam no banco desta máquina (~/.config/orch/orch.db);
  - o rodapé mostra quantos terminais estão abertos e leva até eles.
- O desenho na tela entende cores (16, 256 e true color), o editor de linha dos shells, cursor e tela alternativa.
  Programas de tela cheia mais complexos podem não aparecer perfeitos: o terminal completo usará o xterm.js
  quando a instalação de pacotes estiver liberada.

## 2.1.0

- **Iniciar projeto** direto do card: numa pasta sem git ou sem `.orch/`, o botão roda o `git init` (se faltar), o
  `orch init` e o `orch doctor --fix --yes`; o que sobrar aparece no card. A seta do card fica desabilitada até
  o projeto estar iniciado, e o card só abre pela seta. A busca (⌘K) e Abrir projeto não abrem mais um projeto
  que ainda não foi iniciado; a pasta escolhida não precisa ter git.
- Situações dos projetos com os mesmos nomes do Início: Precisa de você, Pendências do doctor, Agentes
  trabalhando, Sem sprint hoje, Para iniciar e Pasta não encontrada. Saíram "Atualização do kit", "Em dia" e
  "Não preparado" (virou Para iniciar). O filtro de pessoas sempre traz você.
- **Saúde no projeto**, não em Configurações: o card mostra as pendências do doctor (clicar abre a lista), e
  dentro do projeto o botão de pulso no topo abre a saúde dele e da máquina.
- **Configurações só com o que é global:** o perfil grava sempre no git global (saiu o "Só neste repositório"),
  e **Modelos** funciona sem projeto aberto: a escolha é desta máquina e vale para todos os projetos, por cima
  das regras de time de cada um.
- Início: novo quadro **Em homologação**, e "Em produção" virou **Entregues**. O rodapé não mostra mais a versão
  (fica em Sobre).
- Papel de parede fixo em gradiente (violeta, azul e verde-água sobre o azul-marinho) atrás de todas as telas.

## 2.0.1

- Sobre o Orch Studio nas cores novas: o nome vem com o logo Orch Studio, a versão num selo violeta, o ícone com
  brilho e Verificar atualizações (ou Atualizar agora) como botão violeta. "Instalado a partir de" mostra só
  "checkout em …", sem o "kit".
- Todas as janelas: o título fica alinhado ao centro do ícone, e o ícone ganha o fundo violeta do studio.

## 2.0.0

- **sdd-kit agora é Orch Studio.** Tudo mudou de nome, sem nada legado:
  - o comando `sdd` virou `orch` (`orch init`, `orch run`, `orch doctor`...), e o pacote, `orch-studio`;
  - nos projetos, `.sdd/` virou `.orch/` (o índice `sdd.db` virou `orch.db`), e na máquina, `~/.config/sdd` virou
    `~/.config/orch`. A mudança acontece sozinha na primeira vez que o `orch` roda no projeto e na máquina; depois
    é só commitar a mudança do projeto;
  - as variáveis `SDD_*` viraram `ORCH_*` (no CI do GitLab, renomeie as variáveis mascaradas: `ORCH_GITLAB_TOKEN`,
    `ORCH_TRACKER_URL`, `ORCH_TRACKER_TOKEN`, `ORCH_TRACKER_USER`, `ORCH_NOTIFY_WEBHOOK`, `ORCH_KIT_INDEX`);
  - as skills `sdd`, `sdd-approve` e `sdd-init` viraram `orch`, `orch-approve` e `orch-init`; os subagentes
    viraram `orch-analyst`, `orch-reviewer` e `orch-auditor`. O `orch init --update-kit` troca os nomes nos
    projetos (pastas, registro de skills, permissões e hooks do `.claude/settings.json`);
  - o mod do Claude Code virou `orch-studio` (`/orch-studio`, `/orch-run`, `/orch-new`, `/orch-next`...);
  - o app do macOS virou **Orch Studio**, e o link dele, `orchstudio://`;
  - o `install.sh` remove o que a instalação antiga deixou: o pacote `sdd-kit` com o comando `sdd`, o app SDD
    Studio, o mod `sdd-studio` e o autocompletar do `sdd`.
- Nova estrutura do studio: barra lateral flutuante, topo com o nome Orch Studio, busca, sino das decisões e
  avatar, rodapé flutuante, e as cores azul-marinho e violeta do ícone novo.
- Tela de Projetos nova: filtros por situação e por pessoa, ordem, Grade ou Lista, e o card do projeto com o
  recorte no canto para abrir, o menu de ações, a situação mais urgente (fica âmbar quando há decisão sua), os
  cards em andamento e o custo de IA dos últimos 7 dias com a comparação com os 7 anteriores.

## 1.31.8

- Ícone novo do sdd studio, redesenhado em vetor a partir da arte enviada: fundo azul-marinho com roxo, trilhas de
  circuito e a lista com os três estados (a fazer, em andamento, entregue). Vale para o app SDD Studio do macOS, o
  favicon do studio e o logo da barra lateral.

## 1.31.7

- Janela de encerrar a sprint: o botão de confirmar usa a bandeira, o mesmo ícone de Encerrar a sprint, e não mais
  a seta (a seta fica só em Mover, que leva um card para outra sprint).

## 1.31.6

- Tela da sprint: o quadro solto "Ao encerrar" saiu da lateral. **Encerrar a sprint** virou um botão no topo, ao
  lado de Editar, e a explicação (os cards abertos vão para outra sprint; os entregues e as métricas ficam) aparece
  na janela de encerrar, onde você escolhe os cards e a sprint de destino.

## 1.31.5

- Sprints: o cabeçalho da sprint é o mesmo na tela de Sprints e na tela da sprint. O nome vem primeiro, com a
  situação (em andamento, planejada, encerrada) ao lado; embaixo, as datas e o dia útil; depois, o objetivo.

## 1.31.4

- Mod sdd-studio: **Open in Studio** não escreve mais "opened in the SDD Studio app" no painel nem mostra aviso
  quando abre o app; o próprio app vindo para a frente já basta. No navegador, o aviso continua.

## 1.31.3

- Tela de Sprints: o nome da sprint em andamento não tem mais a seta `›`; ele continua sendo o link para abrir a
  sprint (sublinha ao passar o mouse). Na tela da sprint, o caminho no topo perdeu a seta `←`: "Sprints" é o link
  de volta, como um link comum.

## 1.31.2

- Tela de Sprints: saíram os botões Editar e Abrir do meio do quadro da sprint em andamento. Para abrir a sprint, clique
  no nome dela; para editar, use o lápis da linha na lista Todas as sprints.

## 1.31.1

- Atualizar pelo studio pedia duas vezes até o aviso sumir. A causa: a pasta do próprio sdd-kit estava aberta no
  studio como projeto, e a atualização rodava `sdd init --update-kit` dentro dela. Isso gravava arquivos de projeto
  no kit (contexto detectado, `.sdd/config.json`, `.claude/settings.json`, `AGENTS.md`, `specs/`), o studio via
  essas mudanças como uma versão nova e a segunda instalação as levava junto, e daí para todos os projetos.
- Agora a pasta do sdd-kit nunca é um projeto: `sdd init` (e `--update-kit`) se recusam a rodar nela, o studio não a
  abre, some da lista de projetos sozinha e a atualização a pula.
- Arquivos `.DS_Store` do macOS não contam mais como mudança no kit.

## 1.31.0

- Mod sdd-studio: **Open in Studio** (`o`) abre a mesma tela no **app SDD Studio** quando ele está instalado
  (macOS), e não mais no navegador. O app ganhou o link `sddstudio://open?path=...`: se não estiver aberto, ele abre,
  sobe o próprio servidor e vai direto para o card, a execução ou o commit que o painel mostrava. Sem o app (ou com
  `SDD_STUDIO_BROWSER=1`), continua no navegador. Reinstale o app para ter o link: o `install.sh` já faz isso.
- Aba Usage do painel, no período Sprint: os números da tela de Sprints do studio (objetivo, dia útil, cards,
  entregues, esperando você, com agentes, aprovado de primeira, ciclo médio, custo, vindos de outra sprint e os
  cards abertos por dia).
- Perfil: trocar a foto dava "Não deu para ler esta imagem" porque o studio abria o arquivo por um endereço `blob:`,
  que a política de segurança da página não aceita. Agora lê o arquivo como `data:` e avisa quando não é PNG, JPG
  ou WebP.
- O instalador grava a pessoa a partir da pasta pessoal, e não mais da pasta do kit (que ganhava um
  `.sdd/team.json` como se fosse um projeto).

## 1.30.0

- Studio: tela **Sprints** (bandeira na barra lateral). A sprint atual em destaque, com o dia útil, o objetivo, os
  números (cards, esperando você, com agentes, aprovado de primeira, ciclo médio, custo), os cards abertos por dia
  contra o ideal, onde estão os cards e quem participa; e todas as sprints, com entregues, aprovado de primeira,
  custo e situação. Editar e remover ficam na linha (remover só numa sprint sem cards).
- Detalhe da sprint: os cards em colunas Refine, Plan, Build, Ship e entregues, os números, as pessoas,
  **Novo card nesta sprint** e **Encerrar**, que leva os cards abertos escolhidos para outra sprint.
- Sprints ganham **objetivo** e **dias fora** (feriados, fora da conta dos dias úteis). `sdd sprint edit` muda uma
  sprint que não acabou (as seguintes sem cards andam para frente com os mesmos dias úteis; com cards, recusa) e
  `sdd sprint close --to` encerra hoje levando os abertos.
- Um card nunca vai para uma sprint encerrada, nem na criação nem ao mover (antes `sdd new --sprint` aceitava).
- Novo card: a sprint vem escolhida pela tela de onde veio, cada opção mostra o objetivo e quantos cards a sprint tem,
  e criar sprint abre a mesma janela da tela de Sprints. No card, a sprint é um link e o ícone ao lado move o card.
- A skill analyze 1.6.1 (liberada por Wellintton Lisboa) roda no subagente `sdd-analyst`.

## 1.29.1

- O subagente da skill analyze passa a se chamar `sdd-analyst` (era `sdd-critic`, do tempo em que a skill era
  critique), como `sdd-reviewer` para review e `sdd-auditor` para signoff. `sdd init --update-kit` remove o
  `.claude/agents/sdd-critic.md` dos projetos, e o doctor acusa quando ele ficou.
- A skill analyze aponta para o `sdd-analyst`: a liberação dela (patch) é feita por uma pessoa no kit,
  com `sdd skills release analyze --bump patch`.

## 1.29.0

- A pessoa vem sempre do git: `user.email` é o id e `user.name` o nome, lidos a cada comando (trocar o git troca a
  pessoa, sem `whoami --setup`). Nada mais vem da conta do sistema: sem e-mail no git não há pessoa e o sdd para.
- `sdd whoami --name/--email [--repo]` grava no git config (global ou só do repositório) e `--avatar foto.png` /
  `--no-avatar` muda a foto, guardada no banco deste terminal (`~/.config/sdd/sdd.db`).
- O doctor é obrigatório: depois de instalar ou atualizar o sdd, nada roda antes do `sdd doctor`, e nada roda
  enquanto houver pendência obrigatória (sai com código 3 listando o que falta). Os itens são separados em **esta
  máquina** (Python, git, usuário do git, Claude Code, mod) e **este repositório** (kit, hooks, subagentes, skills,
  sprint, git), e cada um diz se a correção é automática, parcial (você confirma) ou sua (com o comando pronto).
- `sdd doctor --fix [--yes]` resolve o que pode: atualiza o kit, instala o mod, liga o CLAUDE.md e abre a sprint
  que começa hoje (essa, depois de confirmar). Cada verificação fica no banco deste terminal, com o que foi resolvido
  e por quem. O instalador roda o doctor da máquina, e o `sdd init` e o `sdd init --update-kit`, o do repositório.
- O doctor agora acusa arquivos do kit de outra versão e skills que saíram do kit.
- Studio: **Configurações › Perfil** (foto, nome e e-mail do git, todos os repositórios ou só o aberto, e os dados
  do terminal), **Configurações › Saúde**, e a tela de pendências no lugar do projeto enquanto o sdd está parado,
  com **Resolver as automáticas**, abrir a sprint sugerida e os comandos para copiar. A foto aparece na barra lateral.
- Mod sdd-studio: com pendências, o Board mostra o que falta no topo (`x` resolve o que pode, perguntando antes de
  abrir a sprint; `c` verifica de novo) e a linha de status avisa que o sdd está parado.
- AGENTS.md, CLAUDE.md, suítes de teste e Claude Code ausentes viraram avisos: não travam o sdd.

## 1.28.1

- Nada legado chega aos projetos: o kit só leva as skills do seu registro (`.sdd/skills.lock.json`) e deixa de fora
  as que saíram ou mudaram de nome, mesmo quando uma cópia nova do kit foi feita por cima de uma antiga e os arquivos
  velhos ficaram na pasta.
- `sdd init --update-kit` remove as skills aposentadas mesmo que a cópia do kit ainda as tenha, e tira do
  `.claude/settings.json` as regras `Skill(...)` de skills que o projeto não tem mais e as regras repetidas.

## 1.28.0

- Escolha do modelo de cada etapa em camadas: **esta execução** (`sdd run <card> --model opus|auto`), **só para
  mim** (`~/.config/sdd/models.json`, fora do git) e **time** (`.sdd/config.json`, no git), acima das regras de
  sempre. Cada camada é `auto` (cada etapa segue as regras) ou `fixed` (um modelo para tudo), com as etapas
  trocadas uma a uma. A execução registra o modelo pedido e cada atividade, a regra que o escolheu
  (`run`, `mine:…`, `team:…`).
- `sdd models set|reset|check`: troca o modo, o modelo fixo e o de cada etapa (`--scope mine|team`), liga
  `--ask on` para perguntar o modelo a cada execução e testa com uma chamada mínima quais modelos (Haiku, Sonnet,
  Opus, Fable) este Claude Code pode usar. `orchestrator.agent.model_ids` leva ao Claude Code o id de um nome que ele
  não aceita como apelido (`fable` → `claude-fable-5-2`).
- `sdd models` mostra também, por etapa e modelo, quantas vezes o artefato foi aprovado de primeira e o custo médio
  nos últimos 30 dias.
- Studio: Configurações com menu à esquerda (Interface, Modelos, Fluxo dos agentes). Em **Modelos**: onde salvar
  (Só para mim ou Time · git), Automático ou Fixo, as etapas por parte com as suas mudanças em destaque, **Editar
  etapas** numa tabela com as estatísticas, os modelos liberados com o custo de cada um e **Perguntar o modelo a cada
  execução**. Com ele ligado, **Continuar com os agentes** abre o diálogo do modelo antes de rodar.
- Mod sdd-studio: na aba Card, `m` escolhe o modelo da execução (Auto, Haiku, Sonnet, Opus, Fable; os não liberados
  ficam apagados) e mostra o que o Auto vai usar nas próximas etapas. O `/sdd-run` pergunta o modelo quando você
  ligou perguntar a cada execução.

## 1.27.0

- Mod sdd-studio: o painel **SDD Studio** dentro do Claude Code (`/sdd-studio`), ao lado da conversa num terminal
  largo e acima do prompt num estreito. Também abre na aba Code do app Desktop e no VS Code. Cinco abas, nas teclas
  1 a 5, todas vindas de `sdd mod pane`, sem tokens:
  - **Board:** a sprint atual e os cards agrupados em esperando você, rodando, na fila e entregues. Cada card tem
    quatro barras (Refine · Plan · Build · Ship), o que espera, as iniciais de quem criou e há quanto tempo. Filtros
    só os meus (`m`) e por tipo (`f`), e `n` cria um card.
  - **Card:** as quatro partes com os passos que rodaram (modelo e tempo) e o gate. `a` aprova, `r` devolve com o
    motivo digitado ali, `d` decide nos diálogos e `s` põe os agentes para rodar.
  - **Runs:** o que roda agora, com as últimas linhas; `l` mostra o log e `x` cancela. Dúvidas esperando
    respostas se respondem com `c`.
  - **Commit:** staged, changes e untracked como no studio. Enter abre o diff do arquivo, `+`/`−` põem ou tiram do
    stage, `s`/`u` fazem com todos. A mensagem vem sugerida pelo card; `c` commita só o que está em stage (e fecha o
    gate de commit do card), `p` faz push e `x` descarta, os dois últimos com confirmação.
  - **Usage:** Today, 7 days, 30 days, Sprint (com a anterior e a seguinte) ou Custom: total, agentes, terminal,
    decisões no painel, por dia, por card e por etapa.
  - `o` abre o studio completo na mesma tela. Se ele não estiver no ar, o `sdd serve` sobe em segundo plano (porta
    4318, com a chave guardada em `~/.config/sdd/terminal-studio.json`).
- Linha de status abaixo do prompt: o que roda agora, quantos cards esperam você e o dia da sprint.
- `sdd mod pane board|card|runs|git|diff|usage`, `sdd mod git stage|unstage|discard|commit|push` e `sdd mod open`:
  a porta do painel ao motor. Agentes são recusados.
- Os tokens das suas conversas no terminal passam a ser guardados também por dia, para os períodos da aba Usage.
- `sdd init --update-kit` também atualiza o mod quando o Claude Code está instalado e o mod é de outra versão, então
  o `install.sh`, a atualização pelo studio e o `init --update-kit` deixam tudo instalado.

## 1.26.0

- Sprints: todo card pertence a uma sprint. `sdd sprint add` cria uma (id, início, fim ou dias úteis; sem
  argumentos, a seguinte à última, com a mesma duração), `sdd sprint` lista, `sdd sprint current` mostra a atual,
  `sdd sprint move <card> <sprint>` muda o card de sprint (com motivo) e `sdd sprint remove` apaga uma sprint vazia.
  As sprints ficam em `.sdd/sprints.json`, no git do projeto.
- `sdd new` grava a sprint do card: a de `--sprint` ou a que cobre hoje. Sem sprint aberta, o card não é criado e o
  comando diz como criar uma. No terminal ele pergunta a sprint; no mod, o `/sdd-new` pergunta quando há mais de uma
  aberta; no studio, o formulário de novo card tem o campo Sprint (e cria a sprint ali mesmo se não houver nenhuma).
  O painel do card mostra a sprint.
- Pessoa e terminal: ao instalar, o sdd grava quem usa este terminal (`sdd whoami --setup`): o e-mail do git como
  identificador da pessoa, o nome, o login e a máquina, e um id para este terminal. Fica em `~/.config/sdd/
  identity.json`, fora do git. O `sdd init` também grava, se ainda não houver. `sdd whoami` mostra.
- Todo registro passa a levar a pessoa (`user`), o terminal (`client`) e um id próprio (`uid`): eventos do card,
  passos do motor e deploys. Com isso, um banco central pode juntar depois os registros de todos os terminais sem
  duplicar. As pessoas e os terminais que trabalharam no projeto ficam em `.sdd/team.json`.
- Banco (`.sdd/sdd.db`): tabelas `sprints`, `users` e `clients`; `tasks` ganha `sprint_id` e `created_by`;
  eventos, atividades, runs, execuções de skill e tokens do terminal ganham a pessoa e o terminal.
- `sdd report`: seções "By sprint" (cards, assinados, tokens e custo dos agentes, tokens do terminal) e "By person"
  (cards criados, aprovações, devoluções, runs, tokens e custo).
- `sdd doctor`: confere a pessoa (sem e-mail no git ela só vale nesta máquina) e se há sprint cobrindo hoje.

## 1.25.0

- Studio, revisão do card, aba Custos: nova seção "Claude Code no terminal" com os turnos, tokens e cache das suas
  conversas no card, somados pelo mod nesta máquina (sem valor em US$, que o Claude Code não informa). Um card só
  com uso no terminal também mostra a aba.

## 1.24.0

- Banco (`.sdd/sdd.db`): as horas até cada aprovação passam a ser contadas por artefato (feature, bug, analysis,
  test-design, tasks...). Com os nomes novos, a etapa da análise tinha deixado de aparecer, e a entrada nunca
  tinha aparecido.
- Banco e `sdd report`: os tokens dos turnos no terminal (somados pelo mod) entram por card, na tabela
  `terminal_usage` e na seção "Claude Code in the terminal".
- Studio: a aba da análise técnica voltou a ter nome; o gate 1 mostra o "Checklist do requisito"; tasks criadas
  pela converge aparecem marcadas.
- O `sdd run --detach` grava o log onde o studio lê (`.sdd/cache/runs/<card>.log`): um run iniciado no terminal
  aparece no studio como "agente trabalhando", com o log.

## 1.23.0

- `/sdd-run` virou comando do mod sdd-studio, sem um turno do Claude. Com trabalho de agente, ele inicia
  `sdd run --detach` (o motor em segundo plano, log em `.sdd/cache/runs/<card>.log`, o mesmo que o studio mostra), e a faixa acompanha a
  atividade e avisa quando o run para. Num gate, ele pergunta em diálogos: dúvidas, aprovar (com um resumo de 3
  linhas feito por um modelo rápido), commit, achados um por um, veredito, testes falhando, deploy, validação,
  bloqueado e devolver. Cada escolha deixa a autorização que o comando normal do motor gasta (`sdd mod grant`).
- `sdd run --detach`: o orquestrador em segundo plano; a trava do workflow mantém um run por card.
- A faixa mostra "rodando" com a atividade atual e um botão "Decidir" quando o card espera você.
- A skill `/sdd-run` saiu (o `--update-kit` a remove); `/sdd-approve` continua para conversar sobre o gate.

## 1.22.0

- Documentos do card como no spec-kit: `design.md` virou `plan.md` (Análise técnica e Plano de testes). O artefato
  da análise se chama `analysis`, e no spec.md `design: required|skip` virou `analysis: required|skip`.
- Gates com o nome do que aprovam: `sdd approve <card> spec` é o gate 1 (o spec.md) e `sdd approve <card> plan` é
  o gate 2 (plan.md e tasks.md juntos).
- Fases e telas do studio com os mesmos nomes por dentro (`/card/600/implement`); os rótulos em português ficam.
- Mais comandos no mod, sem um turno do Claude: `/sdd-new`, `/clarify`, `/sdd-reject`, `/sdd-workflow`,
  `/sdd-tracker`, `/sdd-test-run`, `/sdd-code-scan`, `/sdd-verify` e `/sdd-skills` perguntam o que falta em
  diálogos do Claude Code, confirmam o que muda o fluxo e rodam o comando. As skills de mesmo nome saíram; ficam
  `/sdd`, `/sdd-init`, `/sdd-run` e `/sdd-approve`, que precisam de conversa.
- O `sdd init --update-kit` migra o repositório: arquivos dos cards, front matter, logs, templates e overrides.

## 1.21.0

- Skills com os nomes do spec-kit, verbos na ordem do fluxo: `spec` virou `specify`, `design` virou `plan`,
  `critique` virou `analyze`, `build` virou `implement` e `/sdd-answer` virou `/clarify`. As etapas seguem as
  skills; arquivos (spec.md, design.md, tasks.md) e alvos de aprovação continuam iguais. O `sdd init --update-kit`
  migra o repositório de uma vez: pastas, registro, `skill:` dos artefatos, logs, regras de modelo e permissões.
- Skill `checklist`: confere o spec.md contra `.sdd/context/checklists/` (segurança, dados pessoais, qualidade do
  requisito) antes do gate 1; cada lacuna vira dúvida. Roda nas trilhas medium e large.
- Skill `converge`: depois da última task, confere cada critério contra código e testes e cria tasks para as
  lacunas antes do review. Roda nas trilhas medium e large.
- Princípios do projeto em `.sdd/context/principles.md`, importados pelo `CLAUDE.md`, conferidos pelo plan e pelo
  analyze; só pessoas os mudam.
- Overrides: o que o time guarda em `.sdd/overrides/` vale no lugar do arquivo do kit em todo `--update-kit`.
- No studio, "Corrigir no build" virou "Corrigir no código".

## 1.20.0

- Mod `sdd-studio` do Claude Code, instalado junto com o kit (`sdd mod install`): o fluxo dentro do terminal.
  `/sdd-next`, `/sdd-lint`, `/sdd-trace`, `/sdd-report` e `/sdd-doctor` rodam sem o Claude e não gastam tokens
  (substituem as skills de mesmo nome, que o `--update-kit` remove). `/sdd-decide` aprova com confirmação,
  `/sdd-commit-msg` escreve e copia a mensagem de commit no padrão do fluxo.
- Faixa acima do prompt com o card da branch, a etapa, o próximo passo, o lint, os tokens gastos nele e o botão
  Aprovar; aviso quando algo muda fora da sessão (no studio) e notificação ao fim de um turno longo.
- Tokens do terminal somados por card em `.sdd/cache/terminal-usage.json`.
- A atualização pelo studio também atualiza o mod; `sdd doctor` confere o mod.

## 1.19.0

- Projetos mais alinhados à pasta `.claude` do Claude Code: o `CLAUDE.md` importa também a arquitetura e as
  convenções, e o guia de testes virou a regra `.claude/rules/sdd-testing.md`, carregada só ao mexer em teste.
- Skills do fluxo com `disable-model-invocation: true` (não entram sozinhas numa conversa) e versão em
  `metadata.version`.
- `CLAUDE.local.md` e `.claude/settings.local.json` no `.gitignore`.
- O `sdd init` habilita no `.claude/settings.json` os plugins oficiais da stack (`jdtls-lsp`, `typescript-lsp`,
  `pyright-lsp`) e o `security-guidance`; cada pessoa instala com `/plugin`.

## 1.18.0

- Painel Git (no explorador e nas sessões) mais perto do Cursor: o ✨ na caixa de mensagem escreve o commit no
  padrão do fluxo a partir do diff (`#SESSION-n:`, `#<card> TASK-n:` ou o card da branch, mais uma linha em
  português), com um modelo rápido; sem agente, lista o que mudou.
- Commitar com menu: o que está no stage, tudo, amend, e commitar e enviar (push). Barra com lista ou árvore,
  commitar, atualizar e mais ações (stage de tudo, tirar tudo, descartar tudo, push).
- Alterações e arquivos novos juntos em Alterações, cada arquivo com um ícone colorido pelo tipo.

## 1.17.0

- "Começar o refinamento agora" saiu do Novo card e virou uma configuração, explicada em detalhe: Começar o
  refinamento ao criar um card. O botão do Novo card mostra o que vai acontecer (Criar e começar, ou Criar card).
- Configurações organizadas em Interface e Fluxo dos agentes.

## 1.16.0

- Sessões refeitas como uma IDE: arquivos e Git à esquerda, o código no centro e o chat à direita.
- Dá para abrir qualquer arquivo do projeto, alterado ou não, citar o arquivo no chat ou clicar nos números das
  linhas para pedir uma mudança só naquele trecho; os arquivos citados vão junto com a mensagem para o agente.
- O commit da sessão é feito na aba Git, o mesmo painel do explorador de arquivos, com a mensagem já começando com
  `#SESSION-n`; um commit feito ali conta para a sessão.
- Um seletor no topo troca de sessão ou abre uma nova; o botão Nova sessão do canto saiu.

## 1.15.0

- Um botão Novo no lugar de Novo card e Nova sessão: clicar repete a última escolha, a seta abre o menu com Card e
  Sessão, cada um com quando usar. O + da barra lateral abre o mesmo menu.
- Atalhos C (card) e S (sessão) em qualquer tela do projeto, fora de campos de texto; também na paleta (⌘K).

## 1.14.0

- O studio procura versão nova sozinho: logo depois de abrir e depois duas vezes por dia (um checkout do kit é
  olhado a cada 10 minutos, por ser local). Mude com `SDD_UPDATE_CHECK_HOURS` (0 desliga).
- A tela Sobre mostra uma bolinha azul quando há atualização (verde quando está em dia) e a hora da última
  verificação.

## 1.13.1

- A tela de Projetos só mostra a faixa de atualização quando há versão nova; verificar atualizações fica na
  tela Sobre.

## 1.13.0

- SDD Studio para Mac: app com ícone próprio que abre o studio numa janela nativa (`sdd app install`), instalado
  pelo `./install.sh`. Usa a porta 47317, separada da 4317 do `sdd serve` no terminal.
- Atualizar o sdd pelo studio: aviso de versão nova em Projetos e em Sobre, botão Atualizar agora (instala, atualiza
  o kit dos projetos escolhidos e reinicia o studio) e `sdd update` no terminal.
- Tela de Projetos nova: um cartão por projeto com cards em andamento, decisões esperando você, custo de IA e o
  estado do kit, com Atualizar kit, Abrir no editor, Mostrar a pasta e Tirar da lista.
- Tela Sobre com a versão, de onde o sdd foi instalado e a verificação de atualizações; a versão e as
  configurações saíram da barra de status.
- Commit só depois da sua aprovação: o build não commita mais; o card para no portão de commit, onde você revisa o
  diff, ajusta a mensagem e pode pedir ajustes ao agente num chat.
- Sessões (`SESSION-n`): mudanças pontuais sem card, conversando com o agente, com rastreio e commit aprovado por
  você.
- Painel Git no explorador de arquivos, como no VS Code: branch, stage, unstage, descartar, commit e o histórico
  com o diff de cada commit.
- Nomes das skills iguais aos documentos (spec, design, test-design, tasks, test-report).
- Correções: o subagente auditor voltou a poder escrever o parecer (`review.md`); o banner da análise do projeto
  some quando ela termina; o menu de projetos abre o diálogo de abrir projeto sempre.
