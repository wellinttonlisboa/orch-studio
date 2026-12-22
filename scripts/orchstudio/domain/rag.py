"""Project RAG: pure structures, chunking, local lexical search, sensitive-data gate, and ignore rules.

No I/O in this module — infrastructure reads files and persists under .orch/cache/rag/.
"""

from __future__ import annotations

import fnmatch
import hashlib
import math
import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import asdict, dataclass, field
from pathlib import Path

SEARCH_MODES = ("local", "hybrid")
SOURCE_TYPES = ("internal", "folder", "upload", "git", "web", "sql", "webhook", "mcp")
SCHEDULES = ("manual", "every_15m", "hourly", "daily", "on_commit")
MAX_RAG_UPLOAD_BYTES = 2 * 1024 * 1024

_TOKEN = re.compile(r"[a-z0-9]+", re.I)
_FRONTMATTER = re.compile(r"\A---[^\n]*\n.*?\n---\s*\n", re.DOTALL)


def prepare_rag_document_text(text: str) -> str:
    """Drop YAML frontmatter so chunks and snippets stay readable."""
    cleaned = _FRONTMATTER.sub("", text, count=1)
    return cleaned.lstrip("\n")


_SENSITIVE: list[tuple[str, re.Pattern[str], str]] = [
    ("cpf_like", re.compile(r"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b"), "national ID pattern"),
    ("ssn_like", re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "SSN pattern"),
    ("private_key", re.compile(r"-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----"), "private key block"),
    ("api_sk", re.compile(r"\bsk-[A-Za-z0-9]{16,}\b"), "API key pattern (sk-)"),
    ("github_pat", re.compile(r"\bghp_[A-Za-z0-9]{20,}\b"), "GitHub token pattern"),
    ("aws_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "AWS access key id pattern"),
    ("bearer", re.compile(r"\bBearer\s+[A-Za-z0-9._\-]{20,}\b", re.I), "bearer token pattern"),
]


@dataclass
class RagSource:
    id: str
    kind: str  # internal | folder | ...
    name: str
    enabled: bool = True
    path: str = ""  # relative path or label for internal bundles
    extra: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)

    def public_dict(self) -> dict:
        """Flatten common extra fields for API responses."""
        extra = self.extra or {}
        return {
            "id": self.id,
            "kind": self.kind,
            "name": self.name,
            "enabled": self.enabled,
            "path": self.path,
            "schedule": str(extra.get("schedule") or "manual"),
            "url": str(extra.get("url") or ""),
            "dsnEnv": str(extra.get("dsnEnv") or extra.get("dsn_env") or ""),
            "query": str(extra.get("query") or ""),
            "branch": str(extra.get("branch") or ""),
            "accessList": list(extra.get("accessList") or []),
            "lastRunAt": str(extra.get("lastRunAt") or ""),
            "lastError": str(extra.get("lastError") or ""),
            "extra": dict(extra),
        }


@dataclass
class RagChunk:
    chunk_id: str
    source_id: str
    path: str
    text: str
    line_start: int
    line_end: int
    title: str = ""
    kind: str = "text"
    file_hash: str = ""
    access_list: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RagSearchHit:
    text: str
    score: float
    source_id: str
    path: str
    line_start: int
    line_end: int
    title: str
    kind: str
    chunk_id: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RagGap:
    id: str
    query: str
    reason: str
    status: str  # open | resolved | dismissed
    created_at: str
    resolved_at: str = ""
    note: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RagIngestionRun:
    id: str
    source_id: str
    started_at: str
    ended_at: str
    files: int
    chunks: int
    skipped: int
    blocked: int
    errors: list[str] = field(default_factory=list)
    ok: bool = True

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class RagExposeConfig:
    enabled: bool = False
    transport: str = "stdio"  # stdio | http
    host: str = "127.0.0.1"
    port: int = 8765
    token_env: str = ""

    def to_dict(self) -> dict:
        return {
            "enabled": self.enabled,
            "transport": self.transport,
            "host": self.host,
            "port": self.port,
            "tokenEnv": self.token_env,
        }

    @staticmethod
    def from_dict(data: dict | None) -> RagExposeConfig:
        data = data or {}
        transport = str(data.get("transport") or "stdio")
        if transport not in ("stdio", "http"):
            transport = "stdio"
        return RagExposeConfig(
            bool(data.get("enabled")),
            transport,
            str(data.get("host") or "127.0.0.1"),
            int(data.get("port") or 8765),
            str(data.get("tokenEnv") or ""),
        )


@dataclass
class RagConfig:
    enabled: bool = False
    search_mode: str = "local"
    embeddings_provider: str = ""
    reranker_enabled: bool = False
    sources: list[RagSource] = field(default_factory=list)
    exclusions: list[str] = field(default_factory=list)
    expose: RagExposeConfig = field(default_factory=RagExposeConfig)

    def to_dict(self) -> dict:
        return {
            "enabled": self.enabled,
            "searchMode": self.search_mode,
            "embeddingsProvider": self.embeddings_provider,
            "rerankerEnabled": self.reranker_enabled,
            "sources": [s.to_dict() for s in self.sources],
            "exclusions": list(self.exclusions),
            "expose": self.expose.to_dict(),
        }


@dataclass(frozen=True)
class RagDoctorCheck:
    key: str
    name: str
    ok: bool
    detail: str
    fix: str = ""
    required: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


def file_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def chunk_id_for(source_id: str, path: str, line_start: int, line_end: int) -> str:
    raw = f"{source_id}|{path}|{line_start}|{line_end}"
    return hashlib.sha256(raw.encode()).hexdigest()[:24]


def chunk_text(
    text: str,
    *,
    max_chars: int = 1200,
    overlap_lines: int = 2,
) -> list[tuple[str, int, int]]:
    """Split markdown or plain text into chunks preserving 1-based inclusive line ranges."""
    lines = text.splitlines()
    if not lines:
        return []
    chunks: list[tuple[str, int, int]] = []
    start = 0
    buf: list[str] = []
    size = 0
    i = 0
    while i < len(lines):
        line = lines[i]
        add = len(line) + 1
        if buf and size + add > max_chars:
            end = i
            chunks.append(("\n".join(buf), start + 1, end))
            rewind = min(overlap_lines, len(buf))
            start = max(start, end - rewind)
            buf = lines[start:end]
            size = sum(len(x) + 1 for x in buf)
            continue
        buf.append(line)
        size += add
        i += 1
    if buf:
        chunks.append(("\n".join(buf), start + 1, len(lines)))
    return chunks


def tokenize(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN.findall(text)]


def _idf(doc_freq: int, n_docs: int) -> float:
    if doc_freq <= 0 or n_docs <= 0:
        return 0.0
    return math.log(1 + (n_docs - doc_freq + 0.5) / (doc_freq + 0.5))


def bm25_search(
    query: str,
    chunks: Iterable[RagChunk],
    *,
    limit: int = 10,
    k1: float = 1.5,
    b: float = 0.75,
    access: set[str] | None = None,
) -> list[RagSearchHit]:
    """Lexical BM25 over in-memory chunks. No network calls."""
    pool = [c for c in chunks if not access or not c.access_list or access.intersection(c.access_list)]
    if not pool:
        return []
    q_tokens = tokenize(query)
    if not q_tokens:
        return []
    doc_lens = [len(tokenize(c.text)) or 1 for c in pool]
    avg_len = sum(doc_lens) / len(doc_lens)
    n_docs = len(pool)
    df: Counter[str] = Counter()
    doc_tokens: list[list[str]] = []
    for c in pool:
        terms = tokenize(c.text)
        doc_tokens.append(terms)
        df.update(set(terms))
    scores: list[tuple[float, RagChunk]] = []
    for c, terms, dl in zip(pool, doc_tokens, doc_lens, strict=True):
        tf = Counter(terms)
        score = 0.0
        for term in q_tokens:
            if term not in tf:
                continue
            idf = _idf(df[term], n_docs)
            freq = tf[term]
            denom = freq + k1 * (1 - b + b * dl / avg_len)
            score += idf * (freq * (k1 + 1)) / denom
        if score > 0:
            scores.append((score, c))
    scores.sort(key=lambda x: (-x[0], x[1].path, x[1].line_start))
    out: list[RagSearchHit] = []
    seen: set[tuple[str, int, int]] = set()
    for score, c in scores:
        dedupe_key = (c.path, c.line_start, c.line_end)
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        snippet = format_rag_snippet(c.text)
        if len(snippet) > 280:
            snippet = snippet[:277] + "..."
        out.append(
            RagSearchHit(
                text=snippet,
                score=round(score, 4),
                source_id=c.source_id,
                path=c.path,
                line_start=c.line_start,
                line_end=c.line_end,
                title=c.title,
                kind=c.kind,
                chunk_id=c.chunk_id,
            )
        )
        if len(out) >= limit:
            break
    return out


def format_rag_snippet(text: str) -> str:
    body = prepare_rag_document_text(text).strip()
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
    while lines and lines[0].startswith("#"):
        lines.pop(0)
    snippet = " ".join(lines) if lines else body
    return snippet.replace("\n", " ")


@dataclass
class SensitiveFinding:
    kind: str
    path: str
    line: int
    label: str

    def to_dict(self) -> dict:
        return asdict(self)


def scan_sensitive_text(path: str, text: str) -> list[SensitiveFinding]:
    """Return findings without including matched secret values."""
    out: list[SensitiveFinding] = []
    for i, line in enumerate(text.splitlines(), start=1):
        for kind, pattern, label in _SENSITIVE:
            if pattern.search(line):
                out.append(SensitiveFinding(kind, path, i, label))
                break
    return out


def load_ignore_patterns(lines: Iterable[str]) -> list[str]:
    return [ln.strip() for ln in lines if ln.strip() and not ln.strip().startswith("#")]


def path_ignored(rel_path: str, patterns: list[str]) -> bool:
    norm = rel_path.replace("\\", "/")
    return any(fnmatch.fnmatch(norm, p) or fnmatch.fnmatch(norm.split("/")[-1], p) for p in patterns)


def filter_chunks_by_access(chunks: Iterable[RagChunk], access: set[str] | None) -> list[RagChunk]:
    if not access:
        return list(chunks)
    out = []
    for c in chunks:
        if not c.access_list or access.intersection(c.access_list):
            out.append(c)
    return out


def gap_worthy(hits: list[RagSearchHit], *, min_score: float = 0.35) -> bool:
    return not hits or hits[0].score < min_score


RAG_SCAFFOLD_LANGS = ("python", "java")
RAG_SCAFFOLD_ENGINES = ("plain", "framework")
RAG_SCAFFOLD_EMBEDDINGS = ("voyage", "openai", "ollama")
RAG_DELIVERABLE_MANIFEST = "orch-rag.json"
RAG_DELIVERABLE_REQUIRED_PATHS = (
    "docker-compose.yml",
    "migrations/001_init.sql",
    "ingest",
    "api",
    "tests",
    ".env.example",
    "README.md",
    RAG_DELIVERABLE_MANIFEST,
)


@dataclass(frozen=True)
class RagScaffoldOptions:
    lang: str  # python | java
    engine: str  # plain | framework
    embeddings: str  # voyage | openai | ollama
    sources: list[str] = field(default_factory=lambda: ["folder"])
    expose_mcp: bool = True
    reranker: bool = False
    target: str = "rag-service"

    def combo_key(self) -> str:
        return f"{self.lang}-{self.engine}-{self.embeddings}"


@dataclass
class RagScaffoldResult:
    target: str
    target_path: str
    files: list[str]
    lang: str
    engine: str
    embeddings: str
    expose_mcp: bool
    reranker: bool
    sources: list[str]

    def to_dict(self) -> dict:
        return {
            "target": self.target,
            "targetPath": self.target_path,
            "files": list(self.files),
            "lang": self.lang,
            "engine": self.engine,
            "embeddings": self.embeddings,
            "exposeMcp": self.expose_mcp,
            "reranker": self.reranker,
            "sources": list(self.sources),
        }


def normalize_scaffold_lang(value: str) -> str:
    lang = (value or "").strip().lower()
    if lang not in RAG_SCAFFOLD_LANGS:
        raise ValueError(f"lang must be one of {', '.join(RAG_SCAFFOLD_LANGS)}")
    return lang


def normalize_scaffold_engine(value: str) -> str:
    engine = (value or "").strip().lower()
    if engine not in RAG_SCAFFOLD_ENGINES:
        raise ValueError(f"engine must be one of {', '.join(RAG_SCAFFOLD_ENGINES)}")
    return engine


def normalize_scaffold_embeddings(value: str) -> str:
    emb = (value or "").strip().lower()
    if emb not in RAG_SCAFFOLD_EMBEDDINGS:
        raise ValueError(f"embeddings must be one of {', '.join(RAG_SCAFFOLD_EMBEDDINGS)}")
    return emb


def resolve_scaffold_target(project_root: Path, target: str) -> Path:
    """Resolve a relative target directory; reject traversal outside project_root."""
    rel = (target or "rag-service").strip().replace("\\", "/")
    while rel.startswith("./"):
        rel = rel[2:]
    rel = rel.removeprefix("/")
    if not rel or ".." in rel.split("/"):
        raise ValueError("target must be a relative path inside the project")
    root = Path(project_root).resolve()
    dest = (root / rel).resolve()
    try:
        dest.relative_to(root)
    except ValueError as error:
        raise ValueError("target must stay inside the project root") from error
    return dest
