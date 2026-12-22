"""Phase 4 RAG source adapters, uploads, ingest, SSRF, SQL gate, and skill presence."""

import os
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest import mock

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from fastapi.testclient import TestClient

from orchstudio.application.errors import FlowError
from orchstudio.domain.rag import RagSource
from orchstudio.infrastructure.rag import RagService
from orchstudio.infrastructure.rag_adapters import (
    FolderAdapter,
    SqlAdapter,
    WebAdapter,
    assert_read_only_sql,
    safe_fetch_url,
)
from orchstudio.infrastructure.rag_doctor import rag_doctor
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


class RagAdaptersTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "repo"
        self.root.mkdir()
        (self.root / ".orch").mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def test_folder_adapter_hashes_and_ignore(self):
        (self.root / "docs").mkdir()
        (self.root / "docs" / "a.md").write_text("hello folder adapter\n", encoding="utf-8")
        (self.root / "docs" / "secret.txt").write_text("skip", encoding="utf-8")
        (self.root / ".orch" / "rag.ignore").write_text("docs/secret.txt\n", encoding="utf-8")
        src = RagSource("fld", "folder", "docs", path="docs")
        from orchstudio.infrastructure.rag_adapters import RagAdapterContext, load_rag_ignore_at

        ctx = RagAdapterContext(self.root, load_rag_ignore_at(self.root))
        items = FolderAdapter(src, ctx).list_items()
        paths = {i.path for i in items}
        self.assertIn("docs/a.md", paths)
        self.assertNotIn("docs/secret.txt", paths)

    def test_sql_read_only_gate(self):
        with self.assertRaises(FlowError):
            assert_read_only_sql("DELETE FROM users")
        with self.assertRaises(FlowError):
            assert_read_only_sql("SELECT 1; DROP TABLE x")
        assert_read_only_sql("SELECT id, name FROM items WHERE active = 1")

    def test_sql_adapter_uses_env_only(self):
        db = self.root / "data.db"
        import sqlite3

        conn = sqlite3.connect(db)
        conn.execute("CREATE TABLE t (id INTEGER, label TEXT)")
        conn.execute("INSERT INTO t VALUES (1, 'alpha')")
        conn.commit()
        conn.close()
        os.environ["ORCH_TEST_RAG_DSN"] = str(db)
        src = RagSource("sql1", "sql", "db", extra={"dsnEnv": "ORCH_TEST_RAG_DSN", "query": "SELECT * FROM t"})
        from orchstudio.infrastructure.rag_adapters import RagAdapterContext

        ctx = RagAdapterContext(self.root, [])
        text = SqlAdapter(src, ctx).fetch_content("query-result")
        self.assertIn("alpha", text)

    def test_web_ssrf_rejects_localhost(self):
        with self.assertRaises(FlowError):
            safe_fetch_url("http://127.0.0.1/secret")

    def test_upload_and_webhook_endpoints(self):
        svc = RagService(self.root)
        svc.enable_internal()
        svc.index.add_source({"kind": "webhook", "id": "hook1", "name": "Hook"}, mcp_registry=None)
        run = svc.index.save_upload_document("note.md", "# Upload\n\nuploaded corpus phrase\n")
        self.assertTrue(run.ok)
        hits = svc.index.search("uploaded corpus", limit=3)
        self.assertTrue(hits)
        ingest = svc.index.apply_webhook_ingest(
            "hook1",
            {"upsert": [{"id": "ext-1", "text": "webhook push unique phrase"}]},
        )
        self.assertTrue(ingest.ok)
        hits2 = svc.index.search("webhook push unique", limit=3)
        self.assertTrue(hits2)

    def test_failure_isolation_between_sources(self):
        (self.root / "docs").mkdir()
        (self.root / "docs" / "ok.md").write_text("isolation ok phrase\n", encoding="utf-8")
        svc = RagService(self.root)
        svc.enable_internal()
        svc.index.add_source({"kind": "folder", "path": "docs", "name": "docs"})
        svc.index.add_source(
            {
                "kind": "web",
                "id": "bad-web",
                "name": "bad",
                "url": "http://127.0.0.1/nope",
            }
        )
        runs = svc.sync_all()
        self.assertGreaterEqual(len(runs), 2)
        folder_run = next(r for r in runs if r.source_id != "bad-web")
        self.assertTrue(folder_run.ok)
        self.assertTrue(svc.index.search("isolation ok", limit=2))

    def test_schedule_doctor_warns_overdue(self):
        svc = RagService(self.root)
        svc.enable_internal()
        cfg = svc.index.load_config()
        cfg.sources = [
            RagSource(
                "daily-docs",
                "folder",
                "docs",
                True,
                "docs",
                {"schedule": "daily", "lastRunAt": "2020-01-01T00:00:00Z", "lastError": ""},
            )
        ]
        svc.index.save_config(cfg)
        checks = {c.key: c for c in rag_doctor(self.root)}
        self.assertIn("rag-schedule", checks)
        self.assertFalse(checks["rag-schedule"].ok)

    def test_rag_skill_present(self):
        skill = STUDIO_ROOT / ".claude" / "skills" / "rag" / "SKILL.md"
        self.assertTrue(skill.is_file())
        body = skill.read_text(encoding="utf-8")
        self.assertIn("propose", body.lower())
        self.assertIn("orch rag source add", body)


FAKE_MCP = textwrap.dedent(
    """
    import json, sys
    for line in sys.stdin:
        msg = json.loads(line)
        if "id" not in msg:
            continue
        if msg["method"] == "initialize":
            result = {"protocolVersion": "2025-06-18", "capabilities": {}, "serverInfo": {"name": "t"}}
        elif msg["method"] == "tools/list":
            result = {"tools": [{"name": "get_doc", "annotations": {"readOnlyHint": True}}]}
        elif msg["method"] == "tools/call":
            result = {"content": [{"type": "text", "text": "mcp adapter unified phrase"}]}
        else:
            result = {}
        print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}), flush=True)
    """
)


class RagAdapterApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        (self.repo.path / "docs").mkdir(parents=True, exist_ok=True)
        (self.repo.path / "docs" / "api.md").write_text("# API\n\ndocument upload api test\n", encoding="utf-8")
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        import socket

        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home"), "ORCH_SECRETS_BACKEND": "memory"}
        self.studio = Studio(self.port, self.env)
        self.client = TestClient(create_app(self.studio))
        self.headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"}
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})

    def tearDown(self):
        os.chdir(self.cwd)

    def test_documents_and_ingest_routes(self):
        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        self.client.post(f"/api/projects/{pid}/rag/enable", headers=self.headers, json={})
        added = self.client.post(
            f"/api/projects/{pid}/rag/sources",
            headers=self.headers,
            json={"kind": "webhook", "id": "wh", "name": "Webhook"},
        )
        self.assertEqual(200, added.status_code)
        doc = self.client.post(
            f"/api/projects/{pid}/rag/documents",
            headers=self.headers,
            json={"filename": "x.md", "text": "posted document phrase"},
        )
        self.assertEqual(200, doc.status_code)
        ingest = self.client.post(
            f"/api/projects/{pid}/rag/ingest",
            headers=self.headers,
            json={"sourceId": "wh", "upsert": [{"id": "1", "text": "ingest route phrase"}]},
        )
        self.assertEqual(200, ingest.status_code)
        search = self.client.get(
            f"/api/projects/{pid}/rag/search",
            headers=self.headers,
            params={"q": "ingest route"},
        )
        self.assertEqual(200, search.status_code)
        self.assertTrue(search.json().get("hits"))


class RagWebAdapterMockTest(unittest.TestCase):
    def test_web_adapter_fetches_with_mock(self):
        root = Path(tempfile.mkdtemp())
        src = RagSource("w", "web", "site", extra={"url": "https://example.com/page"})
        from orchstudio.infrastructure.rag_adapters import RagAdapterContext

        ctx = RagAdapterContext(Path(root), [])
        adapter = WebAdapter(src, ctx)
        with mock.patch(
            "orchstudio.infrastructure.rag_adapters.safe_fetch_url",
            return_value=b"<html><body><p>mocked web text</p></body></html>",
        ):
            text = adapter.fetch_content("https://example.com/page")
        self.assertIn("mocked web text", text)
