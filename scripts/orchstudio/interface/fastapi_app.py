"""FastAPI front for orch serve: delegates /api to Studio.get/post; static web and SSE streams."""

from __future__ import annotations

import asyncio
import json
import re
import time
from http import HTTPStatus
from typing import Annotated, Literal
from urllib.parse import quote

from fastapi import FastAPI, Query, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .. import VERSION
from ..infrastructure.live_feed import LiveFeed
from .api_auth import _hosts, authorize, device_cookie_secure, forbidden_body
from .api_dispatch import dispatch_get, dispatch_post, guarded, map_api_error, request_lang
from .device_auth import COOKIE_NAME, SESSION_SECONDS
from .request_context import request_scope
from .schemas_api import (
    AttentionResponse,
    CardListOut,
    CommandPaletteResponse,
    DeviceRevokeBody,
    DevicesListOut,
    JournalOptionsOut,
    JournalPageOut,
    LiveFeedOut,
    LocateResponse,
    McpAddBody,
    McpCatalogOut,
    McpEnableBody,
    McpIconsOut,
    McpListOut,
    McpLoginBody,
    McpPasteBody,
    McpPluginBody,
    McpPluginsOut,
    McpRemoveBody,
    McpSecretBody,
    McpToolBody,
    NotificationsReadBody,
    NotificationsResponse,
    OkResponse,
    PairingClaimBody,
    PairingClaimOut,
    PairingStartBody,
    PairingStartOut,
    PushPreferencesBody,
    PushPreferencesOut,
    PushSubscribeBody,
    PushUnsubscribeBody,
    RagDoctorOut,
    RagDocumentBody,
    RagExposeBody,
    RagExposeOut,
    RagGapBody,
    RagGapsOut,
    RagGlobalScaffoldBody,
    RagIngestBody,
    RagScaffoldBody,
    RagScaffoldOut,
    RagSearchOut,
    RagSourceIn,
    RagStatusOut,
    RelocateBody,
    SessionOut,
    VapidPublicOut,
)
from .server import WEB_DIR, Studio


def _peer(request: Request) -> str | None:
    return request.client.host if request.client else None


def _json_device_cookie(data: dict, status: int, request: Request) -> JSONResponse:
    payload = dict(data)
    token = payload.pop("_deviceToken", None)
    resp = JSONResponse(content=payload, status_code=status, media_type="application/json")
    if token:
        secure = device_cookie_secure(
            peer=_peer(request),
            forwarded_proto=request.headers.get("x-forwarded-proto"),
            scheme=request.url.scheme,
        )
        resp.set_cookie(
            COOKIE_NAME,
            str(token),
            httponly=True,
            max_age=SESSION_SECONDS,
            samesite="lax",
            path="/",
            secure=secure,
        )
    return resp


def _static_types() -> dict[str, str]:
    return {
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".woff2": "font/woff2",
        ".json": "application/json",
        ".ico": "image/x-icon",
        ".webmanifest": "application/manifest+json",
    }


def create_app(studio: Studio) -> FastAPI:
    app = FastAPI(
        title="Orch Studio",
        version=VERSION,
        description="API JSON do orch serve (Orch Studio). Autenticação: header X-Orch-Token.",
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    async def off_loop(call):
        """Runs a Studio call in a worker thread: Studio work is blocking (a terminal read waits for output up to its
        wait seconds), and on the event loop one long poll would stall every other request, terminal input included."""
        return await asyncio.to_thread(guarded, studio, call)

    @app.middleware("http")
    async def enforce_host(request: Request, call_next):
        path = request.url.path.rstrip("/") or "/"
        if request.url.path.startswith("/api/"):
            lang = str(request.headers.get("x-orch-lang") or "").lower()[:2]
            peer = _peer(request)
            forwarded = request.headers.get("x-forwarded-for")
            cookie = request.headers.get("cookie")
            if path == "/api/pairing/claim" and request.method == "POST":
                with request_scope(lang=lang, peer=peer, forwarded=forwarded, cookie=cookie, auth=None):
                    return await call_next(request)
            if path == "/api/push/vapid-public" and request.method == "GET":
                with request_scope(lang=lang, peer=peer, forwarded=forwarded, cookie=cookie, auth=None):
                    return await call_next(request)
            mode = authorize(
                studio,
                method=request.method,
                path=request.url.path,
                host_header=request.headers.get("host", ""),
                peer=peer,
                forwarded=forwarded,
                token_header=request.headers.get("x-orch-token"),
                query_token=request.query_params.get("token"),
                cookie_header=cookie,
            )
            if mode is None:
                return JSONResponse(forbidden_body(), status_code=HTTPStatus.FORBIDDEN)
            with request_scope(lang=lang, peer=peer, forwarded=forwarded, cookie=cookie, auth=mode):
                return await call_next(request)
        if request.headers.get("host", "") not in _hosts(studio):
            return Response("forbidden", status_code=HTTPStatus.FORBIDDEN)
        return await call_next(request)

    @app.get("/api/session", response_model=SessionOut, tags=["studio"])
    async def api_session(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/session", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/attention", response_model=AttentionResponse, tags=["studio"])
    async def api_attention(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/attention", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/notifications", response_model=NotificationsResponse, tags=["studio"])
    async def api_notifications(
        request: Request,
        filter: Literal["all", "unread", "needsYou"] = Query("all", description="Which notifications to list"),
        group: Literal["none", "date", "project"] = Query(
            "none", description="Order by group and return the group totals"
        ),
        cursor: str | None = Query(None, description="nextCursor of the previous page"),
        limit: int = Query(30, ge=1, le=100, description="Page size"),
    ):
        q = {"filter": filter, "group": group, "limit": str(limit)}
        if cursor is not None:
            q["cursor"] = cursor
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/notifications", q))
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/notifications/read", response_model=NotificationsResponse, tags=["studio"])
    async def api_notifications_read(body: NotificationsReadBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(
                studio, "/api/notifications/read", body.model_dump(exclude_none=True), request_lang(studio)
            ),
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/command-palette", response_model=CommandPaletteResponse, tags=["studio"])
    async def api_command_palette(request: Request):
        q = {k: request.query_params.get(k, "") for k in ("q", "pid")}
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/command-palette", q))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/terminals/journal", response_model=JournalPageOut, tags=["terminals"])
    async def api_terminal_journal(
        project: Annotated[list[str], Query(description="Project ids (repeat); empty value = the home folder")] = [],  # noqa: B006
        card: Annotated[list[str], Query(description="Cards as <project>/<card> (repeat)")] = [],  # noqa: B006
        actor: Annotated[list[Literal["developer", "agent"]], Query(description="Who ran it (repeat)")] = [],  # noqa: B006
        terminal: Annotated[str, Query(description="Only the commands of this terminal")] = "",
        q: Annotated[str, Query(max_length=200, description="Text in the command")] = "",
        sort: Literal["recent", "oldest", "duration", "cost"] = "recent",
        limit: Annotated[int, Query(ge=1, le=200)] = 100,
        offset: Annotated[int, Query(ge=0)] = 0,
    ):
        query = {"project": project, "card": card, "actor": list(actor), "terminal": terminal, "q": q, "sort": sort}
        query |= {"limit": str(limit), "offset": str(offset)}
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/terminals/journal", query))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/terminals/journal/options", response_model=JournalOptionsOut, tags=["terminals"])
    async def api_terminal_journal_options(
        project: Annotated[list[str], Query(description="Projects whose cards to list (repeat); none = all")] = [],  # noqa: B006
        actor: Annotated[list[Literal["developer", "agent"]], Query(description="Who ran it (repeat)")] = [],  # noqa: B006
        q: Annotated[str, Query(max_length=200, description="Text in the command")] = "",
    ):
        query = {"project": project, "actor": list(actor), "q": q}
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/terminals/journal/options", query))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/locate", response_model=LocateResponse, tags=["projects"])
    async def api_locate(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/locate", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/projects/{pid}/relocate", tags=["projects"])
    async def api_relocate(pid: str, body: RelocateBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/relocate", body.model_dump(), request_lang(studio)),
        )
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/projects/{pid}/cards",
        response_model=CardListOut,
        tags=["cards"],
        summary="One page of the cards of a project, filtered, searched, sorted and counted",
    )
    async def api_cards(
        pid: str,
        request: Request,
        q: Annotated[str, Query(description="Text in the card id or title")] = "",
        status: Annotated[str, Query(description="Comma separated: you, bad, agent, ok, idle")] = "",
        type: Annotated[str, Query(description="Comma separated: feature, bug, hotfix")] = "",
        owner: Annotated[str, Query(description="Comma separated e-mails of the people who created the cards")] = "",
        scope: Annotated[str, Query(description="mine (created by the current developer) or all")] = "all",
        group: Annotated[str, Query(description="Grouping of the board columns: state or type")] = "state",
        column: Annotated[str, Query(description="Only the cards of this column of the grouping")] = "",
        sort: Annotated[str, Query(description="id, title, updated or cost")] = "id",
        order: Annotated[str, Query(description="asc or desc")] = "asc",
        page: Annotated[str, Query(description="1-based page number")] = "1",
        pageSize: Annotated[str, Query(description="Cards per page, 1 to 200")] = "30",
    ):
        params = {
            "q": q,
            "status": status,
            "type": type,
            "owner": owner,
            "scope": scope,
            "group": group,
            "column": column,
            "sort": sort,
            "order": order,
            "page": page,
            "pageSize": pageSize,
        }
        status_code, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/cards", params))
        return JSONResponse(content=data, status_code=status_code)

    @app.get("/api/mcp", response_model=McpListOut, tags=["mcp"], summary="The developer's own MCP servers")
    async def api_machine_mcp(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/mcp", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/mcp/catalog", response_model=McpCatalogOut, tags=["mcp"], summary="Known MCP servers")
    async def api_machine_mcp_catalog(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/mcp/catalog", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/mcp/catalog/icons", response_model=McpIconsOut, tags=["mcp"], summary="Logos of catalog services")
    async def api_mcp_catalog_icons(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/mcp/catalog/icons", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/mcp",
        response_model=McpListOut,
        tags=["mcp"],
        summary="Add an MCP server for the developer (all projects)",
    )
    async def api_machine_mcp_add(body: McpAddBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/mcp", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/mcp/{name}/test",
        response_model=McpListOut,
        tags=["mcp"],
        summary="Test one of the developer's MCP servers",
    )
    async def api_machine_mcp_test(name: str, request: Request):
        path = f"/api/mcp/{quote(name, safe='')}/test"
        status, data = await off_loop(lambda: dispatch_post(studio, path, {}, request_lang(studio)))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/mcp/{name}/remove",
        response_model=McpListOut,
        tags=["mcp"],
        summary="Remove one of the developer's MCP servers",
    )
    async def api_machine_mcp_remove(name: str, request: Request, body: McpRemoveBody | None = None):
        path = f"/api/mcp/{quote(name, safe='')}/remove"
        status, data = await off_loop(
            lambda: dispatch_post(studio, path, (body or McpRemoveBody()).model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/mcp", response_model=McpListOut, tags=["mcp"], summary="MCP servers of a project")
    async def api_mcp(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/mcp", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/mcp/catalog", response_model=McpCatalogOut, tags=["mcp"], summary="Known MCP servers")
    async def api_mcp_catalog(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/mcp/catalog", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/projects/{pid}/mcp", response_model=McpListOut, tags=["mcp"], summary="Add an MCP server")
    async def api_mcp_add(pid: str, body: McpAddBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/mcp", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/mcp/{name}/test", response_model=McpListOut, tags=["mcp"], summary="Test an MCP server"
    )
    async def api_mcp_test(pid: str, name: str, request: Request):
        path = f"/api/projects/{pid}/mcp/{quote(name, safe='')}/test"
        status, data = await off_loop(lambda: dispatch_post(studio, path, {}, request_lang(studio)))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/mcp/{name}/enable",
        response_model=McpListOut,
        tags=["mcp"],
        summary="Turn an MCP server on or off for the project's agents",
    )
    async def api_mcp_enable(pid: str, name: str, body: McpEnableBody, request: Request):
        path = f"/api/projects/{pid}/mcp/{quote(name, safe='')}/enable"
        status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/mcp/{name}/tool",
        response_model=McpListOut,
        tags=["mcp"],
        summary="Allow or block one tool for the project's agents",
    )
    async def api_mcp_tool(pid: str, name: str, body: McpToolBody, request: Request):
        path = f"/api/projects/{pid}/mcp/{quote(name, safe='')}/tool"
        status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/mcp/{name}/remove", response_model=McpListOut, tags=["mcp"], summary="Remove an MCP server"
    )
    async def api_mcp_remove(pid: str, name: str, request: Request, body: McpRemoveBody | None = None):
        path = f"/api/projects/{pid}/mcp/{quote(name, safe='')}/remove"
        status, data = await off_loop(
            lambda: dispatch_post(studio, path, (body or McpRemoveBody()).model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/rag", response_model=RagStatusOut, tags=["rag"], summary="RAG index status")
    async def api_rag_status(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/rag", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/enable", response_model=RagStatusOut, tags=["rag"], summary="Enable internal RAG"
    )
    async def api_rag_enable(pid: str, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/enable", {}, request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/disable", response_model=RagStatusOut, tags=["rag"], summary="Disable internal RAG"
    )
    async def api_rag_disable(pid: str, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/disable", {}, request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/rag/scaffold", response_model=RagScaffoldOut, tags=["rag"], summary="Scaffold a deliverable RAG project"
    )
    async def api_rag_global_scaffold(body: RagGlobalScaffoldBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/rag/scaffold", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/projects/{pid}/rag/index", response_model=RagStatusOut, tags=["rag"], summary="Full RAG reindex")
    async def api_rag_index(pid: str, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/index", {}, request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/projects/{pid}/rag/sync", response_model=RagStatusOut, tags=["rag"], summary="Incremental RAG sync")
    async def api_rag_sync(pid: str, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/sync", {}, request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/projects/{pid}/rag/search", response_model=RagSearchOut, tags=["rag"], summary="Search the RAG index"
    )
    async def api_rag_search(pid: str, request: Request, q: str = "", limit: int = 10):
        status, data = await off_loop(
            lambda: dispatch_get(studio, f"/api/projects/{pid}/rag/search", {"q": q, "limit": str(limit)})
        )
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/projects/{pid}/rag/sources", response_model=RagStatusOut, tags=["rag"], summary="Configured RAG sources"
    )
    async def api_rag_sources(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/rag/sources", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post("/api/projects/{pid}/rag/sources", response_model=RagStatusOut, tags=["rag"], summary="Add a RAG source")
    async def api_rag_sources_add(pid: str, body: RagSourceIn, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/sources", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/documents",
        response_model=RagStatusOut,
        tags=["rag"],
        summary="Upload a document into the RAG index",
    )
    async def api_rag_documents(pid: str, body: RagDocumentBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/documents", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/ingest",
        response_model=RagStatusOut,
        tags=["rag"],
        summary="Webhook change notification for a RAG source",
    )
    async def api_rag_ingest(pid: str, body: RagIngestBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/ingest", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/rag/gaps", response_model=RagGapsOut, tags=["rag"], summary="RAG gaps")
    async def api_rag_gaps(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/rag/gaps", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/gaps", response_model=RagGapsOut, tags=["rag"], summary="Record or resolve a gap"
    )
    async def api_rag_gaps_post(pid: str, body: RagGapBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/gaps", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/rag/doctor", response_model=RagDoctorOut, tags=["rag"], summary="RAG doctor checks")
    async def api_rag_doctor(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/rag/doctor", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/projects/{pid}/rag/expose",
        response_model=RagExposeOut,
        tags=["rag"],
        summary="RAG MCP expose status and client snippets",
    )
    async def api_rag_expose_get(pid: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/rag/expose", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/expose",
        response_model=RagExposeOut,
        tags=["rag"],
        summary="Enable or configure RAG MCP expose",
    )
    async def api_rag_expose_post(pid: str, body: RagExposeBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/expose", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/projects/{pid}/rag/scaffold",
        response_model=RagScaffoldOut,
        tags=["rag"],
        summary="Scaffold a deliverable RAG service project",
    )
    async def api_rag_scaffold(pid: str, body: RagScaffoldBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, f"/api/projects/{pid}/rag/scaffold", body.model_dump(), request_lang(studio))
        )
        return JSONResponse(content=data, status_code=status)

    # ---------------------------------------------------------------- MCP: registry search and sign-in, both scopes
    def _mcp_extra(prefix: str, scope: str) -> None:
        def base(request: Request) -> str:
            return prefix.replace("{pid}", str(request.path_params.get("pid") or ""))

        @app.get(f"{prefix}/registry", response_model=McpCatalogOut, tags=["mcp"],
                 summary=f"Search the official MCP registry ({scope})", name=f"mcp_registry_{scope}")  # fmt: skip
        async def registry(request: Request, q: str = "", cursor: str = ""):
            status, data = await off_loop(
                lambda: dispatch_get(studio, f"{base(request)}/registry", {"q": q, "cursor": cursor})
            )
            return JSONResponse(content=data, status_code=status)

        @app.get(f"{prefix}/{{name}}/login", response_model=McpListOut, tags=["mcp"],
                 summary=f"State of a sign-in ({scope})", name=f"mcp_login_state_{scope}")  # fmt: skip
        async def login_state(name: str, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/login"
            status, data = await off_loop(lambda: dispatch_get(studio, path, {}))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/{{name}}/login", response_model=McpListOut, tags=["mcp"],
                  summary=f"Sign in through Claude Code ({scope})", name=f"mcp_login_{scope}")  # fmt: skip
        async def login(name: str, body: McpLoginBody, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/login"
            status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/{{name}}/login/paste", response_model=McpListOut, tags=["mcp"],
                  summary=f"Finish a sign-in made on another computer ({scope})", name=f"mcp_login_paste_{scope}")  # fmt: skip
        async def login_paste(name: str, body: McpPasteBody, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/login/paste"
            status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/{{name}}/login/cancel", response_model=McpListOut, tags=["mcp"],
                  summary=f"Cancel a sign-in ({scope})", name=f"mcp_login_cancel_{scope}")  # fmt: skip
        async def login_cancel(name: str, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/login/cancel"
            status, data = await off_loop(lambda: dispatch_post(studio, path, {}, request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

        @app.get(f"{prefix}/plugins", response_model=McpPluginsOut, tags=["mcp"],
                 summary=f"Claude Code plugins that bring MCP servers ({scope})", name=f"mcp_plugins_{scope}")  # fmt: skip
        async def plugins(request: Request, q: str = "", all: str = ""):
            path = f"{base(request)}/plugins"
            status, data = await off_loop(lambda: dispatch_get(studio, path, {"q": q, "all": all}))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/plugins/{{action}}", response_model=McpListOut, tags=["mcp"],
                  summary=f"Install or remove a plugin, or add a marketplace, through Claude Code ({scope})",
                  name=f"mcp_plugin_action_{scope}")  # fmt: skip
        async def plugin_action(action: Literal["install", "uninstall", "marketplace"], body: McpPluginBody,
                                request: Request):  # fmt: skip
            path = f"{base(request)}/plugins/{action}"
            status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/{{name}}/secret", response_model=McpListOut, tags=["mcp"],
                  summary=f"Keep a key a server reads in the system keychain, then test it ({scope})",
                  name=f"mcp_secret_{scope}")  # fmt: skip
        async def secret(name: str, body: McpSecretBody, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/secret"
            status, data = await off_loop(lambda: dispatch_post(studio, path, body.model_dump(), request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

        @app.post(f"{prefix}/{{name}}/signout", response_model=McpListOut, tags=["mcp"],
                  summary=f"Sign out of a server Orch Studio signed in to, revoking its token when the service can "
                          f"({scope})", name=f"mcp_signout_{scope}")  # fmt: skip
        async def signout(name: str, request: Request):
            path = f"{base(request)}/{quote(name, safe='')}/signout"
            status, data = await off_loop(lambda: dispatch_post(studio, path, {}, request_lang(studio)))
            return JSONResponse(content=data, status_code=status)

    _mcp_extra("/api/mcp", "machine")
    _mcp_extra("/api/projects/{pid}/mcp", "project")

    @app.get("/api/projects/{pid}/cards/{card}/live", response_model=LiveFeedOut, tags=["cards"])
    async def api_card_live(pid: str, card: str, request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/projects/{pid}/cards/{card}/live", {}))
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/projects/{pid}/stream")
    async def project_stream(pid: str, request: Request):
        card = request.query_params.get("card")
        try:
            c = studio.container(pid)
            if card:
                studio.card_id(card)
        except Exception as error:
            status, payload = map_api_error(error)
            return JSONResponse(payload, status_code=status)

        feed = LiveFeed(c.config.root, c.config.cards_dir, card)

        async def events():
            last_ping = time.time()
            yield b"retry: 2000\n\n"
            while True:
                if await request.is_disconnected():
                    break
                for item in feed.poll():
                    line = f"event: {item['kind']}\ndata: {json.dumps(item, ensure_ascii=False)}\n\n"
                    yield line.encode()
                if time.time() - last_ping > 15:
                    yield b": ping\n\n"
                    last_ping = time.time()
                await asyncio.sleep(0.5)

        return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @app.post(
        "/api/pairing/start",
        response_model=PairingStartOut,
        tags=["devices"],
        summary="Start device pairing (local session only)",
    )
    async def api_pairing_start(body: PairingStartBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(
                studio, "/api/pairing/start", body.model_dump(exclude_none=True), request_lang(studio)
            ),
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/pairing/claim",
        response_model=PairingClaimOut,
        tags=["devices"],
        summary="Claim pairing with code (sets device session cookie)",
        responses={
            200: {
                "description": "Pairing succeeded; response sets HttpOnly `orch_device` cookie for remote API access",
            }
        },
    )
    async def api_pairing_claim(body: PairingClaimBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/pairing/claim", body.model_dump(), request_lang(studio))
        )
        if isinstance(data, dict) and "_deviceToken" in data:
            return _json_device_cookie(data, status, request)
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/devices",
        response_model=DevicesListOut,
        tags=["devices"],
        summary="List paired devices",
    )
    async def api_devices_list(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/devices", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/devices/revoke",
        response_model=OkResponse,
        tags=["devices"],
        summary="Revoke a paired device",
    )
    async def api_devices_revoke(body: DeviceRevokeBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/devices/revoke", body.model_dump(), request_lang(studio)),
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/devices/sign-out",
        response_model=OkResponse,
        tags=["devices"],
        summary="Sign out this paired device (revokes its session and clears the device cookie)",
    )
    async def api_devices_sign_out(request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/devices/sign-out", {}, request_lang(studio)),
        )
        resp = JSONResponse(content=data, status_code=status)
        if status == 200 and COOKIE_NAME in request.cookies:
            secure = device_cookie_secure(
                peer=_peer(request),
                forwarded_proto=request.headers.get("x-forwarded-proto"),
                scheme=request.url.scheme,
            )
            resp.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=secure)
        return resp

    @app.get(
        "/api/push/vapid-public",
        response_model=VapidPublicOut,
        tags=["push"],
        summary="VAPID public key (no auth)",
    )
    async def api_push_vapid_public(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/push/vapid-public", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/push/subscribe",
        response_model=OkResponse,
        tags=["push"],
        summary="Register Web Push subscription for current device",
    )
    async def api_push_subscribe(body: PushSubscribeBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/push/subscribe", body.model_dump(), request_lang(studio)),
        )
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/push/unsubscribe",
        response_model=OkResponse,
        tags=["push"],
        summary="Remove Web Push subscription for current device",
    )
    async def api_push_unsubscribe(body: PushUnsubscribeBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(studio, "/api/push/unsubscribe", body.model_dump(), request_lang(studio)),
        )
        return JSONResponse(content=data, status_code=status)

    @app.get(
        "/api/push/preferences",
        response_model=PushPreferencesOut,
        tags=["push"],
        summary="Push notification preferences for the current device",
    )
    async def api_push_preferences_get(request: Request):
        status, data = await off_loop(lambda: dispatch_get(studio, "/api/push/preferences", {}))
        return JSONResponse(content=data, status_code=status)

    @app.post(
        "/api/push/preferences",
        response_model=PushPreferencesOut,
        tags=["push"],
        summary="Update push notification preferences for the current device",
    )
    async def api_push_preferences_post(body: PushPreferencesBody, request: Request):
        status, data = await off_loop(
            lambda: dispatch_post(
                studio, "/api/push/preferences", body.model_dump(exclude_none=True), request_lang(studio)
            ),
        )
        return JSONResponse(content=data, status_code=status)

    @app.get("/api/{path:path}")
    async def api_get(path: str, request: Request):
        if re.fullmatch(r"projects/[^/]+/stream", path):
            raise StarletteHTTPException(HTTPStatus.NOT_FOUND)
        query = {k: request.query_params[k] for k in request.query_params}
        status, data = await off_loop(lambda: dispatch_get(studio, f"/api/{path}", query))
        return JSONResponse(content=data, status_code=status, media_type="application/json")

    @app.post("/api/{path:path}")
    async def api_post(path: str, request: Request):
        length = min(int(request.headers.get("content-length") or 0), 30_000_000)
        raw = await request.body()
        if length and len(raw) > length:
            raw = raw[:length]
        try:
            body = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return JSONResponse({"error": "invalid JSON"}, status_code=HTTPStatus.BAD_REQUEST)
        status, data = await off_loop(
            lambda: dispatch_post(
                studio,
                f"/api/{path}",
                body if isinstance(body, dict) else {},
                request_lang(studio),
            ),
        )
        if isinstance(data, dict) and "_deviceToken" in data:
            return _json_device_cookie(data, status, request)
        return JSONResponse(content=data, status_code=status, media_type="application/json")

    @app.get("/{full_path:path}")
    async def static_or_index(full_path: str, request: Request):
        from .web_cache import web_file_etag, web_path_cache_control

        path = "/" + full_path
        if path in ("", "/") or "." not in path.rsplit("/", 1)[-1]:
            html = studio.index_html()
            return HTMLResponse(
                html,
                headers={
                    "Cache-Control": "no-cache",
                    "Content-Security-Policy": (
                        "default-src 'self'; img-src 'self' data:; "
                        "style-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'self'; worker-src 'self'"
                    ),
                },
            )
        target = (WEB_DIR / path.lstrip("/")).resolve()
        if WEB_DIR.resolve() not in target.parents or not target.is_file():
            return Response("not found", status_code=HTTPStatus.NOT_FOUND)
        headers = dict(web_path_cache_control(path) or {})
        if headers.get("Cache-Control") == "no-cache":
            etag = web_file_etag(target)
            if request.headers.get("if-none-match") == etag:
                return Response(status_code=HTTPStatus.NOT_MODIFIED, headers={**headers, "ETag": etag})
            headers["ETag"] = etag
        content = target.read_bytes()
        resp = Response(
            content, media_type=_static_types().get(target.suffix, "application/octet-stream"), headers=headers
        )
        return resp

    return app
