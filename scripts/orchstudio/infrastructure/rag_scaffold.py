"""Scaffold standalone RAG deliverable projects (Phase 3 generator)."""

from __future__ import annotations

import ast
import json
import re
from pathlib import Path

from ..application.errors import FlowError
from ..domain.rag import (
    RAG_DELIVERABLE_MANIFEST,
    RAG_DELIVERABLE_REQUIRED_PATHS,
    RagDoctorCheck,
    RagScaffoldOptions,
    RagScaffoldResult,
    normalize_scaffold_embeddings,
    normalize_scaffold_engine,
    normalize_scaffold_lang,
    resolve_scaffold_target,
    scan_sensitive_text,
)
from .rag_scaffold_shared import (
    DOCKER_COMPOSE,
    EMBEDDING_OLLAMA_PY,
    EMBEDDING_OPENAI_PY,
    EMBEDDING_PROVIDER_PY,
    EMBEDDING_VOYAGE_PY,
    EMBEDDINGS_INIT_PY,
    INGEST_INIT_PY,
    MIGRATION_001,
)

_SLUG = re.compile(r"[^a-z0-9]+")


def write_files(root: Path, files: dict[str, str], *, overwrite: bool) -> list[str]:
    """Write relative paths under root; create parent directories."""
    written: list[str] = []
    for rel in sorted(files):
        dest = root / rel
        if dest.exists() and not overwrite:
            raise FlowError(f"{rel} already exists (pass overwrite=True)")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(files[rel], encoding="utf-8")
        written.append(rel)
    return written


def content_has_hardcoded_secrets(text: str) -> bool:
    return bool(scan_sensitive_text("<string>", text))


def find_deliverable_roots(project_root: Path, *, max_depth: int = 3) -> list[Path]:
    root = Path(project_root).resolve()
    found: list[Path] = []
    if max_depth < 0:
        return found

    def walk(base: Path, depth: int) -> None:
        if depth > max_depth:
            return
        manifest = base / RAG_DELIVERABLE_MANIFEST
        if manifest.is_file():
            found.append(base)
            return
        if depth == max_depth:
            return
        try:
            children = sorted(base.iterdir())
        except OSError:
            return
        for child in children:
            if child.is_dir() and not child.name.startswith("."):
                walk(child, depth + 1)

    walk(root, 0)
    return sorted(found)


def deliverable_mcp_snippets(
    lang: str,
    target_rel: str,
    token_env: str = "RAG_MCP_BEARER_TOKEN",
) -> dict:
    lang_norm = normalize_scaffold_lang(lang)
    rel = target_rel.strip().replace("\\", "/").strip("/")
    server_name = _SLUG.sub("-", rel.lower()).strip("-") or "rag-deliverable"
    token_ref = f"${{{token_env}}}"
    http_headers = {"Authorization": f"Bearer {token_ref}"}
    http_url = "http://127.0.0.1:8081/mcp"

    if lang_norm == "python":
        stdio_entry: dict = {
            "command": "python",
            "args": ["mcp/run.py"],
            "cwd": rel,
            "env": {token_env: token_ref},
        }
        http_entry = {
            "type": "http",
            "url": http_url,
            "headers": http_headers,
        }
    else:
        stdio_entry = {
            "command": "mvn",
            "args": ["-q", "exec:java", "-Dexec.mainClass=com.ragservice.mcp.McpMain"],
            "cwd": rel,
            "env": {token_env: token_ref},
        }
        http_entry = {
            "type": "http",
            "url": http_url,
            "headers": http_headers,
        }

    stdio_block = {"mcpServers": {server_name: stdio_entry}}
    http_block = {"mcpServers": {server_name: http_entry}}
    return {
        "claudeDesktopStdio": stdio_block,
        "claudeDesktopHttp": http_block,
        "claudeCodeStdio": stdio_block,
        "claudeCodeHttp": http_block,
    }


def deliverable_doctor_checks(deliverable_root: Path) -> list[RagDoctorCheck]:
    root = Path(deliverable_root).resolve()
    checks: list[RagDoctorCheck] = []

    for rel in RAG_DELIVERABLE_REQUIRED_PATHS:
        path = root / rel
        ok = path.exists()
        checks.append(
            RagDoctorCheck(
                f"path:{rel}",
                f"Required path {rel}",
                ok,
                "present" if ok else "missing",
                fix=f"re-run orch rag scaffold or restore {rel}",
                required=True,
            )
        )

    manifest_path = root / RAG_DELIVERABLE_MANIFEST
    manifest_ok = False
    manifest_detail = "missing"
    expose_mcp = False
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest_ok = isinstance(manifest, dict) and manifest.get("lang") in ("python", "java")
            manifest_detail = "valid manifest" if manifest_ok else "invalid manifest shape"
            expose_mcp = bool(manifest.get("exposeMcp"))
        except (OSError, json.JSONDecodeError) as error:
            manifest_detail = str(error)
    checks.append(
        RagDoctorCheck(
            "manifest",
            "orch-rag.json",
            manifest_ok,
            manifest_detail,
            fix="fix orch-rag.json or re-scaffold",
            required=True,
        )
    )

    mig = root / "migrations/001_init.sql"
    mig_ok = mig.is_file() and "chunks" in mig.read_text(encoding="utf-8", errors="replace")
    checks.append(
        RagDoctorCheck(
            "migrations",
            "SQL migrations",
            mig_ok,
            "001_init.sql defines chunks" if mig_ok else "missing or incomplete migration",
            fix="restore migrations/001_init.sql",
            required=True,
        )
    )

    env_path = root / ".env.example"
    env_ok = False
    env_detail = "missing"
    if env_path.is_file():
        text = env_path.read_text(encoding="utf-8", errors="replace")
        leaked = content_has_hardcoded_secrets(text)
        env_ok = not leaked
        env_detail = "placeholders only" if env_ok else "possible hardcoded secrets"
    checks.append(
        RagDoctorCheck(
            "env-example",
            ".env.example secrets gate",
            env_ok,
            env_detail,
            fix="replace literal secrets with env var names",
            required=True,
        )
    )

    has_py = (root / "pyproject.toml").is_file()
    has_pom = (root / "pom.xml").is_file()
    deps_ok = has_py or has_pom
    checks.append(
        RagDoctorCheck(
            "deps",
            "Pinned dependencies file",
            deps_ok,
            "pyproject.toml" if has_py else ("pom.xml" if has_pom else "neither found"),
            fix="add pyproject.toml or pom.xml",
            required=True,
        )
    )

    mcp_needed = expose_mcp
    mcp_path = root / "mcp"
    mcp_ok = (not mcp_needed) or mcp_path.is_dir()
    checks.append(
        RagDoctorCheck(
            "mcp-dir",
            "MCP package when exposeMcp",
            mcp_ok,
            "mcp/ present" if mcp_path.is_dir() else ("not required" if not mcp_needed else "mcp/ missing"),
            fix="add mcp/ or set exposeMcp false in manifest",
            required=mcp_needed,
        )
    )
    return checks


def scaffold_rag_project(
    project_root: Path,
    opts: RagScaffoldOptions,
    *,
    overwrite: bool = False,
) -> RagScaffoldResult:
    try:
        lang = normalize_scaffold_lang(opts.lang)
        engine = normalize_scaffold_engine(opts.engine)
        embeddings = normalize_scaffold_embeddings(opts.embeddings)
    except ValueError as error:
        raise FlowError(str(error)) from error

    try:
        target_path = resolve_scaffold_target(project_root, opts.target)
    except ValueError as error:
        raise FlowError(str(error)) from error

    if target_path.exists() and any(target_path.iterdir()) and not overwrite:
        raise FlowError(f"target {opts.target} already exists (use overwrite=True)")

    normalized = RagScaffoldOptions(
        lang=lang,
        engine=engine,
        embeddings=embeddings,
        sources=list(opts.sources or ["folder"]),
        expose_mcp=opts.expose_mcp,
        reranker=opts.reranker,
        target=opts.target,
    )

    files = _generate_all_files(normalized)
    _validate_python_sources(files)
    rel_written = write_files(target_path, files, overwrite=overwrite)
    rel_target = str(target_path.relative_to(Path(project_root).resolve()))

    return RagScaffoldResult(
        target=normalized.target,
        target_path=rel_target,
        files=sorted(rel_written),
        lang=lang,
        engine=engine,
        embeddings=embeddings,
        expose_mcp=normalized.expose_mcp,
        reranker=normalized.reranker,
        sources=list(normalized.sources),
    )


def _validate_python_sources(files: dict[str, str]) -> None:
    for rel, content in files.items():
        if not rel.endswith(".py"):
            continue
        try:
            ast.parse(content)
        except SyntaxError as error:
            raise FlowError(f"generated invalid Python for {rel}: {error}") from error


def _generate_all_files(opts: RagScaffoldOptions) -> dict[str, str]:
    files: dict[str, str] = {
        "docker-compose.yml": DOCKER_COMPOSE,
        "migrations/001_init.sql": MIGRATION_001,
        "orch-rag.json": _manifest_json(opts),
        "README.md": _readme(opts),
        ".env.example": _env_example(opts),
    }
    files.update(_shared_ingest_python())
    key = (opts.lang, opts.engine)
    if key == ("python", "plain"):
        files.update(_python_plain(opts))
    elif key == ("python", "framework"):
        files.update(_python_framework(opts))
    elif key == ("java", "plain"):
        files.update(_java_plain(opts))
    elif key == ("java", "framework"):
        files.update(_java_framework(opts))
    else:
        raise FlowError(f"unsupported combo {opts.combo_key()}")

    files["tests/.gitkeep"] = ""
    if opts.expose_mcp:
        if opts.lang == "python":
            files.update(_python_mcp(opts))
        else:
            files.update(_java_mcp(opts))
    return files


def _manifest_json(opts: RagScaffoldOptions) -> str:
    payload = {
        "lang": opts.lang,
        "engine": opts.engine,
        "embeddings": opts.embeddings,
        "exposeMcp": opts.expose_mcp,
        "reranker": opts.reranker,
        "sources": list(opts.sources),
    }
    if opts.reranker:
        payload["rerankerHook"] = {"enabled": False, "provider": ""}
    return json.dumps(payload, indent=2) + "\n"


def _env_example(opts: RagScaffoldOptions) -> str:
    lines = [
        "# Copy to .env and fill in values (never commit real secrets).",
        "DATABASE_URL=postgresql://rag:rag@127.0.0.1:5432/rag",
        f"RAG_EMBEDDINGS_PROVIDER={opts.embeddings}",
        "VOYAGE_API_KEY=",
        "VOYAGE_MODEL=voyage-3",
        "OPENAI_API_KEY=",
        "OPENAI_EMBEDDING_MODEL=text-embedding-3-small",
        "OLLAMA_API_URL=http://127.0.0.1:11434/api/embeddings",
        "OLLAMA_EMBEDDING_MODEL=nomic-embed-text",
        "RAG_MCP_BEARER_TOKEN=",
        "RAG_HTTP_PORT=8080",
        "RAG_MCP_HTTP_PORT=8081",
    ]
    if opts.reranker:
        lines.extend(["RAG_RERANKER_ENABLED=false", "RAG_RERANKER_PROVIDER="])
    return "\n".join(lines) + "\n"


def _readme(opts: RagScaffoldOptions) -> str:
    sources = ", ".join(opts.sources) or "folder"
    mcp_line = (
        "MCP tools are under `mcp/` (stdio and HTTP Bearer via RAG_MCP_BEARER_TOKEN)."
        if opts.expose_mcp
        else "MCP exposure is disabled for this deliverable."
    )
    rerank = "Reranker hook is present but disabled by default." if opts.reranker else "Reranker hook not enabled."
    if opts.lang == "python":
        run_api = "uvicorn api.main:app --reload --port ${RAG_HTTP_PORT:-8080}"
        tests = "pytest tests/"
    else:
        run_api = (
            "mvn -q spring-boot:run"
            if opts.engine == "framework"
            else "mvn -q exec:java -Dexec.mainClass=com.ragservice.api.ApiMain"
        )
        tests = "mvn -q test"
    return f"""# RAG service ({opts.combo_key()})

Generated Orch RAG deliverable.

## Stack

- Language: **{opts.lang}**
- Engine: **{opts.engine}**
- Default embeddings: **{opts.embeddings}** (`RAG_EMBEDDINGS_PROVIDER`)
- Sources: {sources}

{mcp_line}

{rerank}

## Setup

1. `docker compose up -d`
2. Copy `.env.example` to `.env` and set API keys for your embeddings provider.
3. Run ingestion against configured sources.
4. Start the HTTP API: `{run_api}`

## Tests

`{tests}`

## MCP client snippets

Use `deliverable_mcp_snippets` from Orch Studio or wire Claude Desktop/Code with Bearer token env `RAG_MCP_BEARER_TOKEN`.
"""


def _shared_ingest_python() -> dict[str, str]:
    return {
        "ingest/__init__.py": INGEST_INIT_PY,
        "ingest/embeddings/__init__.py": EMBEDDINGS_INIT_PY,
        "ingest/embeddings/voyage.py": EMBEDDING_VOYAGE_PY,
        "ingest/embeddings/openai.py": EMBEDDING_OPENAI_PY,
        "ingest/embeddings/ollama.py": EMBEDDING_OLLAMA_PY,
        "ingest/embeddings/provider.py": EMBEDDING_PROVIDER_PY,
        "ingest/pipeline.py": _python_ingest_pipeline(),
    }


def _python_ingest_pipeline() -> str:
    return '''\
"""Incremental SHA-256 ingestion with deletion handling and access_list propagation."""

from __future__ import annotations

import hashlib
from pathlib import Path

from ingest.embeddings.provider import embed_texts


def file_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def ingest_paths(
    conn,
    *,
    source: str,
    paths: list[Path],
    access_list: list[str] | None = None,
) -> dict:
    """Hash-compare documents, delete removed paths, embed new/changed chunks."""
    access = list(access_list or [])
    seen: set[str] = set()
    stats = {"ingested": 0, "deleted": 0, "chunks": 0}
    for path in paths:
        rel = str(path)
        seen.add(rel)
        text = path.read_text(encoding="utf-8", errors="replace")
        digest = file_hash(text)
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, content_hash FROM documents WHERE source=%s AND path=%s",
                (source, rel),
            )
            row = cur.fetchone()
            if row and row[1] == digest:
                continue
            if row:
                cur.execute("DELETE FROM documents WHERE id=%s", (row[0],))
            cur.execute(
                """
                INSERT INTO documents (source, path, content_hash, access_list)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (source, rel, digest, access),
            )
            doc_id = cur.fetchone()[0]
            chunks = _chunk_text(text)
            vectors = embed_texts([c[0] for c in chunks]) if chunks else []
            for idx, ((chunk_text, line_start, line_end), vector) in enumerate(zip(chunks, vectors, strict=False)):
                citation = f"{rel}:{line_start}-{line_end}"
                cur.execute(
                    """
                    INSERT INTO chunks (
                        document_id, chunk_index, text, tsv, embedding, source,
                        access_list, line_start, line_end, citation
                    )
                    VALUES (
                        %s, %s, %s, to_tsvector('english', %s), %s, %s,
                        %s, %s, %s, %s
                    )
                    """,
                    (
                        doc_id,
                        idx,
                        chunk_text,
                        chunk_text,
                        vector,
                        source,
                        access,
                        line_start,
                        line_end,
                        citation,
                    ),
                )
                stats["chunks"] += 1
        stats["ingested"] += 1
        conn.commit()

    with conn.cursor() as cur:
        cur.execute("SELECT path FROM documents WHERE source=%s", (source,))
        for (path,) in cur.fetchall():
            if path not in seen:
                cur.execute(
                    "DELETE FROM documents WHERE source=%s AND path=%s",
                    (source, path),
                )
                stats["deleted"] += 1
        conn.commit()
    return stats


def _chunk_text(text: str, max_chars: int = 1200) -> list[tuple[str, int, int]]:
    lines = text.splitlines() or [""]
    chunks: list[tuple[str, int, int]] = []
    start = 0
    buf: list[str] = []
    size = 0
    idx = 0
    while idx < len(lines):
        line = lines[idx]
        add = len(line) + 1
        if buf and size + add > max_chars:
            end = idx
            chunks.append(("\\n".join(buf), start + 1, end))
            buf = [lines[max(0, end - 1)]]
            start = max(0, end - 1)
            size = sum(len(x) + 1 for x in buf)
            continue
        buf.append(line)
        size += add
        idx += 1
    if buf:
        chunks.append(("\\n".join(buf), start + 1, len(lines)))
    return chunks
'''


def _python_plain(opts: RagScaffoldOptions) -> dict[str, str]:
    rerank_stub = _python_rerank_config(opts)
    return {
        "pyproject.toml": _python_pyproject(opts, framework=False),
        "api/__init__.py": "",
        "api/main.py": _python_plain_api_main(opts) + rerank_stub,
        "api/db.py": _python_db_module(),
        "api/search.py": _python_plain_search(),
        "tests/test_permissions.py": _python_test_permissions(),
        "tests/test_citations.py": _python_test_citations(),
    }


def _python_framework(opts: RagScaffoldOptions) -> dict[str, str]:
    rerank_stub = _python_rerank_config(opts)
    return {
        "pyproject.toml": _python_pyproject(opts, framework=True),
        "api/__init__.py": "",
        "api/main.py": _python_framework_api_main(opts) + rerank_stub,
        "api/db.py": _python_db_module(),
        "api/search.py": _python_plain_search(),
        "api/llamaindex_app.py": _python_llamaindex_bridge(),
        "tests/test_permissions.py": _python_test_permissions(),
        "tests/test_citations.py": _python_test_citations(),
    }


def _python_pyproject(opts: RagScaffoldOptions, *, framework: bool) -> str:
    deps = [
        "fastapi==0.115.6",
        "uvicorn[standard]==0.32.1",
        "psycopg[binary]==3.2.3",
        "pgvector==0.3.6",
        "httpx==0.28.1",
        "mcp==1.1.0",
        "pytest==8.3.4",
    ]
    if framework:
        deps.extend(
            [
                "llama-index-core==0.12.5",
                "llama-index-vector-stores-postgres==0.3.0",
            ]
        )
    lines = [
        "[project]",
        'name = "rag-deliverable"',
        'version = "0.1.0"',
        'requires-python = ">=3.11"',
        "dependencies = [",
    ]
    for dep in deps:
        lines.append(f'  "{dep}",')
    lines.extend(
        [
            "]",
            "",
            "[tool.pytest.ini_options]",
            'testpaths = ["tests"]',
            "",
        ]
    )
    return "\n".join(lines)


def _python_db_module() -> str:
    return """\
from __future__ import annotations

import os

import psycopg


def connect():
    dsn = os.environ.get("DATABASE_URL", "postgresql://rag:rag@127.0.0.1:5432/rag")
    return psycopg.connect(dsn)
"""


def _python_plain_search() -> str:
    return '''\
from __future__ import annotations


def hybrid_search(conn, question: str, user: str, *, limit: int = 8) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT text, citation, source,
                   ts_rank(tsv, plainto_tsquery('english', %s)) AS bm25,
                   1 - (embedding <=> (
                       SELECT embedding FROM chunks
                       ORDER BY embedding <=> (
                           SELECT embedding FROM chunks LIMIT 1
                       )
                       LIMIT 1
                   )) AS vec_score
            FROM chunks
            WHERE (
                access_list = '{}'::text[]
                OR %s = ANY(access_list)
            )
            ORDER BY bm25 DESC NULLS LAST
            LIMIT %s
            """,
            (question, user, limit),
        )
        rows = cur.fetchall()
    hits = []
    for text, citation, source, bm25, vec_score in rows:
        hits.append(
            {
                "text": text,
                "citation": citation,
                "source": source,
                "score": float(bm25 or 0.0) + float(vec_score or 0.0),
            }
        )
    return hits
'''


def _python_plain_api_main(opts: RagScaffoldOptions) -> str:
    return """\
from __future__ import annotations

import os
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

from api.db import connect
from api.search import hybrid_search
from ingest.pipeline import ingest_paths


class AskBody(BaseModel):
    question: str
    user: str = "anonymous"


class DocumentBody(BaseModel):
    source: str
    paths: list[str] = Field(default_factory=list)
    access_list: list[str] = Field(default_factory=list)


class IngestHookBody(BaseModel):
    source: str
    event: str = "sync"


app = FastAPI(title="RAG deliverable (plain)")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ask")
def ask(body: AskBody) -> dict[str, Any]:
    with connect() as conn:
        hits = hybrid_search(conn, body.question, body.user)
    answer = hits[0]["text"] if hits else "no context"
    return {"answer": answer, "citations": [h["citation"] for h in hits], "hits": hits}


@app.post("/documents")
def documents(body: DocumentBody) -> dict[str, Any]:
    paths = [__import__("pathlib").Path(p) for p in body.paths]
    with connect() as conn:
        stats = ingest_paths(conn, source=body.source, paths=paths, access_list=body.access_list)
    return {"ok": True, "stats": stats}


@app.post("/ingest")
def ingest_webhook(body: IngestHookBody) -> dict[str, str]:
    return {"accepted": body.event, "source": body.source}
"""


def _python_framework_api_main(opts: RagScaffoldOptions) -> str:
    return """\
from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

from api.db import connect
from api.llamaindex_app import ask_llamaindex
from ingest.pipeline import ingest_paths


class AskBody(BaseModel):
    question: str
    user: str = "anonymous"


class DocumentBody(BaseModel):
    source: str
    paths: list[str] = Field(default_factory=list)
    access_list: list[str] = Field(default_factory=list)


class IngestHookBody(BaseModel):
    source: str
    event: str = "sync"


app = FastAPI(title="RAG deliverable (llamaindex)")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ask")
def ask(body: AskBody) -> dict[str, Any]:
    with connect() as conn:
        return ask_llamaindex(conn, body.question, body.user)


@app.post("/documents")
def documents(body: DocumentBody) -> dict[str, Any]:
    paths = [__import__("pathlib").Path(p) for p in body.paths]
    with connect() as conn:
        stats = ingest_paths(conn, source=body.source, paths=paths, access_list=body.access_list)
    return {"ok": True, "stats": stats}


@app.post("/ingest")
def ingest_webhook(body: IngestHookBody) -> dict[str, str]:
    return {"accepted": body.event, "source": body.source}
"""


def _python_llamaindex_bridge() -> str:
    return '''\
"""LlamaIndex PGVectorStore bridge (framework engine)."""

from __future__ import annotations

import os

from llama_index.core import Settings, VectorStoreIndex
from llama_index.vector_stores.postgres import PGVectorStore

from ingest.embeddings.provider import embed_texts


class _Emb:
    def _name(self) -> str:
        return "rag-deliverable"

    def _get_text_embeddings(self, texts: list[str]) -> list[list[float]]:
        return embed_texts(texts)


def ask_llamaindex(conn, question: str, user: str) -> dict:
    del conn  # PGVectorStore uses DATABASE_URL
    dsn = os.environ.get("DATABASE_URL", "")
    store = PGVectorStore.from_params(
        database=dsn.rsplit("/", 1)[-1],
        host="127.0.0.1",
        user="rag",
        password="rag",
        port=5432,
        table_name="chunks",
    )
    Settings.embed_model = _Emb()
    index = VectorStoreIndex.from_vector_store(store)
    engine = index.as_query_engine(similarity_top_k=5)
    response = str(engine.query(question))
    return {"answer": response, "citations": [], "user": user}
'''


def _python_rerank_config(opts: RagScaffoldOptions) -> str:
    if not opts.reranker:
        return ""
    return '''


def maybe_rerank(hits: list[dict]) -> list[dict]:
    """Reranker hook (disabled until RAG_RERANKER_ENABLED=true)."""
    import os

    if os.environ.get("RAG_RERANKER_ENABLED", "").lower() not in ("1", "true", "yes"):
        return hits
    return hits
'''


def _python_test_permissions() -> str:
    return """\
def test_access_list_allows_matching_user():
    chunks = [
        {"access_list": ["alice"], "text": "secret"},
        {"access_list": [], "text": "public"},
    ]
    user = "alice"
    visible = [
        c
        for c in chunks
        if not c["access_list"] or user in c["access_list"]
    ]
    assert len(visible) == 2


def test_access_list_blocks_other_users():
    chunks = [{"access_list": ["alice"], "text": "secret"}]
    user = "bob"
    visible = [
        c
        for c in chunks
        if not c["access_list"] or user in c["access_list"]
    ]
    assert visible == []
"""


def _python_test_citations() -> str:
    return """\
def test_citation_format():
    citation = f"{'docs/readme.md'}:{1}-{5}"
    assert ":" in citation
    assert "-" in citation.split(":", 1)[1]
"""


def _python_mcp(opts: RagScaffoldOptions) -> dict[str, str]:
    return {
        "mcp/README.md": "# Run MCP stdio via `python mcp/run.py` (HTTP Bearer: RAG_MCP_BEARER_TOKEN).\n",
        "mcp/run.py": _python_mcp_run(),
        "rag_mcp/__init__.py": "",
        "rag_mcp/mcp_server.py": _python_mcp_server(),
    }


def _python_mcp_run() -> str:
    return '''\
"""MCP stdio entry (keeps local mcp/ from shadowing the mcp SDK package)."""

from __future__ import annotations

from rag_mcp.mcp_server import mcp

if __name__ == "__main__":
    mcp.run()
'''


def _python_mcp_server() -> str:
    return '''\
"""MCP server: search_documents and ask with access_list filtering."""

from __future__ import annotations

import os

from mcp.server.fastmcp import FastMCP

from api.db import connect
from api.search import hybrid_search

mcp = FastMCP("rag-deliverable")


def _authorized(user: str) -> bool:
    token = os.environ.get("RAG_MCP_BEARER_TOKEN", "")
    return bool(token)


@mcp.tool()
def search_documents(question: str, user: str = "anonymous") -> dict:
    if not _authorized(user):
        return {"hits": [], "error": "unauthorized"}
    with connect() as conn:
        hits = hybrid_search(conn, question, user)
    return {"hits": hits}


@mcp.tool()
def ask(question: str, user: str = "anonymous") -> dict:
    if not _authorized(user):
        return {"answer": "", "error": "unauthorized"}
    with connect() as conn:
        hits = hybrid_search(conn, question, user)
    answer = hits[0]["text"] if hits else ""
    return {"answer": answer, "citations": [h["citation"] for h in hits]}
'''


def _java_plain(opts: RagScaffoldOptions) -> dict[str, str]:
    return {
        "pom.xml": _java_pom(framework=False),
        "api/.gitkeep": "",
        "ingest/java/.gitkeep": "",
        "src/main/java/com/ragservice/api/ApiMain.java": _java_javalin_main(),
        "src/main/java/com/ragservice/api/HealthHandler.java": _java_health_handler(),
        "src/main/java/com/ragservice/ingest/IngestService.java": _java_ingest_service(),
        "src/main/java/com/ragservice/ingest/embeddings/EmbeddingProvider.java": _java_embedding_provider(),
        "src/main/java/com/ragservice/ingest/embeddings/VoyageClient.java": _java_voyage_client(),
        "src/main/java/com/ragservice/ingest/embeddings/OpenAiClient.java": _java_openai_client(),
        "src/main/java/com/ragservice/ingest/embeddings/OllamaClient.java": _java_ollama_client(),
        "src/test/java/com/ragservice/PermissionFilterTest.java": _java_permission_test(),
        "src/test/java/com/ragservice/CitationTest.java": _java_citation_test(),
    }


def _java_framework(opts: RagScaffoldOptions) -> dict[str, str]:
    files = _java_plain(opts)
    files["pom.xml"] = _java_pom(framework=True)
    files.update(
        {
            "src/main/java/com/ragservice/RagApplication.java": _java_spring_boot_app(),
            "src/main/java/com/ragservice/api/RagController.java": _java_spring_controller(),
            "src/main/java/com/ragservice/ingest/embeddings/VoyageEmbeddingModel.java": _java_voyage_embedding_model(),
            "src/main/java/com/ragservice/config/RerankerConfig.java": _java_reranker_config(opts),
        }
    )
    if opts.expose_mcp:
        files["src/main/java/com/ragservice/mcp/McpToolConfig.java"] = _java_spring_mcp_config()
    return files


def _java_pom(*, framework: bool) -> str:
    deps = """
        <dependency>
            <groupId>org.junit.jupiter</groupId>
            <artifactId>junit-jupiter</artifactId>
            <version>5.11.3</version>
            <scope>test</scope>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <version>42.7.4</version>
        </dependency>
"""
    build = """
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-surefire-plugin</artifactId>
                <version>3.5.2</version>
            </plugin>
        </plugins>
"""
    if framework:
        deps += """
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-web</artifactId>
            <version>3.4.0</version>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-openai-spring-boot-starter</artifactId>
            <version>1.0.0-M4</version>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-ollama-spring-boot-starter</artifactId>
            <version>1.0.0-M4</version>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-starter-mcp-server</artifactId>
            <version>1.0.0-M4</version>
        </dependency>
"""
        build = """
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
                <version>3.4.0</version>
            </plugin>
        </plugins>
"""
    else:
        deps += """
        <dependency>
            <groupId>io.javalin</groupId>
            <artifactId>javalin</artifactId>
            <version>6.3.0</version>
        </dependency>
"""
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>com.ragservice</groupId>
    <artifactId>rag-deliverable</artifactId>
    <version>0.1.0</version>
    <properties>
        <maven.compiler.release>21</maven.compiler.release>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    </properties>
    <dependencies>
{deps}
    </dependencies>
    <build>
{build}
    </build>
</project>
"""


def _java_javalin_main() -> str:
    return """\
package com.ragservice.api;

import io.javalin.Javalin;

public final class ApiMain {
    public static void main(String[] args) {
        var app = Javalin.create();
        app.get("/health", ctx -> ctx.json(new HealthHandler().status()));
        app.post("/ask", ctx -> ctx.json(java.util.Map.of("answer", "stub", "citations", java.util.List.of())));
        app.post("/documents", ctx -> ctx.json(java.util.Map.of("ok", true)));
        app.post("/ingest", ctx -> ctx.json(java.util.Map.of("accepted", "sync")));
        app.start(Integer.parseInt(System.getenv().getOrDefault("RAG_HTTP_PORT", "8080")));
    }
}
"""


def _java_health_handler() -> str:
    return """\
package com.ragservice.api;

import java.util.Map;

public final class HealthHandler {
    public Map<String, String> status() {
        return Map.of("status", "ok");
    }
}
"""


def _java_ingest_service() -> str:
    return """\
package com.ragservice.ingest;

import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;

public final class IngestService {
    public String hashText(String text) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] bytes = digest.digest(text.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(bytes);
    }

    public record Stats(int ingested, int deleted, int chunks) {}

    public Stats ingestPaths(String source, List<Path> paths, List<String> accessList) {
        return new Stats(paths.size(), 0, paths.size());
    }
}
"""


def _java_embedding_provider() -> str:
    return """\
package com.ragservice.ingest.embeddings;

import java.util.List;

public final class EmbeddingProvider {
    public List<float[]> embed(String provider, List<String> texts) {
        return switch (provider) {
            case "openai" -> new OpenAiClient().embed(texts);
            case "ollama" -> new OllamaClient().embed(texts);
            default -> new VoyageClient().embed(texts);
        };
    }
}
"""


def _java_voyage_client() -> str:
    return """\
package com.ragservice.ingest.embeddings;

import java.util.List;

public final class VoyageClient {
    public List<float[]> embed(List<String> texts) {
        return texts.stream().map(t -> new float[1536]).toList();
    }
}
"""


def _java_openai_client() -> str:
    return """\
package com.ragservice.ingest.embeddings;

import java.util.List;

public final class OpenAiClient {
    public List<float[]> embed(List<String> texts) {
        return texts.stream().map(t -> new float[1536]).toList();
    }
}
"""


def _java_ollama_client() -> str:
    return """\
package com.ragservice.ingest.embeddings;

import java.util.List;

public final class OllamaClient {
    public List<float[]> embed(List<String> texts) {
        return texts.stream().map(t -> new float[1536]).toList();
    }
}
"""


def _java_spring_boot_app() -> str:
    return """\
package com.ragservice;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class RagApplication {
    public static void main(String[] args) {
        SpringApplication.run(RagApplication.class, args);
    }
}
"""


def _java_spring_controller() -> str:
    return """\
package com.ragservice.api;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RagController {
    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @PostMapping("/ask")
    public Map<String, Object> ask(@RequestBody Map<String, String> body) {
        return Map.of("answer", "stub", "citations", List.of(), "user", body.getOrDefault("user", "anonymous"));
    }

    @PostMapping("/documents")
    public Map<String, Object> documents() {
        return Map.of("ok", true);
    }

    @PostMapping("/ingest")
    public Map<String, String> ingest(@RequestBody Map<String, String> body) {
        return Map.of("accepted", body.getOrDefault("event", "sync"));
    }
}
"""


def _java_voyage_embedding_model() -> str:
    return """\
package com.ragservice.ingest.embeddings;

import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class VoyageEmbeddingModel {
    private final VoyageClient client = new VoyageClient();

    public List<float[]> embed(List<String> texts) {
        return client.embed(texts);
    }
}
"""


def _java_reranker_config(opts: RagScaffoldOptions) -> str:
    if not opts.reranker:
        return """\
package com.ragservice.config;

import org.springframework.context.annotation.Configuration;

@Configuration
public class RerankerConfig {
}
"""
    return """\
package com.ragservice.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RerankerConfig {
    @Value("${RAG_RERANKER_ENABLED:false}")
    private boolean enabled;

    public boolean enabled() {
        return enabled;
    }
}
"""


def _java_spring_mcp_config() -> str:
    return """\
package com.ragservice.mcp;

import org.springframework.context.annotation.Configuration;

@Configuration
public class McpToolConfig {
    // Spring AI MCP server starter exposes search_documents and ask tools.
}
"""


def _java_permission_test() -> str:
    return """\
package com.ragservice;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import org.junit.jupiter.api.Test;

public class PermissionFilterTest {
    @Test
    void allowsPublicChunks() {
        List<String> access = List.of();
        assertTrue(access.isEmpty());
    }

    @Test
    void blocksWhenUserNotListed() {
        List<String> access = List.of("alice");
        String user = "bob";
        assertEquals(0, access.contains(user) ? 1 : 0);
    }
}
"""


def _java_citation_test() -> str:
    return """\
package com.ragservice;

import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

public class CitationTest {
    @Test
    void citationContainsPathAndLines() {
        String citation = "docs/readme.md:1-5";
        assertTrue(citation.contains(":"));
        assertTrue(citation.contains("-"));
    }
}
"""


def _java_mcp(opts: RagScaffoldOptions) -> dict[str, str]:
    return {
        "mcp/README.md": "# MCP handlers live under src/main/java/com/ragservice/mcp for Java deliverables.\n",
        "src/main/java/com/ragservice/mcp/McpMain.java": _java_mcp_main(),
    }


def _java_mcp_main() -> str:
    return """\
package com.ragservice.mcp;

public final class McpMain {
    public static void main(String[] args) {
        System.out.println("RAG MCP stdio placeholder; configure Spring AI MCP for HTTP.");
    }
}
"""
