"""Shared static assets for RAG deliverable scaffolding."""

from __future__ import annotations

DOCKER_COMPOSE = """\
services:
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-rag}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-rag}
      POSTGRES_DB: ${POSTGRES_DB:-rag}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - rag_pgdata:/var/lib/postgresql/data
      - ./migrations:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  rag_pgdata:
"""

MIGRATION_001 = """\
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id BIGSERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    path TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    access_list TEXT[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (source, path)
);

CREATE TABLE IF NOT EXISTS chunks (
    id BIGSERIAL PRIMARY KEY,
    document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    text TEXT NOT NULL,
    tsv TSVECTOR,
    embedding vector(1536),
    source TEXT NOT NULL,
    access_list TEXT[] NOT NULL DEFAULT '{}',
    line_start INTEGER,
    line_end INTEGER,
    citation TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING GIN (tsv);
CREATE INDEX IF NOT EXISTS chunks_embedding_idx ON chunks USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    id BIGSERIAL PRIMARY KEY,
    source TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    files_seen INTEGER NOT NULL DEFAULT 0,
    files_ingested INTEGER NOT NULL DEFAULT 0,
    files_deleted INTEGER NOT NULL DEFAULT 0,
    chunks_written INTEGER NOT NULL DEFAULT 0,
    ok BOOLEAN NOT NULL DEFAULT TRUE,
    errors TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS gaps (
    id TEXT PRIMARY KEY,
    query TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    note TEXT NOT NULL DEFAULT ''
);
"""

EMBEDDING_VOYAGE_PY = '''\
"""Voyage embeddings HTTP adapter."""

from __future__ import annotations

import os

import httpx

VOYAGE_URL = os.environ.get("VOYAGE_API_URL", "https://api.voyageai.com/v1/embeddings")
VOYAGE_MODEL = os.environ.get("VOYAGE_MODEL", "voyage-3")


def embed_texts(texts: list[str]) -> list[list[float]]:
    api_key = os.environ.get("VOYAGE_API_KEY", "")
    if not api_key:
        raise RuntimeError("VOYAGE_API_KEY is not set")
    payload = {"input": texts, "model": VOYAGE_MODEL}
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    with httpx.Client(timeout=60.0) as client:
        response = client.post(VOYAGE_URL, json=payload, headers=headers)
        response.raise_for_status()
        body = response.json()
    data = body.get("data") or []
    return [row["embedding"] for row in sorted(data, key=lambda row: row.get("index", 0))]
'''

EMBEDDING_OPENAI_PY = '''\
"""OpenAI embeddings adapter."""

from __future__ import annotations

import os

import httpx

OPENAI_URL = os.environ.get("OPENAI_API_URL", "https://api.openai.com/v1/embeddings")
OPENAI_MODEL = os.environ.get("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small")


def embed_texts(texts: list[str]) -> list[list[float]]:
    api_key = os.environ.get("OPENAI_API_KEY", "")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not set")
    payload = {"input": texts, "model": OPENAI_MODEL}
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    with httpx.Client(timeout=60.0) as client:
        response = client.post(OPENAI_URL, json=payload, headers=headers)
        response.raise_for_status()
        body = response.json()
    data = body.get("data") or []
    return [row["embedding"] for row in sorted(data, key=lambda row: row.get("index", 0))]
'''

EMBEDDING_OLLAMA_PY = '''\
"""Ollama embeddings adapter."""

from __future__ import annotations

import os

import httpx

OLLAMA_URL = os.environ.get("OLLAMA_API_URL", "http://127.0.0.1:11434/api/embeddings")
OLLAMA_MODEL = os.environ.get("OLLAMA_EMBEDDING_MODEL", "nomic-embed-text")


def embed_texts(texts: list[str]) -> list[list[float]]:
    vectors: list[list[float]] = []
    with httpx.Client(timeout=120.0) as client:
        for text in texts:
            response = client.post(OLLAMA_URL, json={"model": OLLAMA_MODEL, "prompt": text})
            response.raise_for_status()
            vectors.append(response.json()["embedding"])
    return vectors
'''

EMBEDDING_PROVIDER_PY = '''\
"""Select embeddings provider via RAG_EMBEDDINGS_PROVIDER."""

from __future__ import annotations

import os

from ingest.embeddings import ollama, openai, voyage

_PROVIDERS = {
    "voyage": voyage.embed_texts,
    "openai": openai.embed_texts,
    "ollama": ollama.embed_texts,
}


def embed_texts(texts: list[str]) -> list[list[float]]:
    name = (os.environ.get("RAG_EMBEDDINGS_PROVIDER") or "voyage").strip().lower()
    fn = _PROVIDERS.get(name)
    if not fn:
        raise RuntimeError(f"unsupported RAG_EMBEDDINGS_PROVIDER: {name}")
    return fn(texts)
'''

INGEST_INIT_PY = '''\
"""Incremental document ingestion package."""
'''

EMBEDDINGS_INIT_PY = '''\
"""Embedding provider adapters."""
'''
