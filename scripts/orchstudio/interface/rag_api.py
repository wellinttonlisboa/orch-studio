"""Typed views for project RAG API routes."""

from __future__ import annotations

from pathlib import Path

from ..application.errors import FlowError
from ..domain.rag import RagScaffoldOptions
from ..infrastructure.mcp_server import build_snippets
from ..infrastructure.rag import RagService
from ..infrastructure.rag_doctor import rag_doctor_view
from ..infrastructure.rag_scaffold import (
    deliverable_doctor_checks,
    deliverable_mcp_snippets,
    scaffold_rag_project,
)


def _svc(root: Path) -> RagService:
    return RagService(root)


def rag_status_view(root: Path, mcp_registry=None) -> dict:
    svc = _svc(root)
    svc.ensure_config()
    status = svc.index.status()
    status["doctor"] = rag_doctor_view(root, mcp_registry)
    status["indexedPaths"] = svc.index.indexed_paths()[:200]
    return status


def rag_search_view(root: Path, query: str, limit: int = 10) -> dict:
    q = (query or "").strip()
    if not q:
        raise FlowError("query required")
    svc = _svc(root)
    hits = svc.index.search(q, limit=max(1, min(limit, 50)))
    return {"query": q, "hits": [h.to_dict() for h in hits]}


def rag_index_view(root: Path, mcp_registry=None) -> dict:
    svc = _svc(root)
    runs = svc.index_all(mcp_registry)
    return {"runs": [r.to_dict() for r in runs], **svc.index.status()}


def rag_sync_view(root: Path, mcp_registry=None) -> dict:
    svc = _svc(root)
    runs = svc.sync_all(mcp_registry)
    return {"runs": [r.to_dict() for r in runs], **svc.index.status()}


def rag_sources_view(root: Path) -> dict:
    svc = _svc(root)
    svc.ensure_config()
    return {"sources": svc.index.snapshot_sources(), **svc.index.status()}


def rag_add_source_view(root: Path, body: dict, mcp_registry=None) -> dict:
    svc = _svc(root)
    src = svc.index.add_source(body, mcp_registry=mcp_registry)
    return {"added": src.to_dict(), **svc.index.status()}


def rag_gaps_view(root: Path) -> dict:
    svc = _svc(root)
    return {"gaps": svc.index.snapshot_gaps()}


def rag_gap_action_view(root: Path, body: dict) -> dict:
    svc = _svc(root)
    if body.get("query"):
        gap = svc.index.record_gap(str(body["query"]), str(body.get("reason") or "manual"))
        return {"gap": gap.to_dict(), "gaps": svc.index.snapshot_gaps()}
    gap_id = str(body.get("id") or "")
    if not gap_id:
        raise FlowError("id or query required")
    status = str(body.get("status") or "resolved")
    gap = svc.index.resolve_gap(gap_id, status=status, note=str(body.get("note") or ""))
    return {"gap": gap.to_dict(), "gaps": svc.index.snapshot_gaps()}


def rag_doctor_route_view(root: Path, mcp_registry=None) -> dict:
    return rag_doctor_view(root, mcp_registry)


def rag_expose_get_view(root: Path, mcp_registry=None, env: dict | None = None) -> dict:
    svc = _svc(root)
    cfg = svc.ensure_config()
    expose = cfg.expose
    secrets = mcp_registry._secrets if mcp_registry is not None else None
    token_stored = False
    token_set = False
    if expose.token_env and mcp_registry is not None:
        token_stored = secrets is not None and expose.token_env in (secrets.names() if secrets else [])
        token_set = mcp_registry.has_var(expose.token_env)
    snippets = build_snippets(root, expose, env if env is not None else (mcp_registry.environ if mcp_registry else {}))
    doctor_check = None
    for ch in rag_doctor_view(root, mcp_registry).get("checks", []):
        if ch.get("key") == "rag-mcp-expose":
            doctor_check = ch
            break
    return {
        "expose": expose.to_dict(),
        "tokenEnv": expose.token_env,
        "tokenStored": token_stored,
        "tokenSet": token_set,
        "snippets": snippets.to_dict(),
        "doctorCheck": doctor_check,
    }


def _parse_scaffold_body(body: dict) -> RagScaffoldOptions:
    sources_raw = body.get("sources") or body.get("source") or ["folder"]
    if isinstance(sources_raw, str):
        sources = [s.strip() for s in sources_raw.split(",") if s.strip()]
    else:
        sources = [str(s).strip() for s in sources_raw if str(s).strip()]
    if not sources:
        sources = ["folder"]
    expose = body.get("expose_mcp")
    if expose is None:
        expose = body.get("exposeMcp", True)
    return RagScaffoldOptions(
        lang=str(body.get("lang") or "python"),
        engine=str(body.get("engine") or "plain"),
        embeddings=str(body.get("embeddings") or "voyage"),
        sources=sources,
        expose_mcp=bool(expose),
        reranker=bool(body.get("reranker", False)),
        target=str(body.get("target") or "rag-service"),
    )


def rag_scaffold_view(root: Path, body: dict, container=None) -> dict:
    opts = _parse_scaffold_body(body)
    result = scaffold_rag_project(root, opts)
    deliverable_root = (root / result.target_path).resolve()
    doctor_checks = deliverable_doctor_checks(deliverable_root)
    if result.expose_mcp:
        snippets = deliverable_mcp_snippets(result.lang, result.target)
    else:
        snippets = {
            "claudeDesktopStdio": {},
            "claudeDesktopHttp": {},
            "claudeCodeStdio": {},
            "claudeCodeHttp": {},
        }

    card_id: str | None = None
    create_card = bool(body.get("create_card") or body.get("createCard"))
    if create_card and container is not None:
        import time

        from ..application.errors import FlowError

        card = f"RAG-{int(time.time())}"
        title = f"Deliver RAG ({result.lang}/{result.engine}/{result.embeddings})"
        description = (
            f"Standalone RAG deliverable generated at `{result.target_path}` "
            f"({len(result.files)} files). Embeddings: {result.embeddings}. "
            f"MCP exposed: {result.expose_mcp}."
        )
        try:
            container.create_task().execute(card, title, "feature", description=description)
            card_id = card
        except FlowError:
            card_id = None

    return {
        **result.to_dict(),
        "snippets": snippets,
        "doctor": {
            "ok": all(c.ok for c in doctor_checks),
            "checks": [c.to_dict() for c in doctor_checks],
        },
        "cardId": card_id,
    }


def rag_document_upload_view(root: Path, body: dict, mcp_registry=None) -> dict:
    svc = _svc(root)
    svc.ensure_config()
    filename = str(body.get("filename") or body.get("name") or "document.txt")
    text = str(body.get("text") or body.get("content") or "")
    if not text.strip():
        raise FlowError("text required")
    source_id = str(body.get("source_id") or body.get("sourceId") or "")
    access_raw = body.get("accessList") or body.get("access") or []
    if isinstance(access_raw, str):
        access_raw = [a.strip() for a in access_raw.split(",") if a.strip()]
    run = svc.index.save_upload_document(
        filename,
        text,
        source_id=source_id or None,
        access_list=[str(a) for a in access_raw],
        mcp_registry=mcp_registry,
    )
    return {"run": run.to_dict(), **svc.index.status()}


def rag_ingest_webhook_view(root: Path, body: dict, mcp_registry=None) -> dict:
    svc = _svc(root)
    source_id = str(body.get("source_id") or body.get("sourceId") or "")
    if not source_id:
        raise FlowError("source_id required")
    run = svc.index.apply_webhook_ingest(source_id, body, mcp_registry=mcp_registry)
    return {"run": run.to_dict(), **svc.index.status()}


def rag_expose_post_view(
    root: Path, body: dict, secrets_store=None, mcp_registry=None, env: dict | None = None
) -> dict:
    svc = _svc(root)
    svc.ensure_config()
    expose, one_time = svc.index.update_expose(body, secrets_store)
    view = rag_expose_get_view(root, mcp_registry, env)
    if one_time:
        view["rotatedToken"] = one_time
    return view
