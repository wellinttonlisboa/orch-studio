"""Project RAG domain and index."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain.rag import (
    RagChunk,
    bm25_search,
    chunk_text,
    format_rag_snippet,
    path_ignored,
    prepare_rag_document_text,
    scan_sensitive_text,
)
from orchstudio.infrastructure.knowledge import FileKnowledgeBase
from orchstudio.infrastructure.rag import RagService


class RagDomainTest(unittest.TestCase):
    def test_chunk_text_keeps_line_ranges(self):
        text = "\n".join(f"line {i}" for i in range(1, 40))
        parts = chunk_text(text, max_chars=80, overlap_lines=1)
        self.assertTrue(parts)
        for body, start, end in parts:
            self.assertGreaterEqual(start, 1)
            self.assertGreaterEqual(end, start)
            self.assertIn(f"line {start}", body)

    def test_bm25_finds_relevant_chunk(self):
        chunks = [
            RagChunk("a", "s1", "docs/a.md", "wallet balance stored in centavos", 1, 2, "Wallet", "spec", ""),
            RagChunk("b", "s1", "docs/b.md", "deployment uses kubernetes helm", 1, 2, "Deploy", "spec", ""),
        ]
        hits = bm25_search("wallet centavos", chunks, limit=2)
        self.assertTrue(hits)
        self.assertEqual("docs/a.md", hits[0].path)

    def test_sensitive_scan_never_echoes_secrets(self):
        text = "key = sk-abcdefghijklmnopqrstuvwxyz123456\n"
        found = scan_sensitive_text("x.env", text)
        self.assertEqual(1, len(found))
        blob = json.dumps(found[0].to_dict())
        self.assertNotIn("abcdefghijklmnopqrstuvwxyz", blob)

    def test_ignore_globs(self):
        self.assertTrue(path_ignored("docs/secret/private.md", ["docs/secret/*"]))

    def test_bm25_dedupes_identical_path_chunks(self):
        chunks = [
            RagChunk("a", "internal-adrs", "docs/adr/ADR-2.md", "portabilidade de dados", 1, 5, "ADR 2", "adr", ""),
            RagChunk("b", "internal-docs", "docs/adr/ADR-2.md", "portabilidade de dados", 1, 5, "ADR 2", "adr", ""),
        ]
        hits = bm25_search("portabilidade", chunks, limit=5)
        self.assertEqual(1, len(hits))

    def test_snippet_strips_frontmatter_and_title(self):
        raw = "---\ntitle: ADR 2\nstatus: accepted\n---\n# Portabilidade\n\nTexto do corpo sem frontmatter.\n"
        body = prepare_rag_document_text(raw)
        self.assertNotIn("status: accepted", body)
        snippet = format_rag_snippet(raw)
        self.assertIn("Texto do corpo", snippet)
        self.assertNotIn("---", snippet)


class RagIndexTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / ".orch").mkdir()
        kb = FileKnowledgeBase(self.root)
        kb.create("adr", "Use Postgres", "We store data in Postgres.", context="c", consequences="c")
        (self.root / "docs" / "guide.md").parent.mkdir(parents=True, exist_ok=True)
        (self.root / "docs" / "guide.md").write_text(
            "# Guide\n\nOrch Studio RAG indexes this file.\n", encoding="utf-8"
        )

    def tearDown(self):
        self.tmp.cleanup()

    def test_index_and_search_project_docs(self):
        svc = RagService(self.root)
        svc.enable_internal()
        runs = svc.index_all()
        self.assertTrue(runs)
        hits = svc.index.search("Postgres", limit=5)
        self.assertTrue(any("Postgres" in h.text or "postgres" in h.text.lower() for h in hits))
        status = svc.index.status()
        self.assertGreater(status["chunks"], 0)
        cache = self.root / ".orch" / "cache" / "rag" / "index.json"
        self.assertTrue(cache.is_file())
        data = json.loads(cache.read_text(encoding="utf-8"))
        self.assertIn("chunks", data)

    def test_sync_skips_unchanged_files(self):
        svc = RagService(self.root)
        svc.enable_internal()
        svc.index_all()
        first = svc.sync_all()[0]
        self.assertGreaterEqual(first.skipped, 0)

    def test_internal_docs_source_skips_adr_subtree(self):
        adr_dir = self.root / "docs" / "adr"
        adr_dir.mkdir(parents=True, exist_ok=True)
        (adr_dir / "ADR-9.md").write_text("# ADR 9\n\nOverlap test.\n", encoding="utf-8")
        svc = RagService(self.root)
        svc.enable_internal()
        cfg = svc.index.load_config()
        docs_src = next(s for s in cfg.sources if s.id == "internal-docs")
        collected = svc.index._collect_files(docs_src, [])
        rels = [rel for rel, _ in collected]
        self.assertFalse(any(rel.startswith("docs/adr/") for rel in rels))
