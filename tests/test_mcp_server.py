"""MCP server exposing project RAG (stdio + HTTP)."""

import json
import os
import socket
import sys
import tempfile
import textwrap
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.infrastructure.knowledge import FileKnowledgeBase
from orchstudio.infrastructure.mcp_server import (
    McpJsonRpcSession,
    RagMcpHandler,
    build_snippets,
    process_stdio_line,
    rotate_bearer_token,
    serve_http,
)
from orchstudio.infrastructure.rag import RagService
from orchstudio.infrastructure.secrets import SecretStore


class McpServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / ".orch").mkdir()
        kb = FileKnowledgeBase(self.root)
        kb.create("adr", "Wallet", "Balances are stored in centavos for precision.", context="c", consequences="c")
        self.svc = RagService(self.root)
        self.svc.enable_internal()
        self.svc.index_all()

    def tearDown(self):
        self.tmp.cleanup()

    def test_stdio_tools_list_and_search(self):
        handler = RagMcpHandler(self.svc)
        session = McpJsonRpcSession(handler)
        init = process_stdio_line(
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}),
            session,
        )
        self.assertIn("protocolVersion", json.loads(init or "{}").get("result", {}))
        listed = json.loads(
            process_stdio_line(json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}), session) or "{}"
        )
        names = {t["name"] for t in listed["result"]["tools"]}
        self.assertIn("search_documents", names)
        self.assertIn("ask", names)
        called = json.loads(
            process_stdio_line(
                json.dumps(
                    {
                        "jsonrpc": "2.0",
                        "id": 3,
                        "method": "tools/call",
                        "params": {
                            "name": "search_documents",
                            "arguments": {"question": "centavos", "limit": 3},
                        },
                    }
                ),
                session,
            )
            or "{}"
        )
        payload = json.loads(called["result"]["content"][0]["text"])
        self.assertGreater(payload["count"], 0)
        self.assertIn("path", payload["chunks"][0])

    def test_snippets_never_contain_literal_bearer(self):
        cfg = self.svc.ensure_config()
        snippets = build_snippets(self.root, cfg.expose, {"ORCH_BIN": "orch"})
        blob = json.dumps(snippets.to_dict())
        self.assertIn("${", blob)
        self.assertNotRegex(blob, r"Bearer [A-Za-z0-9._-]{20,}")

    def test_rotate_token_memory_backend(self):
        home = self.root / "home"
        os.environ["ORCH_SECRETS_BACKEND"] = "memory"
        store = SecretStore(home, {"ORCH_SECRETS_BACKEND": "memory"})
        token = rotate_bearer_token(store, "ORCH_MCP_RAG_TOKEN_DEMO")
        self.assertGreater(len(token), 20)
        self.assertEqual(token, store.get("ORCH_MCP_RAG_TOKEN_DEMO"))
        os.environ.pop("ORCH_SECRETS_BACKEND", None)

    def test_http_auth_fail_closed(self):
        cfg = self.svc.ensure_config()
        token_env = cfg.expose.token_env or "ORCH_MCP_RAG_TOKEN_TEST"
        env = {**os.environ, token_env: "secret-token-value"}
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]

        def run():
            serve_http(self.root, host="127.0.0.1", port=port, token_env=token_env, env=env)

        thread = threading.Thread(target=run, daemon=True)
        thread.start()
        time.sleep(0.3)
        url = f"http://127.0.0.1:{port}/mcp"
        body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).encode()
        bad = urllib.request.Request(url, data=body, method="POST")
        bad.add_header("Content-Type", "application/json")
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(bad, timeout=3)
        self.assertEqual(401, ctx.exception.code)
        good = urllib.request.Request(url, data=body, method="POST")
        good.add_header("Content-Type", "application/json")
        good.add_header("Authorization", "Bearer secret-token-value")
        with urllib.request.urlopen(good, timeout=3) as resp:
            data = json.loads(resp.read().decode())
        self.assertIn("search_documents", {t["name"] for t in data["result"]["tools"]})


FAKE_DOC_TOOL = textwrap.dedent(
    """
    import json, sys
    for line in sys.stdin:
        msg = json.loads(line)
        if "id" not in msg:
            continue
        if msg["method"] == "initialize":
            result = {"protocolVersion": "2025-06-18", "capabilities": {}, "serverInfo": {"name": "doc"}}
        elif msg["method"] == "tools/list":
            result = {"tools": [{"name": "get_doc", "description": "Read doc", "annotations": {"readOnlyHint": True}}]}
        elif msg["method"] == "tools/call":
            result = {"content": [{"type": "text", "text": "Indexed MCP corpus about payments."}]}
        else:
            result = {}
        print(json.dumps({"jsonrpc": "2.0", "id": msg["id"], "result": result}), flush=True)
    """
)

if __name__ == "__main__":
    unittest.main()
