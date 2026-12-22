"""Per-project RAG index under .orch/cache/rag/ and config in .orch/rag.json."""

from __future__ import annotations

import json
import uuid
from pathlib import Path

from ..application.errors import FlowError, NotFound
from ..domain.rag import (
    SEARCH_MODES,
    RagChunk,
    RagConfig,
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
    scan_sensitive_text,
)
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

    def load_config(self) -> RagConfig:
        if not self.config_path.is_file():
            sources = [RagSource(sid, kind, name, True, path) for sid, kind, name, path in DEFAULT_INTERNAL_SOURCES]
            return RagConfig(sources=sources, exclusions=self.ignore_patterns())
        data = json.loads(self.config_path.read_text(encoding="utf-8"))
        sources = [RagSource(**s) for s in data.get("sources", [])]
        if not sources:
            sources = [RagSource(sid, kind, name, True, path) for sid, kind, name, path in DEFAULT_INTERNAL_SOURCES]
        mode = str(data.get("searchMode") or "local")
        if mode not in SEARCH_MODES:
            mode = "local"
        return RagConfig(
            search_mode=mode,
            embeddings_provider=str(data.get("embeddingsProvider") or ""),
            reranker_enabled=bool(data.get("rerankerEnabled")),
            sources=sources,
            exclusions=data.get("exclusions") or self.ignore_patterns(),
        )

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
                    if p.is_file() and p.suffix.lower() in {".md", ".txt", ".mdx"}:
                        rel = p.relative_to(self.root).as_posix()
                        if not path_ignored(rel, patterns):
                            out.append((rel, p))
        return out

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

    def ingest_source(self, source: RagSource, *, full: bool = False) -> RagIngestionRun:
        cfg = self.load_config()
        patterns = list(cfg.exclusions) + self.ignore_patterns()
        files = self._collect_files(source, patterns)
        index = self._load_index()
        file_meta: dict = index.setdefault("files", {})
        old_chunks = index.get("chunks", [])
        kept = [c for c in old_chunks if c.get("source_id") != source.id]
        skipped = blocked = 0
        errors: list[str] = []
        started = utc_now_iso()
        new_chunks: list[dict] = []
        seen_hashes: set[str] = set()
        live_paths = {rel for rel, _ in files}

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
                new_chunks.extend([c for c in old_chunks if c.get("path") == rel and c.get("source_id") == source.id])
                continue
            findings = scan_sensitive_text(rel, text)
            if findings:
                blocked += 1
                file_meta.pop(rel, None)
                continue
            if digest in seen_hashes:
                skipped += 1
                continue
            seen_hashes.add(digest)
            kind = self._kind_for_path(rel)
            title = self._title_for_path(rel, text)
            for body, line_start, line_end in chunk_text(text):
                cid = chunk_id_for(source.id, rel, line_start, line_end)
                ch = RagChunk(cid, source.id, rel, body, line_start, line_end, title, kind, digest, [])
                new_chunks.append(ch.to_dict())
            file_meta[rel] = {"hash": digest, "source_id": source.id, "updated_at": started}

        for rel in [k for k, v in list(file_meta.items()) if v.get("source_id") == source.id]:
            if rel not in live_paths:
                file_meta.pop(rel, None)

        index["chunks"] = kept + new_chunks
        index["updated_at"] = utc_now_iso()
        self._save_index(index)

        run = RagIngestionRun(
            str(uuid.uuid4())[:12],
            source.id,
            started,
            utc_now_iso(),
            len(files),
            len(new_chunks),
            skipped,
            blocked,
            errors,
            ok=not errors,
        )
        runs = self._load_runs()
        runs.append(run.to_dict())
        self._save_runs(runs[-200:])
        return run

    def index_all(self) -> list[RagIngestionRun]:
        cfg = self.load_config()
        return [self.ingest_source(s, full=True) for s in cfg.sources if s.enabled]

    def sync_all(self) -> list[RagIngestionRun]:
        cfg = self.load_config()
        return [self.ingest_source(s, full=False) for s in cfg.sources if s.enabled]

    def search(self, query: str, *, limit: int = 10, access: set[str] | None = None) -> list[RagSearchHit]:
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

    def add_source(self, body: dict) -> RagSource:
        cfg = self.load_config()
        sid = str(body.get("id") or body.get("name") or "").strip().lower().replace(" ", "-")[:64]
        if not sid:
            raise FlowError("source id or name required")
        kind = str(body.get("kind") or "folder")
        name = str(body.get("name") or sid)
        path = str(body.get("path") or "")
        src = RagSource(sid, kind, name, bool(body.get("enabled", True)), path)
        cfg.sources = [s for s in cfg.sources if s.id != sid] + [src]
        self.save_config(cfg)
        self.ingest_source(src, full=True)
        return src

    def status(self) -> dict:
        cfg = self.load_config()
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
            sources_summary.append(
                {
                    "id": s.id,
                    "kind": s.kind,
                    "name": s.name,
                    "enabled": s.enabled,
                    "path": s.path,
                    "files": src_files,
                    "chunks": src_chunks,
                    "lastRun": last,
                }
            )
        return {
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
        return [s.to_dict() for s in self.load_config().sources]

    def indexed_paths(self) -> list[str]:
        return sorted({c.path for c in self.chunks()})


class RagService:
    def __init__(self, root: Path):
        self.index = RagIndex(root)

    def ensure_config(self) -> RagConfig:
        cfg = self.index.load_config()
        if not self.index.config_path.is_file():
            self.index.save_config(cfg)
        return cfg

    def index_all(self) -> list[RagIngestionRun]:
        return self.index.index_all()

    def sync_all(self) -> list[RagIngestionRun]:
        return self.index.sync_all()
