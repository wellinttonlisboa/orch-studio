"""MCP as RAG source, expose API, and doctor checks."""

import json
import os
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from fastapi.testclient import TestClient

from orchstudio.application.errors import FlowError
from orchstudio.infrastructure.mcp import McpRegistry
from orchstudio.infrastructure.rag import RagService
from orchstudio.infrastructure.rag_doctor import rag_doctor
from orchstudio.infrastructure.secrets import SecretStore
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.rag_api import rag_expose_get_view, rag_expose_post_view
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


class Clock:
    def now(self):
        return "2026-12-22T12:00:00Z"


FAKE_DOC = textwrap.dedent(
    """
    import json, sys
    for line in sys.stdin:
        msg = json.loads(line)
        if "id" not in msg:
            continue
        if msg["method"] == "initialize":
            result = {"protocolVersion": "2025-06-18", "capabilities": {}, "serverInfo": {"name": "doc"}}
        elif msg["method"] == "tools/list":
            result = {"tools": [
                {"name": "get_doc", "description": "Read", "annotations": {"readOnlyHint": True}},
                {"name": "delete_doc", "description": "Delete"},
            ]}
        elif msg["method"] == "tools/call":
            result = {"content": [{"type": "text", "text": "payment ledger uses double-entry accounting"}]}
        else:
            result = {}
        print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}), flush=True)
    """
)


class RagMcpSourceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / "repo"
        self.home = Path(self.tmp.name) / "home"
        self.root.mkdir()
        self.env = {**os.environ, "HOME": str(self.home), "ORCH_SECRETS_BACKEND": "memory", "ORCH_HOME": str(self.home)}
        self.script = self.root / "fake_doc_mcp.py"
        self.script.write_text(FAKE_DOC, encoding="utf-8")
        secrets = SecretStore(self.home, self.env)
        self.registry = McpRegistry(self.root, self.env, Clock(), secrets=secrets)

    def tearDown(self):
        self.tmp.cleanup()

    def test_mcp_source_ingestion_and_write_tool_rejected(self):
        from orchstudio.domain.mcp import McpServer

        self.registry.add(McpServer("docs", "project", "stdio", sys.executable, [str(self.script)]))
        self.registry.test("docs")
        svc = RagService(self.root)
        svc.enable_internal()
        with self.assertRaises(FlowError):
            svc.index.add_source(
                {"kind": "mcp", "name": "docs", "mcpServer": "docs", "tools": ["delete_doc"]},
                mcp_registry=self.registry,
            )
        src = svc.index.add_source(
            {"kind": "mcp", "name": "docs-mcp", "mcpServer": "docs", "tools": ["get_doc"]},
            mcp_registry=self.registry,
        )
        self.assertEqual("mcp", src.kind)
        hits = svc.index.search("double-entry", limit=5)
        self.assertTrue(any("mcp://docs/get_doc" in h.path for h in hits))

    def test_failing_mcp_source_does_not_break_folder_source(self):
        from orchstudio.domain.mcp import McpServer

        (self.root / "docs").mkdir()
        (self.root / "docs" / "local.md").write_text("# Local\n\nlocal-only knowledge phrase\n", encoding="utf-8")
        flaky = textwrap.dedent(
            """
            import json, sys
            for line in sys.stdin:
                msg = json.loads(line)
                if "id" not in msg:
                    continue
                if msg["method"] == "initialize":
                    result = {"protocolVersion": "2025-06-18", "capabilities": {}, "serverInfo": {"name": "flaky"}}
                elif msg["method"] == "tools/list":
                    result = {"tools": [{"name": "get_doc", "annotations": {"readOnlyHint": True}}]}
                elif msg["method"] == "tools/call":
                    print(
                        json.dumps(
                            {"jsonrpc": "2.0", "id": msg["id"], "error": {"code": -1, "message": "simulated failure"}},
                        ),
                        flush=True,
                    )
                    continue
                else:
                    result = {}
                print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}), flush=True)
            """
        )
        flaky_path = self.root / "flaky_mcp.py"
        flaky_path.write_text(flaky, encoding="utf-8")
        self.registry.add(McpServer("flaky", "project", "stdio", sys.executable, [str(flaky_path)]))
        self.registry.test("flaky")
        svc = RagService(self.root)
        svc.enable_internal()
        svc.index.add_source({"kind": "folder", "path": "docs", "name": "docs"}, mcp_registry=self.registry)
        svc.index.add_source(
            {"kind": "mcp", "name": "flaky-mcp", "mcpServer": "flaky", "tools": ["get_doc"]},
            mcp_registry=self.registry,
        )
        runs = svc.sync_all(self.registry)
        self.assertGreaterEqual(len(runs), 2)
        hits = svc.index.search("local-only", limit=3)
        self.assertTrue(hits)

    def test_expose_api_and_doctor(self):
        svc = RagService(self.root)
        svc.enable_internal()
        svc.index_all()
        os.environ["ORCH_SECRETS_BACKEND"] = "memory"
        secrets = self.registry._secrets
        view = rag_expose_post_view(
            self.root,
            {"enabled": True, "transport": "http", "rotateToken": True},
            secrets,
            self.registry,
            self.env,
        )
        self.assertTrue(view["expose"]["enabled"])
        self.assertIn("rotatedToken", view)
        self.assertNotIn(view["rotatedToken"], json.dumps(svc.index.load_config().to_dict()))
        get_view = rag_expose_get_view(self.root, self.registry, self.env)
        self.assertIn("snippets", get_view)
        checks = rag_doctor(self.root, self.registry)
        keys = {c.key for c in checks}
        self.assertIn("rag-mcp-expose", keys)


class RagMcpApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        (self.repo.path / "docs").mkdir(exist_ok=True)
        (self.repo.path / "docs" / "api.md").write_text("# API\n\nExpose endpoint test phrase.\n", encoding="utf-8")
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home"), "ORCH_SECRETS_BACKEND": "memory"}
        import socket

        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.studio = Studio(self.port, self.env)
        self.client = TestClient(create_app(self.studio))
        self.headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"}
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})

    def test_rag_expose_routes(self):
        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        self.client.post(f"/api/projects/{pid}/rag/enable", headers=self.headers, json={})
        self.client.post(f"/api/projects/{pid}/rag/index", headers=self.headers, json={})
        expose = self.client.get(f"/api/projects/{pid}/rag/expose", headers=self.headers)
        self.assertEqual(200, expose.status_code)
        updated = self.client.post(
            f"/api/projects/{pid}/rag/expose",
            headers=self.headers,
            json={"enabled": True, "transport": "stdio"},
        )
        self.assertEqual(200, updated.status_code)
        self.assertTrue(updated.json()["expose"]["enabled"])
