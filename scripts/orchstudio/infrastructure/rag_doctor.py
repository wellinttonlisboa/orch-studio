"""RAG-specific doctor checks for orch doctor and orch rag doctor."""

from __future__ import annotations

from pathlib import Path

from ..application.errors import FlowError
from ..domain.health import Check
from ..domain.rag import scan_sensitive_text
from ..domain.timeutil import utc_now_iso
from .mcp import McpRegistry
from .mcp_server import RAG_MCP_TOOLS, RagMcpHandler, self_test
from .rag import RagService
from .rag_adapters import SCHEDULE_SECONDS
from .rag_scaffold import deliverable_doctor_checks, find_deliverable_roots


def rag_doctor(
    root: Path, mcp_registry: McpRegistry | None = None, i18n_meta: dict[str, dict] | None = None
) -> list[Check]:
    meta = i18n_meta if i18n_meta is not None else {}
    if not (root / ".orch").is_dir():
        return []
    svc = RagService(root)
    idx = svc.index
    if not idx.config_path.is_file():
        return []
    cfg = idx.load_config()
    if not cfg.enabled:
        return []
    data = idx._load_index()
    files_meta = data.get("files", {})
    chunks = data.get("chunks", [])
    runs = idx._load_runs()
    gaps = [g for g in idx._load_gaps() if g.status == "open"]
    checks: list[Check] = []

    enabled = [s for s in cfg.sources if s.enabled]
    readable = 0
    for source in enabled:
        if source.kind == "mcp":
            readable += 1
            continue
        try:
            readable += len(idx._collect_files(source, cfg.exclusions))
        except OSError:
            pass
    sources_ok = bool(enabled) and readable > 0
    checks.append(
        Check(
            "rag-sources",
            "RAG sources",
            sources_ok,
            f"{len(enabled)} source(s), {readable} readable file(s)"
            if readable
            else "no readable documents for enabled sources",
            "orch rag index  (or add a folder source with orch rag source add)",
            required=False,
        )
    )
    meta["rag-sources"] = {
        "nameKey": "rag.doctor.check.rag-sources.name",
        "detailKey": "rag.doctor.detail.rag-sources.ok" if sources_ok else "rag.doctor.detail.rag-sources.empty",
        "detailParams": {"sources": len(enabled), "files": readable},
    }

    indexed = len(chunks) > 0
    stale = []
    for rel, meta in files_meta.items():
        if rel.startswith("mcp://"):
            continue
        path = root / rel
        if not path.is_file():
            stale.append(rel)
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            stale.append(rel)
            continue
        from ..domain.rag import file_sha256

        if file_sha256(text) != meta.get("hash"):
            stale.append(rel)
    index_ok = indexed and not stale
    checks.append(
        Check(
            "rag-index",
            "RAG index",
            index_ok,
            f"{len(chunks)} chunk(s) in {len(files_meta)} file(s)"
            + (f"; stale or missing: {len(stale)}" if stale else ""),
            "orch rag sync",
            required=False,
        )
    )
    meta["rag-index"] = {
        "nameKey": "rag.doctor.check.rag-index.name",
        "detailKey": "rag.doctor.detail.rag-index.ok" if index_ok else "rag.doctor.detail.rag-index.stale",
        "detailParams": {"chunks": len(chunks), "files": len(files_meta), "stale": len(stale)},
    }

    bad_runs = [r for r in runs[-20:] if not r.get("ok")]
    ingestion_ok = not bad_runs
    checks.append(
        Check(
            "rag-ingestion",
            "RAG ingestion",
            ingestion_ok,
            "last runs succeeded" if not bad_runs else f"{len(bad_runs)} recent run(s) reported errors",
            "orch rag index",
            required=False,
        )
    )
    meta["rag-ingestion"] = {
        "nameKey": "rag.doctor.check.rag-ingestion.name",
        "detailKey": "rag.doctor.detail.rag-ingestion.ok" if ingestion_ok else "rag.doctor.detail.rag-ingestion.errors",
        "detailParams": {"errors": len(bad_runs)},
    }

    blocked_docs = 0
    for source in enabled:
        if source.kind == "mcp":
            continue
        for rel, path in idx._collect_files(source, cfg.exclusions)[:50]:
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            if scan_sensitive_text(rel, text):
                blocked_docs += 1
    sensitive_ok = blocked_docs == 0
    checks.append(
        Check(
            "rag-sensitive",
            "RAG sensitive data",
            sensitive_ok,
            "no blocked patterns in readable sources"
            if not blocked_docs
            else f"{blocked_docs} document(s) match sensitive-data patterns (not indexed)",
            "remove secrets from sources or add paths to .orch/rag.ignore",
            required=False,
        )
    )
    meta["rag-sensitive"] = {
        "nameKey": "rag.doctor.check.rag-sensitive.name",
        "detailKey": "rag.doctor.detail.rag-sensitive.ok"
        if sensitive_ok
        else "rag.doctor.detail.rag-sensitive.blocked",
        "detailParams": {"documents": blocked_docs},
    }

    gaps_ok = len(gaps) < 25
    checks.append(
        Check(
            "rag-gaps",
            "RAG gaps",
            gaps_ok,
            f"{len(gaps)} open gap(s)" if gaps else "no unresolved gaps",
            "orch rag gaps  (resolve or dismiss in Orch Studio)",
            required=False,
        )
    )
    meta["rag-gaps"] = {
        "nameKey": "rag.doctor.check.rag-gaps.name",
        "detailKey": "rag.doctor.detail.rag-gaps.open" if gaps else "rag.doctor.detail.rag-gaps.none",
        "detailParams": {"gaps": len(gaps)},
    }

    from datetime import datetime

    overdue: list[str] = []
    for source in enabled:
        extra = source.extra or {}
        schedule = str(extra.get("schedule") or "manual")
        if schedule == "manual" or schedule == "on_commit":
            continue
        last_err = str(extra.get("lastError") or "")
        last_at = str(extra.get("lastRunAt") or "")
        if last_err:
            overdue.append(f"{source.id}: last run failed")
            continue
        interval = SCHEDULE_SECONDS.get(schedule, 0)
        if not interval or not last_at:
            overdue.append(f"{source.id}: never synced ({schedule})")
            continue
        try:
            then = datetime.fromisoformat(last_at.replace("Z", "+00:00"))
            now = datetime.fromisoformat(utc_now_iso().replace("Z", "+00:00"))
            if (now - then).total_seconds() > interval * 1.5:
                overdue.append(f"{source.id}: overdue ({schedule})")
        except ValueError:
            overdue.append(f"{source.id}: invalid lastRunAt")
    sql_sources = [s for s in enabled if s.kind == "sql"]
    sql_detail: list[str] = []
    sql_ok = True
    for src in sql_sources:
        env_name = str((src.extra or {}).get("dsnEnv") or "")
        if not env_name:
            sql_ok = False
            sql_detail.append(f"{src.id}: missing dsnEnv")
            continue
        import os

        if not os.environ.get(env_name):
            sql_ok = False
            sql_detail.append(f"{src.id}: env {env_name} not set")
    if sql_sources:
        checks.append(
            Check(
                "rag-sql-env",
                "RAG SQL sources",
                sql_ok,
                "; ".join(sql_detail) if sql_detail else f"{len(sql_sources)} SQL source(s) configured",
                "set the DSN environment variable named in .orch/rag.json (never store secrets in the manifest)",
                required=False,
            )
        )
        meta["rag-sql-env"] = {
            "nameKey": "rag.doctor.check.rag-sql-env.name",
            "detailKey": "rag.doctor.detail.rag-sql-env.ok" if sql_ok else "rag.doctor.detail.rag-sql-env.missing",
            "detailParams": {"sources": len(sql_sources), "issues": len(sql_detail)},
        }
    if overdue:
        checks.append(
            Check(
                "rag-schedule",
                "RAG source schedules",
                False,
                "; ".join(overdue[:6]),
                "orch rag sync",
                required=False,
            )
        )
        meta["rag-schedule"] = {
            "nameKey": "rag.doctor.check.rag-schedule.name",
            "detailKey": "rag.doctor.detail.rag-schedule.overdue",
            "detailParams": {"count": len(overdue)},
        }

    mcp_sources = [s for s in enabled if s.kind == "mcp"]
    if mcp_sources:
        registry = mcp_registry
        mcp_ok = registry is not None
        detail_parts = []
        if registry is None:
            detail_parts.append("MCP registry unavailable")
        else:
            for src in mcp_sources:
                extra = src.extra or {}
                server_name = str(extra.get("mcpServer") or src.path)
                try:
                    registry.server(server_name)
                except Exception:
                    mcp_ok = False
                    detail_parts.append(f"missing server {server_name}")
                    continue
                missing_keys = registry.missing_vars(registry.server(server_name))
                if missing_keys:
                    mcp_ok = False
                    detail_parts.append(f"{server_name}: env {', '.join(missing_keys)} not set")
                tools = [str(t) for t in extra.get("tools") or []]
                try:
                    idx._validate_mcp_tools(registry, server_name, tools)
                except FlowError as error:
                    mcp_ok = False
                    detail_parts.append(str(error))
                last = next((r for r in reversed(runs) if r.get("source_id") == src.id), {})
                if last and not last.get("ok"):
                    mcp_ok = False
                    detail_parts.append(f"{src.id}: last ingestion failed")
        checks.append(
            Check(
                "rag-mcp-sources",
                "RAG MCP sources",
                mcp_ok,
                "; ".join(detail_parts) if detail_parts else f"{len(mcp_sources)} MCP source(s) configured",
                "orch mcp test <name> and orch rag sync",
                required=False,
            )
        )
        meta["rag-mcp-sources"] = {
            "nameKey": "rag.doctor.check.rag-mcp-sources.name",
            "detailKey": "rag.doctor.detail.rag-mcp-sources.ok"
            if mcp_ok
            else "rag.doctor.detail.rag-mcp-sources.issues",
            "detailParams": {"sources": len(mcp_sources), "issues": len(detail_parts)},
        }

    expose = cfg.expose
    if expose.enabled:
        handler = RagMcpHandler(svc)
        tool_names = {t["name"] for t in handler.tools_list()}
        missing_tools = [t for t in RAG_MCP_TOOLS if t not in tool_names]
        expose_ok = not missing_tools
        expose_detail = "tools exposed" if not missing_tools else f"missing tools: {', '.join(missing_tools)}"
        token_set = False
        if expose.transport == "http":
            if mcp_registry is not None:
                token_set = mcp_registry.has_var(expose.token_env)
            expose_ok = expose_ok and token_set
            expose_detail += f"; bearer env {expose.token_env} {'set' if token_set else 'missing'}"
        try:
            probe = self_test(handler)
            if not probe.get("toolsOk"):
                expose_ok = False
        except Exception as error:
            expose_ok = False
            expose_detail += f"; self-test failed: {error}"
        checks.append(
            Check(
                "rag-mcp-expose",
                "RAG MCP expose",
                expose_ok,
                expose_detail,
                "orch mcp serve or enable expose in Orch Studio (MCP)",
                required=False,
            )
        )
        meta["rag-mcp-expose"] = {
            "nameKey": "rag.doctor.check.rag-mcp-expose.name",
            "detailKey": "rag.doctor.detail.rag-mcp-expose.ok"
            if expose_ok
            else "rag.doctor.detail.rag-mcp-expose.issues",
            "detailParams": {"transport": expose.transport, "tokenEnv": expose.token_env, "tokenSet": token_set},
        }

    for deliverable in find_deliverable_roots(root):
        try:
            rel = deliverable.relative_to(root)
            label = str(rel).replace("\\", "/")
        except ValueError:
            label = deliverable.name
        for dc in deliverable_doctor_checks(deliverable):
            checks.append(
                Check(
                    f"rag-deliverable:{label}:{dc.key}",
                    f"RAG deliverable {label}: {dc.name}",
                    dc.ok,
                    dc.detail,
                    dc.fix,
                    required=False,
                )
            )
    return checks


def _api_check(c: Check, meta: dict[str, dict]) -> dict:
    payload = c.to_dict()
    extra = meta.get(c.key)
    if not extra and c.key.startswith("rag-deliverable:"):
        parts = c.key.split(":", 2)
        label = parts[1] if len(parts) > 2 else c.name
        extra = {
            "nameKey": "rag.doctor.check.deliverable.name",
            "detailKey": "rag.doctor.detail.deliverable",
            "detailParams": {"label": label, "detail": c.detail},
        }
    if extra:
        payload.update(extra)
    return payload


def rag_doctor_view(root: Path, mcp_registry: McpRegistry | None = None) -> dict:
    meta: dict[str, dict] = {}
    checks = rag_doctor(root, mcp_registry, meta)
    return {
        "ok": all(c.ok for c in checks),
        "checks": [_api_check(c, meta) for c in checks],
        "pending": sum(1 for c in checks if c.pending),
    }
