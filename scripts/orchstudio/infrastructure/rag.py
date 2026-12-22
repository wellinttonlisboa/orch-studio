"""Per-project RAG index under .orch/cache/rag/ and config in .orch/rag.json."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import TYPE_CHECKING

from ..application.errors import FlowError, NotFound
from ..domain.rag import (
    MAX_RAG_UPLOAD_BYTES,
    SCHEDULES,
    SEARCH_MODES,
    RagChunk,
    RagConfig,
    RagExposeConfig,
    RagGap,
    RagIngestionRun,
    RagSearchHit,
    RagSource,
    bm25_search,
    chunk_id_for,
    chunk_text,
    file_sha256,
    gap_worthy,
    load_ignore_patterns,
    path_ignored,
    prepare_rag_document_text,
    scan_sensitive_text,
)
from .rag_adapters import (
    FOLDER_EXTENSIONS,
    RagAdapterContext,
    WebhookAdapter,
    adapter_for,
    save_webhook_items,
)

if TYPE_CHECKING:
    from .mcp import McpRegistry
from ..domain.timeutil import utc_now_iso
from .knowledge import FileKnowledgeBase

INDEX_VERSION = 1
DEFAULT_INTERNAL_SOURCES = (
    ("internal-adrs", "internal", "ADRs", "docs/adr"),
    ("internal-rules", "internal", "Rules", ".claude/rules"),
    ("internal-memories", "internal", "Memories", ".claude/rules/project-memory.md"),
    ("internal-docs", "internal", "Docs and specs", "docs"),
    ("internal-cards", "internal", "Cards", "specs"),
)


class RagIndex:
    def __init__(self, root: Path):
        self.root = root
        self.orch = root / ".orch"
        self.cache = self.orch / "cache" / "rag"
        self.config_path = self.orch / "rag.json"
        self.ignore_path = self.orch / "rag.ignore"
        self.index_path = self.cache / "index.json"
        self.runs_path = self.cache / "runs.json"
        self.gaps_path = self.cache / "gaps.json"
        self.kb = FileKnowledgeBase(root)

    def _ensure_dirs(self) -> None:
        self.cache.mkdir(parents=True, exist_ok=True)

    def ignore_patterns(self) -> list[str]:
        if not self.ignore_path.is_file():
            return []
        return load_ignore_patterns(self.ignore_path.read_text(encoding="utf-8").splitlines())

    def default_sources(self) -> list[RagSource]:
        return [RagSource(sid, kind, name, True, path) for sid, kind, name, path in DEFAULT_INTERNAL_SOURCES]

    def load_config(self) -> RagConfig:
        if not self.config_path.is_file():
            return RagConfig(enabled=False, sources=self.default_sources(), exclusions=self.ignore_patterns())
        data = json.loads(self.config_path.read_text(encoding="utf-8"))
        sources = [RagSource(**s) for s in data.get("sources", [])]
        if not sources:
            sources = self.default_sources()
        mode = str(data.get("searchMode") or "local")
        if mode not in SEARCH_MODES:
            mode = "local"
        expose = RagExposeConfig.from_dict(data.get("expose"))
        if not expose.token_env:
            from .mcp_server import default_token_env

            expose = RagExposeConfig(
                expose.enabled,
                expose.transport,
                expose.host,
                expose.port,
                default_token_env(self.root),
            )
        return RagConfig(
            enabled=bool(data.get("enabled")),
            search_mode=mode,
            embeddings_provider=str(data.get("embeddingsProvider") or ""),
            reranker_enabled=bool(data.get("rerankerEnabled")),
            sources=sources,
            exclusions=data.get("exclusions") or self.ignore_patterns(),
            expose=expose,
        )

    def _require_enabled(self) -> RagConfig:
        cfg = self.load_config()
        if not cfg.enabled:
            raise FlowError("internal RAG is disabled; run orch rag enable")
        return cfg

    def set_internal_enabled(self, enabled: bool) -> RagConfig:
        cfg = self.load_config()
        if enabled:
            if not cfg.sources:
                cfg.sources = self.default_sources()
            cfg.enabled = True
        else:
            cfg.enabled = False
        self.save_config(cfg)
        return cfg

    def save_config(self, cfg: RagConfig) -> None:
        self.orch.mkdir(parents=True, exist_ok=True)
        payload = cfg.to_dict()
        payload["version"] = INDEX_VERSION
        self.config_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def _load_index(self) -> dict:
        if not self.index_path.is_file():
            return {"version": INDEX_VERSION, "updated_at": "", "files": {}, "chunks": []}
        return json.loads(self.index_path.read_text(encoding="utf-8"))

    def _save_index(self, data: dict) -> None:
        self._ensure_dirs()
        data["version"] = INDEX_VERSION
        self.index_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def _load_runs(self) -> list[dict]:
        if not self.runs_path.is_file():
            return []
        return json.loads(self.runs_path.read_text(encoding="utf-8"))

    def _save_runs(self, runs: list[dict]) -> None:
        self._ensure_dirs()
        self.runs_path.write_text(json.dumps(runs, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    def _load_gaps(self) -> list[RagGap]:
        if not self.gaps_path.is_file():
            return []
        return [RagGap(**g) for g in json.loads(self.gaps_path.read_text(encoding="utf-8"))]

    def _save_gaps(self, gaps: list[RagGap]) -> None:
        self._ensure_dirs()
        self.gaps_path.write_text(
            json.dumps([g.to_dict() for g in gaps], ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    def chunks(self) -> list[RagChunk]:
        data = self._load_index()
        return [RagChunk(**c) for c in data.get("chunks", [])]

    def _collect_files(self, source: RagSource, patterns: list[str]) -> list[tuple[str, Path]]:
        """Relative path and absolute path for markdown/text files of a source."""
        out: list[tuple[str, Path]] = []
        if source.kind == "internal":
            bundle = source.path or source.id
            if bundle == "docs/adr":
                base = self.root / "docs" / "adr"
                if base.is_dir():
                    for p in sorted(base.glob("ADR-*.md")):
                        rel = p.relative_to(self.root).as_posix()
                        if not path_ignored(rel, patterns):
                            out.append((rel, p))
                return out
            if bundle == ".claude/rules":
                base = self.root / ".claude" / "rules"
                if base.is_dir():
                    for p in sorted(base.glob("*.md")):
                        if p.name in FileKnowledgeBase.OWN_RULES and p.name != "project-memory.md":
                            continue
                        rel = p.relative_to(self.root).as_posix()
                        if not path_ignored(rel, patterns):
                            out.append((rel, p))
                return out
            if bundle.endswith("project-memory.md"):
                p = self.root / ".claude" / "rules" / "project-memory.md"
                if p.is_file():
                    rel = p.relative_to(self.root).as_posix()
                    if not path_ignored(rel, patterns):
                        out.append((rel, p))
                return out
            if bundle == "docs":
                base = self.root / "docs"
                if base.is_dir():
                    for p in sorted(base.rglob("*")):
                        if p.is_file() and p.suffix.lower() in {".md", ".txt", ".adoc"}:
                            rel = p.relative_to(self.root).as_posix()
                            if rel.startswith("docs/adr/"):
                                continue
                            if not path_ignored(rel, patterns):
                                out.append((rel, p))
                return out
            if bundle == "specs":
                base = self.root / "specs"
                if base.is_dir():
                    for p in sorted(base.rglob("*")):
                        if p.is_file() and p.suffix.lower() in {".md", ".txt"}:
                            rel = p.relative_to(self.root).as_posix()
                            if not path_ignored(rel, patterns):
                                out.append((rel, p))
                return out
        if source.kind == "folder" and source.path:
            base = (self.root / source.path).resolve()
            if not str(base).startswith(str(self.root.resolve())):
                raise FlowError("folder source must stay inside the project")
            if base.is_dir():
                for p in sorted(base.rglob("*")):
                    if p.is_file() and p.suffix.lower() in FOLDER_EXTENSIONS:
                        rel = p.relative_to(self.root).as_posix()
                        if not path_ignored(rel, patterns):
                            out.append((rel, p))
        return out

    def _adapter_ctx(self, patterns: list[str], mcp_registry: McpRegistry | None) -> RagAdapterContext:
        return RagAdapterContext(self.root, patterns, mcp_registry)

    def _global_content_hashes(self, file_meta: dict) -> set[str]:
        return {str(v.get("hash")) for v in file_meta.values() if v.get("hash")}

    def _touch_source_meta(self, source_id: str, *, ok: bool, error: str = "") -> None:
        cfg = self.load_config()
        updated: list[RagSource] = []
        now = utc_now_iso()
        for s in cfg.sources:
            if s.id == source_id:
                extra = dict(s.extra or {})
                extra["lastRunAt"] = now
                extra["lastError"] = "" if ok else (error or "ingestion failed")
                updated.append(RagSource(s.id, s.kind, s.name, s.enabled, s.path, extra))
            else:
                updated.append(s)
        cfg.sources = updated
        self.save_config(cfg)

    def _kind_for_path(self, rel: str) -> str:
        if rel.startswith("docs/adr/"):
            return "adr"
        if rel.startswith(".claude/rules/"):
            return "rule" if "project-memory" not in rel else "memory"
        if rel.startswith("specs/"):
            return "card"
        if rel.startswith("docs/"):
            return "spec"
        return "text"

    def _title_for_path(self, rel: str, text: str) -> str:
        head = next((ln.strip("# ").strip() for ln in text.splitlines() if ln.startswith("#")), "")
        return head or Path(rel).stem

    def _mcp_tool_text(self, payload: object) -> str:
        if payload is None:
            return ""
        if isinstance(payload, str):
            return payload
        return json.dumps(payload, ensure_ascii=False, indent=2)

    def _validate_mcp_tools(self, registry: McpRegistry, server_name: str, tools: list[str]) -> list[str]:
        if not tools:
            raise FlowError("at least one read-only MCP tool is required")
        known = {t.name: t for t in registry.tools(server_name)}
        if not known and registry.last_test(server_name).get("status") != "ok":
            raise FlowError(f"MCP server {server_name} was not tested successfully; run orch mcp test {server_name}")
        out: list[str] = []
        for name in tools:
            tool = known.get(name)
            if tool is None:
                raise FlowError(f"MCP tool {name} is not listed for {server_name}")
            if tool.kind != "read":
                raise FlowError(f"MCP tool {name} is not read-only and cannot be used for RAG ingestion")
            out.append(name)
        return out

    def _chunks_for_text(
        self,
        source: RagSource,
        rel: str,
        text: str,
        digest: str,
        *,
        kind: str,
        title: str,
        access_list: list[str],
    ) -> list[dict]:
        out: list[dict] = []
        normalized = prepare_rag_document_text(text)
        for body, line_start, line_end in chunk_text(normalized):
            cid = chunk_id_for(source.id, rel, line_start, line_end)
            ch = RagChunk(cid, source.id, rel, body, line_start, line_end, title, kind, digest, access_list)
            out.append(ch.to_dict())
        return out

    def ingest_source(
        self, source: RagSource, *, full: bool = False, mcp_registry: McpRegistry | None = None
    ) -> RagIngestionRun:
        self._require_enabled()
        cfg = self.load_config()
        patterns = list(cfg.exclusions) + self.ignore_patterns()
        index = self._load_index()
        file_meta: dict = index.setdefault("files", {})
        old_chunks = index.get("chunks", [])
        kept = [c for c in old_chunks if c.get("source_id") != source.id]
        skipped = blocked = 0
        errors: list[str] = []
        started = utc_now_iso()
        new_chunks: list[dict] = []
        global_hashes = self._global_content_hashes(file_meta)
        access_list = [str(a) for a in (source.extra or {}).get("accessList") or []]

        if source.kind == "internal":
            files = self._collect_files(source, patterns)
            live_paths = {rel for rel, _ in files}
            local_hashes: set[str] = set()
            for rel, path in files:
                try:
                    text = path.read_text(encoding="utf-8", errors="replace")
                except OSError as error:
                    errors.append(f"{rel}: {error}")
                    continue
                digest = file_sha256(text)
                prev = file_meta.get(rel)
                if not full and prev and prev.get("hash") == digest and prev.get("source_id") == source.id:
                    skipped += 1
                    new_chunks.extend(
                        [c for c in old_chunks if c.get("path") == rel and c.get("source_id") == source.id]
                    )
                    continue
                if scan_sensitive_text(rel, text):
                    blocked += 1
                    file_meta.pop(rel, None)
                    continue
                if digest in local_hashes or (digest in global_hashes and prev is None):
                    skipped += 1
                    continue
                local_hashes.add(digest)
                kind = self._kind_for_path(rel)
                title = self._title_for_path(rel, text)
                kept = [c for c in kept if c.get("path") != rel]
                new_chunks.extend(
                    self._chunks_for_text(source, rel, text, digest, kind=kind, title=title, access_list=[])
                )
                file_meta[rel] = {"hash": digest, "source_id": source.id, "updated_at": started}
            for rel in [k for k, v in list(file_meta.items()) if v.get("source_id") == source.id]:
                if rel not in live_paths:
                    file_meta.pop(rel, None)
            file_count = len(files)
        else:
            if source.kind == "mcp" and mcp_registry is not None:
                server_name = str((source.extra or {}).get("mcpServer") or source.path or source.name)
                tools = [str(t) for t in (source.extra or {}).get("tools") or []]
                self._validate_mcp_tools(mcp_registry, server_name, tools)
            ctx = self._adapter_ctx(patterns, mcp_registry)
            adapter = adapter_for(source, ctx)
            known = {
                rel: str(meta.get("hash") or "")
                for rel, meta in file_meta.items()
                if meta.get("source_id") == source.id
            }
            if full:
                todo = [item for item in adapter.list_items() if not item.deleted]
            else:
                todo = adapter.detect_changes(known)
            live_ids = {item.item_id for item in adapter.list_items() if not item.deleted}
            file_count = len(live_ids)
            local_hashes: set[str] = set()
            for item in todo:
                rel = item.path or item.item_id
                if item.deleted:
                    file_meta.pop(item.item_id, None)
                    continue
                try:
                    text = adapter.fetch_content(item.item_id)
                except Exception as error:
                    errors.append(f"{rel}: {error}")
                    continue
                digest = item.content_hash or file_sha256(text)
                prev = file_meta.get(item.item_id)
                if not full and prev and prev.get("hash") == digest:
                    skipped += 1
                    new_chunks.extend(
                        [c for c in old_chunks if c.get("path") == item.item_id and c.get("source_id") == source.id]
                    )
                    continue
                if scan_sensitive_text(rel, text):
                    blocked += 1
                    file_meta.pop(item.item_id, None)
                    continue
                if digest in local_hashes or (digest in global_hashes and prev is None):
                    skipped += 1
                    continue
                local_hashes.add(digest)
                kind = "mcp" if source.kind == "mcp" else self._kind_for_path(rel)
                title = self._title_for_path(rel, text) if source.kind != "mcp" else rel.split("/")[-1]
                kept = [c for c in kept if c.get("path") != rel]
                new_chunks.extend(
                    self._chunks_for_text(source, rel, text, digest, kind=kind, title=title, access_list=access_list)
                )
                file_meta[item.item_id] = {"hash": digest, "source_id": source.id, "updated_at": started}
            for rel in [k for k, v in list(file_meta.items()) if v.get("source_id") == source.id]:
                if rel not in live_ids:
                    file_meta.pop(rel, None)

        index["chunks"] = kept + new_chunks
        index["updated_at"] = utc_now_iso()
        self._save_index(index)
        ok = not errors
        self._touch_source_meta(source.id, ok=ok, error="; ".join(errors[:3]))
        run = RagIngestionRun(
            str(uuid.uuid4())[:12],
            source.id,
            started,
            utc_now_iso(),
            file_count,
            len(new_chunks),
            skipped,
            blocked,
            errors,
            ok=ok,
        )
        runs = self._load_runs()
        runs.append(run.to_dict())
        self._save_runs(runs[-200:])
        return run

    def save_upload_document(
        self,
        filename: str,
        text: str,
        *,
        source_id: str | None = None,
        access_list: list[str] | None = None,
        mcp_registry: McpRegistry | None = None,
    ) -> RagIngestionRun:
        name = Path(filename).name
        if not name or name != filename or ".." in name:
            raise FlowError("invalid filename")
        if len(text.encode("utf-8")) > MAX_RAG_UPLOAD_BYTES:
            raise FlowError(f"document exceeds {MAX_RAG_UPLOAD_BYTES} bytes")
        if scan_sensitive_text(name, text):
            raise FlowError("document blocked by sensitive-data gate")
        sid = source_id or "uploads"
        cfg = self.load_config()
        src = next((s for s in cfg.sources if s.id == sid), None)
        if src is None:
            src = RagSource(sid, "upload", "Uploads", True, sid, {"accessList": access_list or []})
            cfg.sources.append(src)
            self.save_config(cfg)
        dest = self._adapter_ctx([], mcp_registry).uploads_dir(sid) / name
        dest.write_text(text, encoding="utf-8")
        return self.ingest_source(src, full=False, mcp_registry=mcp_registry)

    def apply_webhook_ingest(
        self, source_id: str, body: dict, *, mcp_registry: McpRegistry | None = None
    ) -> RagIngestionRun:
        cfg = self.load_config()
        src = next((s for s in cfg.sources if s.id == source_id and s.kind == "webhook"), None)
        if src is None:
            raise NotFound(f"webhook source {source_id}")
        ctx = self._adapter_ctx(list(cfg.exclusions) + self.ignore_patterns(), mcp_registry)
        adapter = WebhookAdapter(src, ctx)
        manifest_path = ctx.webhook_store(source_id) / "items.json"
        manifest = {}
        if manifest_path.is_file():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for doc in body.get("delete") or body.get("deletes") or []:
            doc_id = str(doc.get("id") or doc)
            if doc_id in manifest:
                manifest[doc_id] = {**manifest[doc_id], "deleted": True}
        for doc in body.get("upsert") or body.get("documents") or []:
            doc_id = str(doc.get("id") or doc.get("path") or "")
            if not doc_id:
                continue
            text = str(doc.get("text") or doc.get("content") or "")
            if scan_sensitive_text(doc_id, text):
                raise FlowError(f"sensitive data blocked for {doc_id}")
            digest = file_sha256(text)
            prev = manifest.get(doc_id, {})
            if prev.get("hash") == digest and not prev.get("deleted"):
                continue
            manifest[doc_id] = {
                "path": str(doc.get("path") or doc_id),
                "text": text,
                "hash": digest,
                "deleted": False,
            }
        save_webhook_items(manifest_path, manifest)
        return self.ingest_source(src, full=False, mcp_registry=mcp_registry)

    def _ingest_safe(self, source: RagSource, *, full: bool, mcp_registry: McpRegistry | None) -> RagIngestionRun:
        try:
            return self.ingest_source(source, full=full, mcp_registry=mcp_registry)
        except Exception as error:
            started = utc_now_iso()
            run = RagIngestionRun(
                str(uuid.uuid4())[:12],
                source.id,
                started,
                utc_now_iso(),
                0,
                0,
                0,
                0,
                [str(error)],
                ok=False,
            )
            runs = self._load_runs()
            runs.append(run.to_dict())
            self._save_runs(runs[-200:])
            return run

    def index_all(self, mcp_registry: McpRegistry | None = None) -> list[RagIngestionRun]:
        cfg = self._require_enabled()
        return [self._ingest_safe(s, full=True, mcp_registry=mcp_registry) for s in cfg.sources if s.enabled]

    def sync_all(self, mcp_registry: McpRegistry | None = None) -> list[RagIngestionRun]:
        cfg = self._require_enabled()
        return [self._ingest_safe(s, full=False, mcp_registry=mcp_registry) for s in cfg.sources if s.enabled]

    def update_expose(self, patch: dict, secrets_store=None) -> tuple[RagExposeConfig, str | None]:
        cfg = self.load_config()
        expose = cfg.expose
        if "enabled" in patch:
            expose = RagExposeConfig(
                bool(patch.get("enabled")),
                expose.transport,
                expose.host,
                expose.port,
                expose.token_env,
            )
        transport = str(patch.get("transport") or expose.transport)
        if transport not in ("stdio", "http"):
            transport = expose.transport
        host = str(patch.get("host") or expose.host or "127.0.0.1")
        port = int(patch.get("port") or expose.port or 8765)
        token_env = str(patch.get("tokenEnv") or expose.token_env or "")
        if not token_env:
            from .mcp_server import default_token_env

            token_env = default_token_env(self.root)
        expose = RagExposeConfig(bool(patch.get("enabled", expose.enabled)), transport, host, port, token_env)
        one_time_token: str | None = None
        if patch.get("rotateToken") and secrets_store is not None:
            from .mcp_server import rotate_bearer_token

            one_time_token = rotate_bearer_token(secrets_store, expose.token_env)
        cfg.expose = expose
        self.save_config(cfg)
        return expose, one_time_token

    def search(self, query: str, *, limit: int = 10, access: set[str] | None = None) -> list[RagSearchHit]:
        self._require_enabled()
        cfg = self.load_config()
        if cfg.search_mode not in SEARCH_MODES:
            cfg.search_mode = "local"
        hits = bm25_search(query, self.chunks(), limit=limit, access=access)
        if gap_worthy(hits):
            self.record_gap(query, "low_score")
        return hits

    def record_gap(self, query: str, reason: str = "manual") -> RagGap:
        gaps = self._load_gaps()
        gap = RagGap(str(uuid.uuid4())[:12], query.strip(), reason, "open", utc_now_iso())
        gaps.insert(0, gap)
        self._save_gaps(gaps)
        return gap

    def resolve_gap(self, gap_id: str, *, status: str = "resolved", note: str = "") -> RagGap:
        gaps = self._load_gaps()
        for i, g in enumerate(gaps):
            if g.id == gap_id:
                gaps[i] = RagGap(
                    g.id, g.query, g.reason, status, g.created_at, utc_now_iso() if status != "open" else "", note
                )
                self._save_gaps(gaps)
                return gaps[i]
        raise NotFound(f"gap {gap_id}")

    def _parse_access(self, body: dict) -> list[str]:
        access_raw = body.get("accessList") or body.get("access") or []
        if isinstance(access_raw, str):
            access_raw = [t.strip() for t in access_raw.split(",") if t.strip()]
        return [str(a) for a in access_raw]

    def add_source(self, body: dict, mcp_registry: McpRegistry | None = None) -> RagSource:
        self._require_enabled()
        cfg = self.load_config()
        sid = str(body.get("id") or body.get("name") or "").strip().lower().replace(" ", "-")[:64]
        if not sid:
            raise FlowError("source id or name required")
        kind = str(body.get("kind") or "folder")
        if kind not in [k for k in ("folder", "upload", "git", "web", "sql", "webhook", "mcp", "internal")]:
            raise FlowError(f"unsupported source kind {kind}")
        name = str(body.get("name") or sid)
        path = str(body.get("path") or "")
        schedule = str(body.get("schedule") or "manual")
        if schedule not in SCHEDULES:
            schedule = "manual"
        extra: dict = {
            "schedule": schedule,
            "accessList": self._parse_access(body),
            "lastRunAt": "",
            "lastError": "",
        }
        if kind == "mcp":
            mcp_name = str(body.get("mcpServer") or body.get("mcp") or name)
            tools_raw = body.get("tools") or []
            if isinstance(tools_raw, str):
                tools_raw = [t.strip() for t in tools_raw.split(",") if t.strip()]
            tools = [str(t) for t in tools_raw]
            if mcp_registry is not None:
                self._validate_mcp_tools(mcp_registry, mcp_name, tools)
            extra.update(
                {
                    "mcpServer": mcp_name,
                    "tools": tools,
                    "toolArgs": dict(body.get("toolArgs") or {}),
                }
            )
            path = mcp_name
            name = name or mcp_name
        elif kind == "web":
            url = str(body.get("url") or path)
            if not url:
                raise FlowError("web source requires url")
            extra["url"] = url
            path = url
        elif kind == "sql":
            dsn_env = str(body.get("dsnEnv") or body.get("dsn_env") or "")
            query = str(body.get("query") or "")
            if not dsn_env or not query:
                raise FlowError("sql source requires dsnEnv and query")
            from .rag_adapters import assert_read_only_sql

            assert_read_only_sql(query)
            extra["dsnEnv"] = dsn_env
            extra["query"] = query
        elif kind == "git":
            branch = str(body.get("branch") or "")
            if branch:
                extra["branch"] = branch
        elif kind == "webhook":
            path = sid
        src = RagSource(sid, kind, name, bool(body.get("enabled", True)), path, extra)
        cfg.sources = [s for s in cfg.sources if s.id != sid] + [src]
        self.save_config(cfg)
        try:
            self.ingest_source(src, full=True, mcp_registry=mcp_registry)
        except Exception as error:
            self._touch_source_meta(sid, ok=False, error=str(error))
        return src

    def status(self) -> dict:
        cfg = self.load_config()
        if not cfg.enabled:
            return {
                "enabled": False,
                "searchMode": cfg.search_mode,
                "embeddingsProvider": cfg.embeddings_provider,
                "rerankerEnabled": cfg.reranker_enabled,
                "files": 0,
                "chunks": 0,
                "indexBytes": 0,
                "updatedAt": "",
                "sources": [],
                "openGaps": 0,
                "lastRun": {},
            }
        data = self._load_index()
        chunks = data.get("chunks", [])
        files = data.get("files", {})
        size = self.index_path.stat().st_size if self.index_path.is_file() else 0
        runs = self._load_runs()
        last_run = runs[-1] if runs else {}
        gaps = [g for g in self._load_gaps() if g.status == "open"]
        sources_summary = []
        for s in cfg.sources:
            src_chunks = sum(1 for c in chunks if c.get("source_id") == s.id)
            src_files = sum(1 for _m in files.values() if _m.get("source_id") == s.id)
            last = next((r for r in reversed(runs) if r.get("source_id") == s.id), {})
            pub = s.public_dict()
            sources_summary.append(
                {
                    **pub,
                    "files": src_files,
                    "chunks": src_chunks,
                    "lastRun": last,
                }
            )
        return {
            "enabled": True,
            "searchMode": cfg.search_mode,
            "embeddingsProvider": cfg.embeddings_provider,
            "rerankerEnabled": cfg.reranker_enabled,
            "files": len(files),
            "chunks": len(chunks),
            "indexBytes": size,
            "updatedAt": data.get("updated_at") or "",
            "sources": sources_summary,
            "openGaps": len(gaps),
            "lastRun": last_run,
        }

    def snapshot_gaps(self) -> list[dict]:
        return [g.to_dict() for g in self._load_gaps()]

    def snapshot_sources(self) -> list[dict]:
        return [s.public_dict() for s in self.load_config().sources]

    def indexed_paths(self) -> list[str]:
        return sorted({c.path for c in self.chunks()})


class RagService:
    def __init__(self, root: Path):
        self.index = RagIndex(root)

    def ensure_config(self) -> RagConfig:
        return self.index.load_config()

    def enable_internal(self) -> RagConfig:
        return self.index.set_internal_enabled(True)

    def disable_internal(self) -> RagConfig:
        return self.index.set_internal_enabled(False)

    def index_all(self, mcp_registry=None) -> list[RagIngestionRun]:
        return self.index.index_all(mcp_registry)

    def sync_all(self, mcp_registry=None) -> list[RagIngestionRun]:
        return self.index.sync_all(mcp_registry)
