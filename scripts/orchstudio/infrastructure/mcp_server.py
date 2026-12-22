"""Expose project RAG over MCP (JSON-RPC 2025-06-18) via stdio or authenticated HTTP."""

from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import sys
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from .. import VERSION
from ..application.errors import FlowError
from ..domain.rag import RagExposeConfig, RagSearchHit, gap_worthy
from .rag import RagService

PROTOCOL = "2025-06-18"
RAG_MCP_TOOLS = ("search_documents", "ask")
_SLUG = re.compile(r"[^A-Z0-9]+")


def project_slug(root: Path) -> str:
    name = root.name.upper()
    slug = _SLUG.sub("_", name).strip("_")[:48] or "PROJECT"
    return slug


def default_token_env(root: Path) -> str:
    return f"ORCH_MCP_RAG_TOKEN_{project_slug(root)}"


def orch_serve_command(env: dict | None = None) -> list[str]:
    env = env if env is not None else os.environ
    orch = str(env.get("ORCH_BIN") or "")
    if not orch:
        found = shutil.which("orch", path=env.get("PATH"))
        if found:
            return [found, "mcp", "serve"]
        return [sys.executable, "-m", "orchstudio", "mcp", "serve"]
    return [orch, "mcp", "serve"]


@dataclass(frozen=True)
class RagMcpSnippets:
    claude_desktop_stdio: dict
    claude_desktop_http: dict
    claude_code_stdio: dict
    claude_code_http: dict

    def to_dict(self) -> dict:
        return {
            "claudeDesktopStdio": self.claude_desktop_stdio,
            "claudeDesktopHttp": self.claude_desktop_http,
            "claudeCodeStdio": self.claude_code_stdio,
            "claudeCodeHttp": self.claude_code_http,
        }


def build_snippets(root: Path, expose: RagExposeConfig, env: dict | None = None) -> RagMcpSnippets:
    env = env if env is not None else os.environ
    cmd = orch_serve_command(env)
    project = str(root.resolve())
    server_name = f"orch-rag-{project_slug(root).lower()}"
    stdio_entry = {
        "command": cmd[0],
        "args": [*cmd[1:], "--project", project, "--transport", "stdio"],
    }
    if len(cmd) > 1 and cmd[0] == sys.executable:
        stdio_entry = {"command": cmd[0], "args": cmd[1:] + ["--project", project, "--transport", "stdio"]}

    token_ref = f"${{{expose.token_env}}}" if expose.token_env else "${ORCH_MCP_RAG_TOKEN}"
    host = expose.host or "127.0.0.1"
    port = expose.port or 8765
    http_url = f"http://{host}:{port}/mcp"
    http_headers = {"Authorization": f"Bearer {token_ref}"}
    http_entry = {"type": "http", "url": http_url, "headers": http_headers}

    claude_desktop_stdio = {"mcpServers": {server_name: stdio_entry}}
    claude_desktop_http = {"mcpServers": {server_name: http_entry}}
    claude_code_stdio = {"mcpServers": {server_name: stdio_entry}}
    claude_code_http = {"mcpServers": {server_name: http_entry}}
    return RagMcpSnippets(claude_desktop_stdio, claude_desktop_http, claude_code_stdio, claude_code_http)


def rotate_bearer_token(secrets_store, env_name: str) -> str:
    """Store a new token in SecretStore; return it once for the developer to copy."""
    token = secrets.token_urlsafe(32)
    secrets_store.set(env_name, token)
    return token


def _hit_payload(hit: RagSearchHit) -> dict:
    return {
        "path": hit.path,
        "line_start": hit.line_start,
        "line_end": hit.line_end,
        "source_id": hit.source_id,
        "score": hit.score,
        "text": hit.text,
        "chunk_id": hit.chunk_id,
        "title": hit.title,
        "kind": hit.kind,
    }


class RagMcpHandler:
    """In-process MCP tool handler backed by RagService."""

    def __init__(self, svc: RagService):
        self._svc = svc

    def tools_list(self) -> list[dict]:
        return [
            {
                "name": "search_documents",
                "description": "Search the project RAG index with permission filtering and citations.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "question": {"type": "string", "description": "Natural language query"},
                        "limit": {"type": "integer", "default": 5},
                        "user": {"type": "string", "description": "Optional role or access tag for chunk filtering"},
                    },
                    "required": ["question"],
                },
            },
            {
                "name": "ask",
                "description": "Grounded answer from retrieved passages with explicit citations.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "question": {"type": "string"},
                        "limit": {"type": "integer", "default": 5},
                        "user": {"type": "string"},
                    },
                    "required": ["question"],
                },
            },
        ]

    def _access(self, user: str | None) -> set[str] | None:
        if not user:
            return None
        parts = {p.strip() for p in user.replace(",", " ").split() if p.strip()}
        return parts or None

    def call(self, name: str, arguments: dict | None) -> dict:
        args = arguments or {}
        if name == "search_documents":
            return self.search_documents(
                str(args.get("question") or ""),
                limit=int(args.get("limit") or 5),
                user=args.get("user"),
            )
        if name == "ask":
            return self.ask(
                str(args.get("question") or ""),
                limit=int(args.get("limit") or 5),
                user=args.get("user"),
            )
        raise FlowError(f"unknown tool {name}")

    def search_documents(self, question: str, *, limit: int = 5, user: str | None = None) -> dict:
        q = question.strip()
        if not q:
            raise FlowError("question required")
        limit = max(1, min(limit, 50))
        access = self._access(str(user) if user else None)
        hits = self._svc.index.search(q, limit=limit, access=access)
        if gap_worthy(hits):
            self._svc.index.record_gap(q, "mcp_search_miss")
        return {"question": q, "chunks": [_hit_payload(h) for h in hits], "count": len(hits)}

    def ask(self, question: str, *, limit: int = 5, user: str | None = None) -> dict:
        q = question.strip()
        if not q:
            raise FlowError("question required")
        limit = max(1, min(limit, 50))
        access = self._access(str(user) if user else None)
        hits = self._svc.index.search(q, limit=limit, access=access)
        if gap_worthy(hits):
            self._svc.index.record_gap(q, "mcp_ask_miss")
            return {
                "question": q,
                "answer": "The project index has no relevant passage for this question.",
                "grounded": False,
                "citations": [],
            }
        parts = []
        citations = []
        for i, h in enumerate(hits, start=1):
            cite = f"[{i}] {h.path}:{h.line_start}-{h.line_end}"
            citations.append(
                {
                    "index": i,
                    "path": h.path,
                    "line_start": h.line_start,
                    "line_end": h.line_end,
                    "source_id": h.source_id,
                    "score": h.score,
                }
            )
            parts.append(f"{cite}\n{h.text}")
        answer = "Based on the project knowledge index:\n\n" + "\n\n".join(parts)
        return {"question": q, "answer": answer, "grounded": True, "citations": citations}


class McpJsonRpcSession:
    """Minimal MCP server session for one client connection."""

    def __init__(self, handler: RagMcpHandler):
        self._handler = handler
        self._initialized = False

    def handle(self, message: dict) -> dict | None:
        method = str(message.get("method") or "")
        rid = message.get("id")
        if method == "notifications/initialized":
            return None
        if method == "ping":
            if rid is None:
                return None
            return {"jsonrpc": "2.0", "id": rid, "result": {}}
        if method == "initialize":
            if rid is None:
                return None
            self._initialized = True
            return {
                "jsonrpc": "2.0",
                "id": rid,
                "result": {
                    "protocolVersion": PROTOCOL,
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "orch-studio-rag", "version": VERSION},
                },
            }
        if rid is None:
            return None
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": rid, "result": {"tools": self._handler.tools_list()}}
        if method == "tools/call":
            params = message.get("params") or {}
            tool = str(params.get("name") or "")
            try:
                content = self._handler.call(tool, params.get("arguments") or {})
                result = {
                    "content": [{"type": "text", "text": json.dumps(content, ensure_ascii=False)}],
                    "isError": False,
                }
            except FlowError as error:
                result = {
                    "content": [{"type": "text", "text": str(error)}],
                    "isError": True,
                }
            return {"jsonrpc": "2.0", "id": rid, "result": result}
        return {
            "jsonrpc": "2.0",
            "id": rid,
            "error": {"code": -32601, "message": f"Method not found: {method}"},
        }


def process_stdio_line(line: str, session: McpJsonRpcSession) -> str | None:
    line = line.strip()
    if not line:
        return None
    try:
        message = json.loads(line)
    except ValueError:
        return json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
    if not isinstance(message, dict):
        return json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}})
    out = session.handle(message)
    return json.dumps(out) if out is not None else None


def serve_stdio(root: Path) -> int:
    svc = RagService(root)
    svc.ensure_config()
    session = McpJsonRpcSession(RagMcpHandler(svc))
    for line in sys.stdin:
        reply = process_stdio_line(line, session)
        if reply is not None:
            sys.stdout.write(reply + "\n")
            sys.stdout.flush()
    return 0


def _resolve_bearer(env: dict, token_env: str) -> str:
    name = token_env or "ORCH_MCP_RAG_TOKEN"
    return str(env.get(name) or "")


def serve_http(root: Path, *, host: str, port: int, token_env: str, env: dict | None = None) -> int:
    env = dict(env if env is not None else os.environ)
    expected = _resolve_bearer(env, token_env)
    if not expected:
        raise FlowError(f"HTTP MCP requires Bearer token in environment variable {token_env or 'ORCH_MCP_RAG_TOKEN'}")

    svc = RagService(root)
    svc.ensure_config()
    handler_impl = RagMcpHandler(svc)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: Any) -> None:
            return  # never log Authorization headers or tokens

        def _unauthorized(self) -> None:
            self.send_response(401)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(
                json.dumps({"error": "unauthorized"}).encode(),
            )

        def _read_auth(self) -> bool:
            header = self.headers.get("Authorization") or ""
            if not header.startswith("Bearer "):
                return False
            token = header[7:].strip()
            return secrets.compare_digest(token, expected)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path != "/mcp":
                self.send_response(404)
                self.end_headers()
                return
            if not self._read_auth():
                self._unauthorized()
                return
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(length).decode("utf-8", errors="replace") if length else ""
            session = McpJsonRpcSession(handler_impl)
            try:
                message = json.loads(body)
            except ValueError:
                payload = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(json.dumps(payload).encode())
                return
            if not isinstance(message, dict):
                payload = {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid Request"}}
            else:
                out = session.handle(message)
                payload = out if out is not None else {"jsonrpc": "2.0", "id": message.get("id"), "result": {}}
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("MCP-Protocol-Version", PROTOCOL)
            self.end_headers()
            self.wfile.write(json.dumps(payload).encode())

        def do_GET(self) -> None:
            self.send_response(405)
            self.end_headers()

    server = ThreadingHTTPServer((host, port), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


def serve_cli(
    root: Path,
    *,
    transport: str = "stdio",
    host: str = "127.0.0.1",
    port: int = 8765,
    token_env: str = "",
    env: dict | None = None,
) -> int:
    transport = transport if transport in ("stdio", "http") else "stdio"
    if transport == "stdio":
        return serve_stdio(root)
    expose = RagExposeConfig(True, "http", host, port, token_env or default_token_env(root))
    env_map = dict(env if env is not None else os.environ)
    return serve_http(root, host=host, port=port, token_env=expose.token_env, env=env_map)


def self_test(handler: RagMcpHandler, *, user: str | None = None) -> dict:
    """Doctor self-test: list tools and run a trivial search."""
    tools = {t["name"] for t in handler.tools_list()}
    missing = [t for t in RAG_MCP_TOOLS if t not in tools]
    search = handler.search_documents("orch studio", limit=3, user=user)
    return {"toolsOk": not missing, "missingTools": missing, "search": search}
