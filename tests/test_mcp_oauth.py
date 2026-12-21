"""Orch Studio's own OAuth sign-in for remote MCP servers, against a fake authorization server and MCP server."""

import base64
import hashlib
import http.server
import io
import json
import os
import socket
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
import urllib.request
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.domain.guardrails import forbidden_command
from orchstudio.domain.mcp import McpServer
from orchstudio.infrastructure.mcp import McpRegistry
from orchstudio.infrastructure.mcp_oauth import JOBS, NoClient, OAuthClient, OAuthStore, discover
from orchstudio.interface.cli import mcp_token_main
from orchstudio.interface.mcp_api import mcp_action, mcp_login_view


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class FakeService:
    """An MCP server behind OAuth (RFC 9728 + RFC 8414 + RFC 7591), with PKCE checked at the token endpoint."""

    def __init__(self, registration: bool = True):
        self.registration = registration
        self.challenges: dict[str, str] = {}
        self.registered: list[dict] = []
        self.revoked: list[str] = []
        self.tokens = {"tok1"}
        self.refreshes = 0
        service = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def _json(self, status, body, headers=None):
                raw = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                for k, v in (headers or {}).items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def _form(self):
                n = int(self.headers.get("Content-Length") or 0)
                return dict(urllib.parse.parse_qsl(self.rfile.read(n).decode()))

            def do_GET(self):
                url = urllib.parse.urlsplit(self.path)
                base = service.base
                if url.path == "/.well-known/oauth-protected-resource/mcp":
                    return self._json(200, {"resource": f"{base}/mcp", "authorization_servers": [base],
                                            "scopes_supported": ["read"]})  # fmt: skip
                if url.path == "/.well-known/oauth-authorization-server":
                    meta = {"issuer": base, "authorization_endpoint": f"{base}/authorize",
                            "token_endpoint": f"{base}/token", "revocation_endpoint": f"{base}/revoke"}  # fmt: skip
                    if service.registration:
                        meta["registration_endpoint"] = f"{base}/register"
                    return self._json(200, meta)
                if url.path == "/authorize":
                    q = dict(urllib.parse.parse_qsl(url.query))
                    assert q["code_challenge_method"] == "S256" and q["resource"] == f"{base}/mcp"
                    service.challenges["code1"] = q["code_challenge"]
                    target = q["redirect_uri"] + "?" + urllib.parse.urlencode({"code": "code1", "state": q["state"]})
                    self.send_response(302)
                    self.send_header("Location", target)
                    self.end_headers()
                    return None
                return self._json(404, {})

            def do_POST(self):
                url = urllib.parse.urlsplit(self.path)
                if url.path == "/register":
                    n = int(self.headers.get("Content-Length") or 0)
                    body = json.loads(self.rfile.read(n))
                    service.registered.append(body)
                    return self._json(201, {"client_id": "orch-client", "token_endpoint_auth_method": "none"})
                if url.path == "/token":
                    form = self._form()
                    if form["grant_type"] == "authorization_code":
                        verifier = form["code_verifier"].encode()
                        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier).digest()).rstrip(b"=").decode()
                        if service.challenges.get(form["code"]) != challenge:
                            return self._json(400, {"error": "invalid_grant"})
                        return self._json(200, {"access_token": "tok1", "refresh_token": "r1", "expires_in": 3600})
                    service.refreshes += 1
                    service.tokens.add("tok2")
                    return self._json(200, {"access_token": "tok2", "expires_in": 3600})
                if url.path == "/revoke":
                    service.revoked.append(self._form()["token"])
                    return self._json(200, {})
                if url.path == "/mcp":
                    auth = self.headers.get("Authorization", "")
                    if auth.removeprefix("Bearer ") not in service.tokens:
                        meta = f"{service.base}/.well-known/oauth-protected-resource/mcp"
                        return self._json(401, {}, {"WWW-Authenticate": f'Bearer resource_metadata="{meta}"'})
                    n = int(self.headers.get("Content-Length") or 0)
                    msg = json.loads(self.rfile.read(n))
                    if "id" not in msg:
                        return self._json(202, {})
                    if msg["method"] == "initialize":
                        return self._json(200, {"jsonrpc": "2.0", "id": msg["id"], "result": {}})
                    tools = [{"name": "search_issues"}, {"name": "create_issue"}]
                    return self._json(200, {"jsonrpc": "2.0", "id": msg["id"], "result": {"tools": tools}})
                return self._json(404, {})

            def log_message(self, *args):
                pass

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()


class OAuthTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        base = Path(self.tmp.name)
        self.root, self.home, self.orch = base / "repo", base / "home", base / "orch"
        for p in (self.root, self.home, self.orch):
            p.mkdir()
        self.env = {"HOME": str(self.home), "PATH": os.environ.get("PATH", ""), "ORCH_SECRETS_BACKEND": "memory",
                    "ORCH_HOME": str(self.orch), "ORCH_OAUTH_PORT": str(free_port()), "ORCH_BIN": "orch"}  # fmt: skip
        self.service = FakeService()
        self.oauth = OAuthClient(OAuthStore(self.orch, self.env), self.env)
        self.registry = McpRegistry(self.root, self.env, oauth=self.oauth)
        self.url = f"{self.service.base}/mcp"
        self.registry.add(McpServer("tracker", "user", "http", url=self.url))

    def tearDown(self):
        self.service.close()
        self.tmp.cleanup()

    def sign_in(self) -> dict:
        mcp_action(self.registry, ["tracker", "login"], {"mode": "link"}, key="t")
        job = mcp_login_view("t", "tracker")["login"]
        self.assertEqual(("orch", "waiting"), (job["by"], job["state"]))
        self.assertTrue(job["redirect"].endswith("/api/mcp/oauth/callback"))
        with urllib.request.urlopen(job["link"], timeout=10) as page:  # authorize, then back to Orch's listener
            self.assertIn("connected to Orch Studio", page.read().decode())
        return mcp_login_view("t", "tracker")["login"]

    def test_discovery_reads_the_protected_resource_and_the_authorization_server(self):
        server = discover(self.url)
        self.assertEqual((self.service.base, ["read"]), (server.issuer, server.scopes))
        self.assertTrue(server.registration_endpoint.endswith("/register"))

    def test_signs_in_as_orch_studio_and_claude_code_gets_the_token_from_orch(self):
        self.assertEqual("needs_login", self.registry.test("tracker")["status"])
        self.assertEqual("done", self.sign_in()["state"])
        self.assertEqual("Orch Studio", self.service.registered[0]["client_name"])
        server = self.registry.server("tracker")
        self.assertEqual(f"orch mcp token {self.url}", server.headers_helper)
        view = self.registry.view(server)
        self.assertEqual(("ok", "orch", True), (view["status"], view["auth"]["by"], view["auth"]["renews"]))
        self.assertEqual(["search_issues", "create_issue"], [t["name"] for t in view["tools"]])
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(0, mcp_token_main([self.url], self.env))
        self.assertEqual({"Authorization": "Bearer tok1"}, json.loads(out.getvalue()))
        saved = json.loads((self.orch / "mcp-oauth.json").read_text())
        self.assertNotIn("tok1", json.dumps(saved))  # tokens stay in the keychain
        self.assertNotIn("ORCH_OAUTH", json.dumps(json.loads((self.home / ".claude.json").read_text())))

    def test_a_token_about_to_end_is_renewed_before_it_is_handed_out(self):
        self.sign_in()
        store = self.oauth.store
        meta = store.session(self.url)
        store._update("sessions", self.url, {**meta, "expiresAt": int(time.time()) + 30})
        self.assertEqual("tok2", self.oauth.token(self.url))
        self.assertEqual(1, self.service.refreshes)

    def test_sign_out_revokes_and_the_server_waits_for_a_new_sign_in(self):
        self.sign_in()
        mcp_action(self.registry, ["tracker", "signout"], {})
        self.assertEqual(["r1", "tok1"], self.service.revoked)
        self.assertIsNone(self.oauth.store.session(self.url))
        self.assertEqual("needs_login", self.registry.status(self.registry.server("tracker")))
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(1, mcp_token_main([self.url], self.env))

    def test_a_pasted_address_finishes_a_sign_in_from_another_computer(self):
        mcp_action(self.registry, ["tracker", "login"], {"mode": "link"}, key="p")
        job = JOBS.get("p", "tracker")
        mcp_action(self.registry, ["tracker", "login", "paste"], {"url": "http://localhost/elsewhere?code=x"}, key="p")
        self.assertEqual("again", mcp_login_view("p", "tracker")["login"]["hint"])
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(job.link).query))
        request = urllib.request.Request(job.link)
        opener = urllib.request.build_opener(NoRedirect)
        try:
            opener.open(request, timeout=10)
        except urllib.error.HTTPError as redirect:
            address = redirect.headers["Location"]
        self.assertIn(q["state"], address)
        mcp_action(self.registry, ["tracker", "login", "paste"], {"url": address}, key="p")
        self.assertEqual("done", mcp_login_view("p", "tracker")["login"]["state"])

    def test_an_app_the_developer_registered_signs_in_without_registration(self):
        self.oauth.store.set_app(self.url, "my-app", "s3cret")
        self.sign_in()
        self.assertEqual([], self.service.registered)
        self.assertEqual("my-app", self.oauth.store.session(self.url)["clientId"])

    def test_a_service_without_registration_leaves_the_sign_in_to_claude_code(self):
        self.service.registration = False
        with self.assertRaises(NoClient):
            self.oauth.client_for(self.url, discover(self.url))

    def test_agents_cannot_ask_for_a_token(self):
        self.assertIsNotNone(forbidden_command(f"orch mcp token {self.url}", agent=True))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


if __name__ == "__main__":
    unittest.main()
