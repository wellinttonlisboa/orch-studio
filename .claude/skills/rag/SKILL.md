---
name: rag
description: "Inspect project files and connected MCP servers, then propose RAG sources and .orch/rag.ignore exclusions for a developer to accept in Orch Studio. Propose only — never approve, commit, or push."
disable-model-invocation: true
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git ls-files *)"
metadata:
  version: 0.1.0
---

# rag

Propose how this project's knowledge should be indexed for semantic search (RAG). You only **propose** configuration; developers enable sources in Orch Studio or via `orch rag source add`.

## Steps

1. Run `orch rag status --json` and `orch rag source list --json` (or `orch rag status` sources section) to see the current index and configured sources.
2. Scan the repository: `docs/`, `specs/`, `.claude/rules/`, ADRs, large `src/` trees, and any folder that agents query often but is not indexed yet.
3. Run `orch mcp list --json` (or inspect `.orch/mcp.json`) for connected MCP servers with **read-only** tools that return documentation corpora worth ingesting.
4. Propose **sources** with kind, path or URL, and schedule (`manual`, `hourly`, `daily`, …). For each suggestion, give the exact CLI a developer would run, for example:
   - `orch rag source add --kind folder --path docs/specs --name specs --schedule daily`
   - `orch rag source add --kind mcp --mcp notion --tools search_pages --schedule manual`
   - `orch rag source add --kind git --branch main --path src --schedule on_commit`
5. Propose **exclusions** as lines to append to `.orch/rag.ignore` (secrets, build output, vendor trees, local env files). Never write `.orch/rag.ignore` yourself — list suggested glob lines in the summary.
6. End with a short prioritized list (at most 8 sources and 12 ignore patterns per round).

## Do not

- Do not run `orch rag source add`, `orch rag index`, `orch rag sync`, or edit `.orch/rag.json` / `.orch/rag.ignore`.
- Do not store credentials; SQL sources must reference **environment variable names** only (`--dsn-env`, never connection strings).
- Do not propose write MCP tools or non-read-only SQL.
- You draft suggestions; the developer accepts and runs ingestion.