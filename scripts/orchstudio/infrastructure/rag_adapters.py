"""First-release RAG source adapters (folder, upload, git, web, sql, webhook, mcp)."""

from __future__ import annotations

import fnmatch
import html
import ipaddress
import json
import os
import re
import socket
import sqlite3
import subprocess
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ..application.errors import FlowError
from ..domain.rag import file_sha256, load_ignore_patterns, path_ignored

if TYPE_CHECKING:
    from ..domain.rag import RagSource
    from .mcp import McpRegistry

FOLDER_EXTENSIONS = {
    ".md",
    ".txt",
    ".csv",
    ".html",
    ".json",
    ".yaml",
    ".yml",
    ".py",
    ".ts",
    ".tsx",
    ".java",
    ".sql",
    ".mdx",
    ".adoc",
}

SCHEDULES = ("manual", "every_15m", "hourly", "daily", "on_commit")

SCHEDULE_SECONDS = {
    "manual": 0,
    "every_15m": 15 * 60,
    "hourly": 3600,
    "daily": 86400,
    "on_commit": 0,
}

_SQL_FORBIDDEN = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|ATTACH)\b",
    re.I,
)
_HTML_TAG = re.compile(r"<[^>]+>")


@dataclass
class RagSourceItem:
    item_id: str
    path: str
    content_hash: str = ""
    deleted: bool = False

    def to_dict(self) -> dict:
        return {
            "item_id": self.item_id,
            "path": self.path,
            "content_hash": self.content_hash,
            "deleted": self.deleted,
        }


@dataclass
class AdapterPermissions:
    read_only: bool = True
    requires_network: bool = False
    requires_env: list[str] = field(default_factory=list)
    notes: str = ""

    def to_dict(self) -> dict:
        return {
            "readOnly": self.read_only,
            "requiresNetwork": self.requires_network,
            "requiresEnv": list(self.requires_env),
            "notes": self.notes,
        }


class SourceAdapter(ABC):
    kind: str

    @abstractmethod
    def list_items(self) -> list[RagSourceItem]:
        """List logical documents for this source."""

    @abstractmethod
    def fetch_content(self, item_id: str) -> str:
        """Load document text for item_id."""

    def detect_changes(self, known_hashes: dict[str, str]) -> list[RagSourceItem]:
        """Return items new, changed, or deleted vs known_hashes (path -> hash)."""
        live: dict[str, str] = {}
        for item in self.list_items():
            if item.deleted:
                continue
            digest = item.content_hash or file_sha256(self.fetch_content(item.item_id))
            live[item.item_id] = digest
        out: list[RagSourceItem] = []
        for item_id, digest in live.items():
            if known_hashes.get(item_id) != digest:
                out.append(RagSourceItem(item_id, item_id, digest))
        for item_id in known_hashes:
            if item_id not in live:
                out.append(RagSourceItem(item_id, item_id, "", deleted=True))
        return out

    @abstractmethod
    def permissions(self) -> AdapterPermissions:
        """Describe access requirements (never includes secret values)."""


def assert_read_only_sql(query: str) -> None:
    q = (query or "").strip()
    if not q:
        raise FlowError("SQL query required")
    if ";" in q.rstrip(";"):
        raise FlowError("multi-statement SQL is not allowed")
    upper = q.upper()
    if not upper.lstrip().startswith("SELECT"):
        raise FlowError("only read-only SELECT queries are allowed")
    if _SQL_FORBIDDEN.search(q):
        raise FlowError("SQL contains forbidden write or DDL keywords")
    if re.search(r"\bPRAGMA\b", q, re.I) and not re.match(r"^\s*PRAGMA\s+table_info\s*\(", q, re.I):
        raise FlowError("only PRAGMA table_info is allowed for sqlite introspection")


def _host_blocked(host: str, *, allow_private: bool = False) -> bool:
    if allow_private:
        return False
    host = (host or "").strip().lower()
    if host in ("localhost", "localhost.localdomain"):
        return True
    try:
        for info in socket.getaddrinfo(host, None):
            addr = info[4][0]
            ip = ipaddress.ip_address(addr)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return True
    except OSError:
        return True
    return False


def safe_fetch_url(url: str, *, allow_private: bool = False, timeout: float = 20.0) -> bytes:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise FlowError("only http and https URLs are allowed")
    if _host_blocked(parsed.hostname or "", allow_private=allow_private):
        raise FlowError("URL host is not allowed (SSRF protection)")
    req = urllib.request.Request(url, headers={"User-Agent": "orch-studio-rag/2.19"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read(5 * 1024 * 1024)
    except urllib.error.URLError as error:
        raise FlowError(f"fetch failed: {error}") from error
    return body


def html_to_text(raw: bytes) -> str:
    text = raw.decode("utf-8", errors="replace")
    text = _HTML_TAG.sub(" ", text)
    return html.unescape(re.sub(r"\s+", " ", text)).strip()


@dataclass
class RagAdapterContext:
    root: Path
    ignore_patterns: list[str]
    mcp_registry: McpRegistry | None = None

    def uploads_dir(self, source_id: str) -> Path:
        d = self.root / ".orch" / "cache" / "rag" / "uploads" / source_id
        d.mkdir(parents=True, exist_ok=True)
        return d

    def webhook_store(self, source_id: str) -> Path:
        d = self.root / ".orch" / "cache" / "rag" / "webhook" / source_id
        d.mkdir(parents=True, exist_ok=True)
        return d


class FolderAdapter(SourceAdapter):
    kind = "folder"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        rel = (source.path or "").strip()
        if not rel:
            raise FlowError("folder source requires path")
        self.base = (ctx.root / rel).resolve()
        if not str(self.base).startswith(str(ctx.root.resolve())):
            raise FlowError("folder source must stay inside the project")

    def _iter_files(self) -> list[tuple[str, Path]]:
        out: list[tuple[str, Path]] = []
        if not self.base.is_dir():
            return out
        for p in sorted(self.base.rglob("*")):
            if not p.is_file() or p.suffix.lower() not in FOLDER_EXTENSIONS:
                continue
            rel = p.relative_to(self.ctx.root).as_posix()
            patterns = list(self.ctx.ignore_patterns) + list(self.source.extra.get("exclusions") or [])
            if path_ignored(rel, patterns):
                continue
            out.append((rel, p))
        return out

    def list_items(self) -> list[RagSourceItem]:
        items: list[RagSourceItem] = []
        for rel, path in self._iter_files():
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            items.append(RagSourceItem(rel, rel, file_sha256(text)))
        return items

    def fetch_content(self, item_id: str) -> str:
        path = (self.ctx.root / item_id).resolve()
        if not str(path).startswith(str(self.ctx.root.resolve())):
            raise FlowError("path outside project")
        return path.read_text(encoding="utf-8", errors="replace")

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(read_only=True, notes="Local folder read")


class UploadAdapter(SourceAdapter):
    kind = "upload"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        self.dir = ctx.uploads_dir(source.id)

    def list_items(self) -> list[RagSourceItem]:
        items: list[RagSourceItem] = []
        for p in sorted(self.dir.iterdir()):
            if not p.is_file():
                continue
            rel = f"upload://{self.source.id}/{p.name}"
            text = p.read_text(encoding="utf-8", errors="replace")
            items.append(RagSourceItem(rel, rel, file_sha256(text)))
        return items

    def fetch_content(self, item_id: str) -> str:
        name = item_id.split("/")[-1]
        path = self.dir / name
        if not path.is_file():
            raise FlowError(f"upload missing: {name}")
        return path.read_text(encoding="utf-8", errors="replace")

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(read_only=True, notes="Manual uploads under .orch/cache/rag/uploads")


class GitAdapter(SourceAdapter):
    kind = "git"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        extra = source.extra or {}
        self.branch = str(extra.get("branch") or "").strip()
        self.path_glob = str(extra.get("pathGlob") or extra.get("path_glob") or "").strip()
        self.repo = ctx.root

    def _git(self, *args: str) -> str:
        cmd = ["git", "-C", str(self.repo), *args]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise FlowError(proc.stderr.strip() or "git command failed")
        return proc.stdout

    def _tracked_files(self) -> list[str]:
        if self.branch:
            out = self._git("ls-tree", "-r", "--name-only", self.branch)
        else:
            out = self._git("ls-files")
        files = [ln.strip() for ln in out.splitlines() if ln.strip()]
        if self.path_glob:
            files = [f for f in files if Path(f).match(self.path_glob) or fnmatch.fnmatch(f, self.path_glob)]
        return [f for f in files if Path(f).suffix.lower() in FOLDER_EXTENSIONS]

    def list_items(self) -> list[RagSourceItem]:
        items: list[RagSourceItem] = []
        for rel in self._tracked_files():
            if path_ignored(rel, self.ctx.ignore_patterns):
                continue
            try:
                if self.branch:
                    text = self._git("show", f"{self.branch}:{rel}")
                else:
                    text = (self.repo / rel).read_text(encoding="utf-8", errors="replace")
            except (OSError, FlowError):
                continue
            items.append(RagSourceItem(rel, rel, file_sha256(text)))
        return items

    def fetch_content(self, item_id: str) -> str:
        if self.branch:
            return self._git("show", f"{self.branch}:{item_id}")
        return (self.repo / item_id).read_text(encoding="utf-8", errors="replace")

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(read_only=True, notes="Read-only git ls-files / git show")


class WebAdapter(SourceAdapter):
    kind = "web"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        extra = source.extra or {}
        self.url = str(extra.get("url") or source.path or "").strip()
        self.allow_private = bool(extra.get("allowPrivate") or extra.get("allow_private"))
        if not self.url:
            raise FlowError("web source requires url")

    def _urls_to_fetch(self) -> list[tuple[str, str]]:
        if self.url.endswith(".xml") or "sitemap" in self.url.lower():
            body = safe_fetch_url(self.url, allow_private=self.allow_private)
            root = ET.fromstring(body)
            locs = []
            for el in root.iter():
                if el.tag.endswith("loc") and el.text:
                    locs.append(el.text.strip())
            return [(u, u) for u in locs[:200]]
        if self.url.endswith(".rss") or self.url.endswith(".atom") or "/feed" in self.url:
            body = safe_fetch_url(self.url, allow_private=self.allow_private)
            root = ET.fromstring(body)
            urls = []
            for el in root.iter():
                if el.tag.endswith("link") and el.text:
                    urls.append(el.text.strip())
            return [(u, u) for u in urls[:100]]
        return [(self.url, self.url)]

    def list_items(self) -> list[RagSourceItem]:
        items: list[RagSourceItem] = []
        for item_id, url in self._urls_to_fetch():
            body = safe_fetch_url(url, allow_private=self.allow_private)
            text = html_to_text(body) if b"<" in body[:500] else body.decode("utf-8", errors="replace")
            path = f"web://{urllib.parse.urlparse(url).netloc}{urllib.parse.urlparse(url).path or '/'}"
            items.append(RagSourceItem(item_id, path, file_sha256(text)))
        return items

    def fetch_content(self, item_id: str) -> str:
        body = safe_fetch_url(item_id, allow_private=self.allow_private)
        return html_to_text(body) if b"<" in body[:500] else body.decode("utf-8", errors="replace")

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(read_only=True, requires_network=True, notes="Public HTTP(S) fetch with SSRF checks")


class SqlAdapter(SourceAdapter):
    kind = "sql"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        extra = source.extra or {}
        self.dsn_env = str(extra.get("dsnEnv") or extra.get("dsn_env") or "").strip()
        self.query = str(extra.get("query") or "").strip()
        if not self.dsn_env:
            raise FlowError("sql source requires dsnEnv (environment variable name only)")
        assert_read_only_sql(self.query)

    def _connect(self) -> sqlite3.Connection:
        dsn = os.environ.get(self.dsn_env, "").strip()
        if not dsn:
            raise FlowError(f"environment variable {self.dsn_env} is not set")
        if dsn.startswith("sqlite:"):
            path = dsn.split(":", 1)[1]
            return sqlite3.connect(path)
        if dsn.endswith(".db") or dsn.endswith(".sqlite") or dsn.endswith(".sqlite3"):
            return sqlite3.connect(dsn)
        raise FlowError("only sqlite DSN via env is supported in v1")

    def list_items(self) -> list[RagSourceItem]:
        text = self.fetch_content("query-result")
        return [RagSourceItem("query-result", f"sql://{self.source.id}", file_sha256(text))]

    def fetch_content(self, item_id: str) -> str:
        assert_read_only_sql(self.query)
        conn = self._connect()
        try:
            cur = conn.execute(self.query)
            rows = cur.fetchall()
            cols = [d[0] for d in (cur.description or [])]
        finally:
            conn.close()
        lines = ["\t".join(str(c) for c in cols)] if cols else []
        for row in rows[:5000]:
            lines.append("\t".join(str(c) for c in row))
        return "\n".join(lines)

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(
            read_only=True,
            requires_env=[self.dsn_env],
            notes="Read-only SELECT; DSN from env var name in config only",
        )


class WebhookAdapter(SourceAdapter):
    kind = "webhook"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        self.manifest_path = ctx.webhook_store(source.id) / "items.json"

    def _load_manifest(self) -> dict[str, dict[str, Any]]:
        if not self.manifest_path.is_file():
            return {}
        return json.loads(self.manifest_path.read_text(encoding="utf-8"))

    def list_items(self) -> list[RagSourceItem]:
        manifest = self._load_manifest()
        out: list[RagSourceItem] = []
        for item_id, meta in manifest.items():
            if meta.get("deleted"):
                out.append(RagSourceItem(item_id, meta.get("path") or item_id, "", deleted=True))
            else:
                out.append(RagSourceItem(item_id, meta.get("path") or item_id, str(meta.get("hash") or "")))
        return out

    def fetch_content(self, item_id: str) -> str:
        manifest = self._load_manifest()
        meta = manifest.get(item_id)
        if not meta or meta.get("deleted"):
            raise FlowError("webhook document missing")
        return str(meta.get("text") or "")

    def permissions(self) -> AdapterPermissions:
        return AdapterPermissions(read_only=True, notes="Push ingestion via POST /rag/ingest")


def _mcp_tool_text(payload: object) -> str:
    if payload is None:
        return ""
    if isinstance(payload, str):
        return payload
    return json.dumps(payload, ensure_ascii=False, indent=2)


class McpAdapter(SourceAdapter):
    kind = "mcp"

    def __init__(self, source: RagSource, ctx: RagAdapterContext):
        self.source = source
        self.ctx = ctx
        if ctx.mcp_registry is None:
            raise FlowError("MCP registry required for mcp sources")

    def list_items(self) -> list[RagSourceItem]:
        extra = self.source.extra or {}
        server_name = str(extra.get("mcpServer") or self.source.path or self.source.name)
        tools = [str(t) for t in extra.get("tools") or []]
        from .mcp import McpProbe

        registry = self.ctx.mcp_registry
        assert registry is not None
        server = registry.server(server_name)
        probe = McpProbe(registry.env(), registry.root)
        tool_args = dict(extra.get("toolArgs") or {})
        items: list[RagSourceItem] = []
        for tool in tools:
            rel = f"mcp://{server_name}/{tool}"
            try:
                payload = probe.call_tool(server, tool, dict(tool_args.get(tool) or tool_args.get("*") or {}))
                text = _mcp_tool_text(payload)
            except Exception:
                continue
            items.append(RagSourceItem(rel, rel, file_sha256(text)))
        return items

    def fetch_content(self, item_id: str) -> str:
        extra = self.source.extra or {}
        server_name = str(extra.get("mcpServer") or self.source.path)
        tool = item_id.split("/")[-1]
        from .mcp import McpProbe

        registry = self.ctx.mcp_registry
        assert registry is not None
        server = registry.server(server_name)
        probe = McpProbe(registry.env(), registry.root)
        tool_args = dict(extra.get("toolArgs") or {})
        payload = probe.call_tool(server, tool, dict(tool_args.get(tool) or tool_args.get("*") or {}))
        return _mcp_tool_text(payload)

    def permissions(self) -> AdapterPermissions:
        extra = self.source.extra or {}
        server = str(extra.get("mcpServer") or self.source.path)
        return AdapterPermissions(read_only=True, notes=f"Read-only MCP tools from {server}")


def adapter_for(source: RagSource, ctx: RagAdapterContext) -> SourceAdapter | None:
    kind = source.kind
    if kind == "internal":
        return None
    mapping: dict[str, type[SourceAdapter]] = {
        "folder": FolderAdapter,
        "upload": UploadAdapter,
        "git": GitAdapter,
        "web": WebAdapter,
        "sql": SqlAdapter,
        "webhook": WebhookAdapter,
        "mcp": McpAdapter,
    }
    cls = mapping.get(kind)
    if cls is None:
        raise FlowError(f"unsupported source kind {kind}")
    return cls(source, ctx)


def save_webhook_items(path: Path, manifest: dict[str, dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_rag_ignore_at(root: Path) -> list[str]:
    ignore_path = root / ".orch" / "rag.ignore"
    if not ignore_path.is_file():
        return []
    return load_ignore_patterns(ignore_path.read_text(encoding="utf-8").splitlines())
