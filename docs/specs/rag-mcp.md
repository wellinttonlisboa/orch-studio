# Orch Studio — RAG + MCP specification

| Field | Value |
| --- | --- |
| **Document** | `docs/specs/rag-mcp.md` |
| **Branch** | `feat/rag-mcp` |
| **Baseline release** | **2.18.0** (`scripts/orchstudio/__init__.py` → `VERSION = "2.18.0"`) |
| **Target feature release** | **2.19.0** |
| **Deliverable** | **1 of N** — reconciled product/technical spec (this document only) |
| **Status** | PO-approved adjustments merged; implementation tracked on `feat/rag-mcp` |

This specification reconciles the original RAG+MCP initiative with the **Orch Studio 2.18.0** codebase. MCP **Connect** (client) ships in 2.18.0; **internal RAG**, **Gaps**, **Doctor** extensions, and Knowledge UI work are the focus of **2.19.0 Phase 1**. MCP **Expose** (server), deliverable RAG project generation, and external source adapters follow in later phases.

---

## 1. Goal

Give every Orch Studio project a **local, rebuildable retrieval layer** over project knowledge (ADRs, rules, memories, specs, cards, and eventually MCP-backed corpora) so that:

1. Developers and agents can **query** grounded context without sending full repositories to models.
2. The studio surfaces **coverage gaps** (topics agents need but the index does not cover).
3. **Doctor** reports RAG readiness alongside existing MCP and flow checks.
4. The same contracts power **CLI** (`orch rag`), **HTTP/OpenAPI** (`orch serve`), and the **Knowledge** screen in the web app.
5. Later phases **expose** project RAG over MCP and **scaffold** standalone RAG deliverable projects — without duplicating MCP server configuration in SQLite.

Success for Phase 1: a developer can index default sources, run `orch rag query`, call `POST /api/projects/{pid}/rag/query`, and use the **RAG / Sources / Gaps** tabs inside Knowledge, with Doctor showing index health.

---

## 2. Scope and non-goals

### 2.1 In scope (by phase)

See **§4 Roadmap**. Phase 1 (2.19.0) is mandatory for this epic’s first implementation slice.

### 2.2 Explicitly out of scope for `feat/rag-mcp`

| Topic | Notes |
| --- | --- |
| **§21 Native compilation & OS signing** (Nuitka, GraalVM, notarization, App Store) | Separate future initiative; not part of RAG+MCP. |
| **Duplicating MCP configs in `orch.db`** | MCP server definitions remain in JSON + OS Keychain (see §5). |
| **Haystack** as a Python RAG framework | **LlamaIndex only** for v1 (see §19). |
| **Cross-project RAG indexes** | Index is strictly per repository (see §8). |

### 2.3 Relationship to existing Knowledge

Today, **Knowledge** manages ADRs, rules, and memories as **files** Claude Code loads directly (`FileKnowledgeBase` in `scripts/orchstudio/infrastructure/knowledge.py`). RAG **complements** that: it chunks and embeds overlapping corpora for semantic search. Accepted ADRs/rules/memories remain authoritative on disk; the RAG index is a **cache** derived from them.

---

## 3. Product decisions (PO-approved)

| # | Decision |
| --- | --- |
| D1 | Baseline is **2.18.0**; RAG feature work targets **2.19.0** unless noted per phase. |
| D2 | **MCP Connect** is **already shipped** in 2.18.0 — extend, do not re-scaffold. |
| D3 | MCP server storage: **`~/.claude.json`**, **`.mcp.json`**, **`.orch/mcp.json`** + **OS Keychain** for secrets — **never** copy server configs into SQLite `orch.db`. |
| D4 | **MCP Expose** (`orch mcp serve`, “Expose this RAG”, MCP in generated RAG repos) → **Phase 2**. |
| D5 | **UI**: **McpPage.tsx** owns MCP; **Knowledge.tsx** gains **RAG**, **Sources**, **Gaps** tabs (no bottom action strip — primary actions at **top** of each tab). |
| D6 | Internal RAG index path: **`.orch/cache/rag/`** per project; **rebuildable**; **incremental by content hash**; **never crosses projects**. |
| D7 | Default indexed sources: project **ADRs**, **rules**, **memories**, **specs**, **cards**; exclusions via **`.orch/rag.ignore`**. |
| D8 | Python stack: **LlamaIndex v1** only. Java deliverables: **custom HTTP adapter** for Voyage (no Spring AI native Voyage). |
| D9 | **Reranker**: pluggable contract, **optional**, **disabled by default** in v1. |

---

## 4. Roadmap (four phases)

```mermaid
flowchart LR
  P1[Phase 1<br/>Internal RAG core]
  P2[Phase 2<br/>MCP Expose + MCP sources]
  P3[Phase 3<br/>RAG project generator]
  P4[Phase 4<br/>Source adapters + sync]
  P1 --> P2 --> P3 --> P4
```

### Phase 1 — Internal RAG core (target 2.19.0)

- Chunking, embedding, vector store under `.orch/cache/rag/`.
- **Doctor** RAG checks (index present, stale chunks, missing embedding key).
- **Gaps** model: detected missing topics vs index coverage.
- **CLI**: `orch rag` (index, query, status, rebuild).
- **FastAPI/OpenAPI** routes under `/api/projects/{pid}/rag/*`.
- **Knowledge UI**: tabs **RAG**, **Sources**, **Gaps** alongside existing ADR / Rule / Memory tabs (or grouped per design — see §16).

### Phase 2 — MCP Expose + MCP-as-RAG-source

- `orch mcp serve` — Orch Studio (or generated project) exposes MCP tools: `rag_query`, `rag_list_sources`, etc.
- **McpPage.tsx**: action **“Expose this RAG”** when a project index exists (stdio/HTTP transport TBD in implementation).
- **MCP-as-source**: ingest tool results or MCP resource payloads into the index (read-only tools by default; aligns with `.orch/mcp.json` policy).

### Phase 3 — Deliverable RAG project generator

- `orch rag create` / `orch rag scaffold` — scaffold standalone repos from **4 templates** (e.g. Python FastAPI, Node, Java Spring, minimal CLI — exact names in implementation).
- **3 embedding adapters** in templates: OpenAI, Voyage, local/Ollama-compatible (config-driven).
- **5-step dialog** in the **New project** flow (**Open repository** vs **Deliverable RAG**): pick a parent folder, run the wizard, optionally **register** the generated directory as an Orch Studio project. Top-level **`POST /api/rag/scaffold`** (`parentPath`, `registerProject`); **`POST /api/projects/{pid}/rag/scaffold`** remains for in-repo scaffolding.
- Generated projects include optional **MCP server** entrypoint (Phase 2 contract).

### Phase 1 UX — Opt-in internal RAG (2.19.0)

- Internal RAG is **per-project** and **disabled by default** (`enabled` in `.orch/rag.json`).
- While disabled: no cache directory creation from status/reads; **Doctor** treats the project as clean/skipped.
- **`orch rag enable` / `disable`** and **`POST …/rag/enable|disable`**; Knowledge → **RAG** shows an opt-in panel; **MCP → Expose this RAG** requires enable first.

### Phase 4 — First-release source adapters & `orch rag sync`

- Adapters for external systems (Git hosting, Notion, trackers — prioritized in backlog).
- `orch rag sync` — pull remote corpora, hash-incremental update, respect `.orch/rag.ignore`.

---

## 5. MCP Connect baseline (2.18.0 — do not rebuild)

MCP **client** functionality is **complete** for 2.18.0. RAG work **integrates** with it; it does not replace it.

### 5.1 Core types and files

| Concern | Location |
| --- | --- |
| Registry, probe, cache | `scripts/orchstudio/infrastructure/mcp.py` — `McpRegistry`, `McpProbe`, `CACHE = .orch/cache/mcp` |
| Domain models | `scripts/orchstudio/domain/mcp.py` — `McpServer`, `McpPolicy`, `McpTool` |
| Catalog (26 TOML entries) | `scripts/orchstudio/catalog/mcp/*.toml`, `mcp_catalog.py` — `McpRegistryClient`, official registry search |
| Plugins | `scripts/orchstudio/infrastructure/mcp_plugins.py` |
| OAuth 2.1 | `scripts/orchstudio/infrastructure/mcp_oauth.py`, `mcp_login.py` |
| HTTP API glue | `scripts/orchstudio/interface/mcp_api.py` |
| OpenAPI routes | `scripts/orchstudio/interface/fastapi_app.py` — `/api/mcp`, `/api/projects/{pid}/mcp`, registry, login |
| Studio dispatch | `scripts/orchstudio/interface/server.py` — GET/POST project and machine MCP |
| Web UI | `web/src/ui/pages/McpPage.tsx`, `web/src/domain/mcp.ts` |

### 5.2 Storage model (unchanged)

| Store | Purpose |
| --- | --- |
| `.mcp.json` | Team-shared MCP server entries (project scope) |
| `~/.claude.json` | Developer-global or per-project Claude Code config |
| `.orch/mcp.json` | **Versioned policy**: which servers agents use, tool allow/block |
| OS Keychain | Secret values; configs reference `${ORCH_MCP_…}` only |
| `.orch/cache/mcp/` | Last probe result (tools list, status) — **not** authoritative config |

**Anti-pattern (forbidden):** mirroring `McpServer` rows into `ORCH_HOME/orch.db` or per-project SQLite. RAG metadata in Phase 1 may use small JSON manifests under `.orch/cache/rag/` only.

### 5.3 McpProbe behavior

`McpProbe` speaks minimal MCP JSON-RPC: `initialize`, `tools/list`, for stdio and HTTP/SSE transports. Connection tests and agent tool lists depend on cached probe output — RAG Phase 2 MCP sources must respect the same **fail-closed** policy (agents only see tools when last test status is `ok`).

---

## 6. Internal RAG architecture (Phase 1)

### 6.1 High-level flow

```text
Sources (files, future adapters)
        │
        ▼
  Source registry ──► Chunker ──► Embedder ──► Vector store
        │                                        │
        │                                        ▼
        └──────────────► Gaps analyzer ◄── Query API
```

### 6.2 Python framework

- **LlamaIndex** (v1.x) is the only supported orchestration library for the in-studio Python RAG pipeline.
- Responsibilities: document loaders for local paths, node parsing, embedding calls, vector store abstraction, query engine.
- No Haystack dependency; no dual-stack maintenance.

### 6.3 Embedding providers (in-studio)

| Provider | Phase 1 | Notes |
| --- | --- | --- |
| OpenAI-compatible | Yes | Primary default for dogfooding |
| Voyage | Yes | API key via `${ORCH_MCP_…}` or dedicated `ORCH_RAG_EMBED_*` env (exact names in implementation) |
| Local / Ollama | Optional | Behind feature flag if latency acceptable |

Embeddings **never** persist API keys in the index; keys resolve through the same secret patterns as MCP.

### 6.4 Reranker (optional)

- Define a **`Reranker` protocol** (e.g. `rerank(query, nodes) -> nodes`) in infrastructure.
- **Default: `NoneReranker`** — query returns vector similarity order only.
- Configuration hook in `.orch/rag.json` (or equivalent) for future Cohere/Voyage rerank endpoints.
- Doctor warns if reranker is enabled but misconfigured; does not block.

### 6.5 Query contract (logical)

**Input:** `query` (string), optional `top_k`, optional `source_filters[]`, optional `include_scores`.

**Output:** `chunks[]` with `text`, `path`, `source_kind`, `score`, `metadata` (line range, adr id, card id, etc.).

Agents and UI use the same shape from CLI JSON and REST.

---

## 7. Default sources and `.orch/rag.ignore`

### 7.1 Indexed by default (Phase 1)

| Source kind | Typical paths | Reader |
| --- | --- | --- |
| ADRs | `docs/adr/ADR-*.md` | Reuse parsing from `FileKnowledgeBase.adrs()` |
| Rules | `.claude/rules/*.md` (except orch-owned index files) | `FileKnowledgeBase.rules()` |
| Memories | `.claude/rules/project-memory.md` | `FileKnowledgeBase.memories()` |
| Specs | `docs/specs/**`, `docs/**/*.md` (configurable depth) | Glob + markdown |
| Cards | `.orch/cards/**` (YAML/MD per project layout) | Project card storage |

### 7.2 Exclusions

- Project-maintained **`.orch/rag.ignore`** — gitignore-style patterns (relative to repo root).
- Ship a sensible default ignore in `orch init` (e.g. `.orch/cache/**`, `node_modules/**`, build outputs).
- Changing ignore ⇒ incremental re-index removes excluded chunks on next `orch rag index`.

### 7.3 Per-source metadata

Each chunk records: `content_hash`, `source_id`, `kind`, `path`, `updated_at` (from file mtime or card revision).

---

## 8. Index storage (`.orch/cache/rag/`)

| Rule | Detail |
| --- | --- |
| Location | `<repo>/.orch/cache/rag/` — **per project only** |
| Rebuildable | Deleting the folder + `orch rag index --full` must restore function |
| Incremental | Re-index compares **content hash** per source blob; unchanged files skip re-embed |
| Isolation | No symlink or config may point indexes across repos; studio `Container` root is always one `Path` |
| Git | Cache directory remains **ignored** (like `.orch/cache/mcp/`) |
| SQLite | **Do not** store vectors in `orch.db`; optional small **manifest.json** (versions, counts, last index time) only |

Suggested layout:

```text
.orch/cache/rag/
  manifest.json      # schema version, embedding model id, chunk counts, last_run
  store/             # LlamaIndex persistence (implementation-specific)
  gaps.json          # last gaps scan snapshot (Phase 1)
```

---

## 9. Gaps (Phase 1)

**Gaps** answer: “What does the team ask about that the index does not cover well?”

### 9.1 Inputs

- Recent agent **questions** / failed retrievals (from session logs or explicit `orch rag gap` report).
- Low **similarity scores** on queries flagged by developers.
- Optional: compare **Knowledge proposals** themes vs index term coverage.

### 9.2 Output model

Each gap: `id`, `title`, `reason`, `severity` (`high` | `medium` | `low`), `suggested_action` (write ADR, add rule, index path, run sync in Phase 4), `status` (`open` | `dismissed` | `resolved`).

Persist under `.orch/cache/rag/gaps.json` (or sqlite-free JSON in same folder). UI **Gaps** tab lists open gaps; top actions: dismiss, open editor for suggested path, re-run index.

---

## 10. Doctor extensions (Phase 1)

Existing MCP check: `scripts/orchstudio/infrastructure/doctor.py` → `_mcp_check(container)` (non-blocking).

Add **`_rag_check(container)`** (non-blocking unless product later promotes it):

| Check key | Condition |
| --- | --- |
| `rag-index` | Manifest exists after first index; warn if never built |
| `rag-stale` | Sources changed (hash) since `manifest.last_run` |
| `rag-embed-key` | Required embedding env vars present (same presence-only semantics as MCP secrets) |
| `rag-gaps` | High-severity open gaps count (informational) |

Fix hints point to Knowledge → Sources tab, `orch rag index`, or settings for API keys.

Wire into `repository_checks()` beside `_mcp_check`.

---

## 11. CLI — `orch rag` (Phase 1)

New command group in `scripts/orchstudio/interface/cli.py` (pattern matches `orch mcp`, `orch knowledge`).

| Subcommand | Purpose |
| --- | --- |
| `orch rag status` | Manifest summary: chunks, model, last index, stale sources count |
| `orch rag index` | Incremental index (respect `.orch/rag.ignore`) |
| `orch rag index --full` | Rebuild from scratch |
| `orch rag query "…"` | Print JSON chunks to stdout (`--top-k`, filters) |
| `orch rag gaps` | List or refresh gaps snapshot |
| `orch rag doctor` | Print RAG-only checks (subset of `orch doctor`) |

Phase 3 adds: `orch rag create`, `orch rag scaffold`. Phase 4 adds: `orch rag sync`.

All commands require an initialized project root (same as `orch mcp` / `orch knowledge`).

---

## 12. HTTP API and OpenAPI (Phase 1)

Follow the **dispatch pattern** in `fastapi_app.py`: FastAPI models in `schemas_api.py`, `dispatch_get` / `dispatch_post` to `server.py`.

### 12.1 Proposed routes

| Method | Path | Summary |
| --- | --- | --- |
| GET | `/api/projects/{pid}/rag` | Status + manifest (like GET knowledge snapshot) |
| POST | `/api/projects/{pid}/rag/index` | Start or await index job |
| POST | `/api/projects/{pid}/rag/query` | Body: `query`, `top_k`, filters |
| GET | `/api/projects/{pid}/rag/sources` | Registered sources, hash, included/excluded |
| GET | `/api/projects/{pid}/rag/gaps` | Gaps list |
| POST | `/api/projects/{pid}/rag/gaps/{id}/dismiss` | Dismiss gap |

Tag: **`rag`**. Generate Zod from OpenAPI in `web/` (same pipeline as MCP).

### 12.2 server.py wiring

Mirror `GET .../knowledge` and `_knowledge()` POST actions:

- `GET /api/projects/{pid}/rag` → container RAG service snapshot.
- Long-running index: optional background job + log under `.orch/cache/runs/__rag__.log` (parallel to `KNOWLEDGE = "__knowledge__"` runs).

---

## 13. Web UI

### 13.1 McpPage.tsx (unchanged scope for Phase 1)

- Continues to own **Connect**: catalog, registry search, plugins, OAuth, probe, enable/tool policy.
- **Phase 2 only**: “Expose this RAG” control when index manifest exists (links to docs / toggles serve).

Files: `web/src/ui/pages/McpPage.tsx`, `web/src/domain/mcp.ts`, tests `web/test/mcp-page.test.tsx`.

### 13.2 Knowledge.tsx — new tabs

**Current tabs (2.18.0):** ADR, Rule, Memory (`TABS` / `KNOWLEDGE_TABS` in `Knowledge.tsx` and `knowledge-shared.ts`).

**Add:**

| Tab | Key | Content |
| --- | --- | --- |
| **RAG** | `rag` | Query box, results list, scores, cite-to-editor |
| **Sources** | `sources` | Default + custom sources, ignore file hint, **Index now** / **Rebuild** at top |
| **Gaps** | `gaps` | Open gaps table, dismiss, links to ADR/rule/spec paths |

**Layout rules (PO):**

- **No bottom action strip** on Knowledge (remove or avoid fixed footer actions for RAG tabs).
- **Primary actions at top** of each tab (Index, Rebuild, Run query, Refresh gaps).
- Mobile: reuse `KnowledgeMobileLayout.tsx` patterns; desktop: `KnowledgeDesktopLayout.tsx`.

Extend `KnowledgeKind` or introduce a **Knowledge screen segment** type that includes `rag` | `sources` | `gaps` without overloading ADR/rule/memory union — implementation choice documented in PR.

Router: extend `href.knowledge(pid, tab)` to accept new tab keys.

### 13.3 State / API client

- `useKnowledge` may spawn `useRag(pid)` or extend studio context with `loadRag`, `ragIndex`, `ragQuery` — matching existing `loadKnowledge` / `knowledgeAct` in `web/src/ui/context.tsx`.

---

## 14. MCP Expose (Phase 2 — specification only)

### 14.1 CLI

```bash
orch mcp serve [--transport stdio|http] [--project .]
```

Exposes tools:

- `project_rag_query` — same contract as §6.5  
- `project_rag_status` — manifest summary  
- (Optional) `project_rag_list_sources`

Must respect project policy: only enabled when developer opts in (setting in `.orch/mcp.json` or new `.orch/rag.json` flag).

### 14.2 McpPage

- Section **“Expose”**: toggle + copy MCP JSON snippet for Claude Code / other clients.
- Clear separation: **Connect** tab = outbound servers; **Expose** = inbound server for **this repo’s RAG**.

### 14.3 Generated RAG projects (Phase 3)

Templates include `mcp` entry in `.mcp.json` or README instructions pointing at `orch mcp serve` equivalent in the generated stack.

---

## 15. Deliverable RAG project generator (Phase 3 — specification)

### 15.1 Templates (4)

1. **python-fastapi** — LlamaIndex + FastAPI + OpenAPI  
2. **python-minimal** — CLI + LlamaIndex only  
3. **java-spring** — Spring Boot + **custom Voyage HTTP client** (no Spring AI Voyage)  
4. **node-express** — TypeScript Express + OpenAI-compatible embeddings  

### 15.2 Embedding adapters (3)

Each template ships adapters for: **OpenAI**, **Voyage**, **local** (OpenAI-compatible base URL).

### 15.3 Five-step UI dialog

1. Project name & destination path  
2. Template choice  
3. Embedding provider + env var names  
4. Initial sources (checkboxes mirroring §7.1)  
5. Confirm + run `scaffold`  

CLI parity required for automation.

---

## 16. Source adapters & sync (Phase 4 — specification)

- Pluggable `SourceAdapter` port: `list_documents()`, `fetch(id)`, `cursor()`.
- First adapters (priority TBD with PO): GitHub repo files, Notion export, tracker epics.
- `orch rag sync [--adapter X]` merges remote documents into the same hash-incremental pipeline.
- MCP read-only tools may back an adapter (“MCP-as-RAG-source”) sharing probe cache from `.orch/cache/mcp/`.

---

## 17. Privacy and security

| Topic | Rule |
| --- | --- |
| Secrets | Keychain / env only; manifests record **model id**, not keys |
| Index content | Stays on disk in project cache; not uploaded to Orch cloud by default |
| MCP | RAG must not bypass `.orch/mcp.json` tool policy when pulling from MCP |
| Agents | Agents may **query** RAG via skill/tools; **index rebuild** requires developer action (guardrails mirror knowledge propose/accept) |
| Telemetry | No chunk text in analytics events; counts and durations only |

---

## 18. Verification and acceptance (Phase 1)

### 18.1 Automated

- `pytest`: index incremental hash behavior, ignore file, query JSON shape, doctor checks with/without manifest.
- `web` Vitest: Knowledge tabs render, top actions present, no bottom strip regression on RAG tabs.
- OpenAPI schema round-trip: `rag` routes present in exported spec.

### 18.2 Manual

1. Fresh project → `orch rag index` → manifest under `.orch/cache/rag/`.  
2. Edit an ADR → `orch rag index` → only changed chunks updated (timing/hash assertion).  
3. Add path to `.orch/rag.ignore` → re-index → chunks removed.  
4. Knowledge → RAG tab query returns same results as CLI.  
5. `orch doctor` shows RAG + existing MCP checks.  
6. Confirm **no** new MCP rows in `orch.db`; MCP still in JSON + keychain.

---

## 19. Resolved open questions (formerly Section 19)

| # | Question | Resolution |
| --- | --- | --- |
| 1 | Python framework? | **LlamaIndex only v1** — no Haystack. |
| 2 | Voyage on Java deliverables? | **Lightweight custom HTTP adapter** — Spring AI has no native Voyage. |
| 3 | Reranker in v1? | **Contract hook only**; optional; **disabled by default**. |
| 4 | Internal index location & lifecycle? | **`.orch/cache/rag/`** per project; rebuildable; **incremental by content hash**; **never crosses projects**. |
| 5 | Default sources? | **ADRs, rules, memories, specs, cards** indexed by default; **`.orch/rag.ignore`** for per-project exclusions. |

---

## 20. Implementation order (Phase 1)

1. **Infrastructure** — `scripts/orchstudio/infrastructure/rag.py` (name TBD): manifest, chunk/hash, LlamaIndex wiring, query.  
2. **Container** — register RAG service on `Container` (parallel `knowledge()`, `mcp()`).  
3. **CLI** — `orch rag` subgroup.  
4. **server.py** — GET/POST handlers.  
5. **fastapi_app.py** + **schemas_api.py** — OpenAPI models.  
6. **doctor.py** — `_rag_check`.  
7. **Gaps** — analyzer + `gaps.json`.  
8. **web** — domain types, API client, Knowledge tabs + layouts.  
9. **init/templates** — default `.orch/rag.ignore`, docs link to this spec.  
10. **Tests** — pytest + Vitest.

Do **not** start Phase 2 `mcp serve` until Phase 1 query path is stable.

---

## 21. Native compilation, GraalVM, and OS signing — OUT OF SCOPE

Packaging Orch Studio or generated RAG templates with **Nuitka**, **GraalVM native-image**, **codesigning**, **notarization**, or store distribution is **not part of `feat/rag-mcp`**. Track under a separate initiative when PO prioritizes shrink-wrapped binaries.

---

## 22. Technical baseline map (2.18.0 → RAG touchpoints)

| Area | 2.18.0 artifact | RAG Phase 1 action |
| --- | --- | --- |
| Version | `scripts/orchstudio/__init__.py` | Bump to 2.19.0 at release |
| Knowledge files | `infrastructure/knowledge.py` | Reuse readers for source extraction |
| Knowledge API | `interface/server.py` (`knowledge` routes) | Add parallel `rag` routes |
| Knowledge UI | `web/src/ui/pages/Knowledge.tsx` | Add RAG / Sources / Gaps tabs |
| MCP registry | `infrastructure/mcp.py` | No schema change; Phase 2 integrate |
| MCP API | `interface/mcp_api.py`, `fastapi_app.py` | Phase 2 Expose routes optional |
| MCP UI | `web/src/ui/pages/McpPage.tsx` | Phase 2 Expose section |
| Doctor | `infrastructure/doctor.py` | Add `_rag_check` |
| Catalog | `catalog/mcp/*.toml` (26 servers) | Unchanged |
| SQLite | `infrastructure/local_db.py`, `orch.db` | **No MCP/RAG server config** |
| Cache dirs | `.orch/cache/mcp/` | Sibling `.orch/cache/rag/` |

---

## 23. References

- `CHANGELOG.md` — §2.18.0 MCP Connect features  
- `README.md` — `orch mcp` command overview  
- Original RAG+MCP initiative (internal draft 2.16.32 lineage) — superseded by this document for implementation  

---

## Document history

| Date | Change |
| --- | --- |
| 2025-12-22 | Deliverable 1: reconciled spec for 2.18.0 baseline, PO adjustments, phased roadmap |