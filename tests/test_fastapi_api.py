"""FastAPI layer: novos endpoints e paridade com Studio.get/post (ORCH_HOME temporário)."""

import json
import os
import socket
import sys
import tempfile
import threading
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from fastapi.testclient import TestClient

from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import WEB_DIR, Studio, make_handler
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class FastApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")}
        self.port = free_port()
        self.studio = Studio(self.port, self.env)
        self.client = TestClient(create_app(self.studio))
        self.headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"}
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})

    def tearDown(self):
        os.chdir(self.cwd)

    def test_notifications_read(self):
        status, project = self._open_project()
        self.assertEqual(status, 200)
        first = self.client.get("/api/notifications", headers=self.headers)
        self.assertEqual(first.status_code, 200)
        body = first.json()
        self.assertIn("items", body)
        self.assertIn("unread", body)
        if body["items"]:
            nid = body["items"][0]["id"]
            marked = self.client.post("/api/notifications/read", headers=self.headers, json={"id": nid})
            self.assertEqual(marked.status_code, 200)
            self.assertIn(nid, {x["id"] for x in marked.json()["items"] if not x["unread"]})
        all_read = self.client.post("/api/notifications/read", headers=self.headers, json={"all": True})
        self.assertEqual(all_read.status_code, 200)
        self.assertEqual(all_read.json()["unread"], 0)

    def test_command_palette_search(self):
        status, project = self._open_project()
        self.assertEqual(status, 200)
        pid = project["id"]
        empty = self.client.get("/api/command-palette", headers=self.headers)
        self.assertEqual(empty.status_code, 200)
        self.assertEqual(empty.json().get("items"), [])

        miss = self.client.get("/api/command-palette", headers=self.headers, params={"q": "zzz-not-found"})
        self.assertEqual(miss.status_code, 200)
        self.assertEqual(miss.json().get("items"), [])

        hit = self.client.get(
            "/api/command-palette",
            headers=self.headers,
            params={"q": "orch", "pid": pid},
        )
        self.assertEqual(hit.status_code, 200)
        body = hit.json()
        self.assertIn("items", body)

    def test_attention_and_summary_fields(self):
        status, project = self._open_project()
        self.assertEqual(status, 200)
        pid = project["id"]
        attn = self.client.get("/api/attention", headers=self.headers)
        self.assertEqual(attn.status_code, 200)
        body = attn.json()
        self.assertIn("items", body)
        self.assertIn("projects", body)
        self.assertEqual(body["total"], len(body["items"]))

        summary = self.client.get(f"/api/projects/{pid}/summary", headers=self.headers)
        self.assertEqual(summary.status_code, 200)
        data = summary.json()
        self.assertIn("findingsOpen", data)
        self.assertIn("doctorPending", data)
        self.assertIn("lastActivityAt", data)
        self.assertIn("live", data)

    def test_relocate_keeps_owner(self):
        import shutil

        status, project = self._open_project()
        pid, owner = project["id"], project["owner"]
        moved = self.tmp / "moved-repo"
        shutil.copytree(self.repo.path, moved, dirs_exist_ok=True)

        resp = self.client.post(
            f"/api/projects/{pid}/relocate",
            headers=self.headers,
            json={"path": str(moved)},
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        updated = resp.json()
        self.assertEqual(str(moved), updated["path"])
        self.assertEqual(owner, updated["owner"])

    def test_locate_candidates_by_name(self):
        status, project = self._open_project()
        pid = project["id"]
        resp = self.client.get(f"/api/projects/{pid}/locate", headers=self.headers)
        self.assertEqual(resp.status_code, 200)
        candidates = resp.json()["candidates"]
        paths = [c["path"] for c in candidates]
        self.assertIn(str(self.repo.path.resolve()), paths)

    def test_session_openapi_route_matches_legacy(self):
        fast = self.client.get("/api/session", headers=self.headers).json()
        legacy = self._legacy_get("/api/session")
        self.assertEqual(fast["version"], legacy["version"])
        self.assertEqual(fast["port"], legacy["port"])
        self.assertIn("webUi", fast)
        self.assertEqual(fast["webUi"], legacy["webUi"])
        self.assertTrue(fast["webUi"]["ok"])

    def test_reassign_owner(self):
        status, project = self._open_project()
        self.assertEqual(status, 200)
        pid = project["id"]
        created = self.client.post(
            f"/api/projects/{pid}/cards",
            headers=self.headers,
            json={"id": "99", "title": "Card de teste", "type": "feature"},
        )
        self.assertEqual(created.status_code, 200, created.text)
        before = self.client.get(f"/api/projects/{pid}/cards/99", headers=self.headers).json()
        prev_owner = before.get("owner") or before.get("facts", {}).get("createdBy") or project["owner"]

        resp = self.client.post(
            f"/api/projects/{pid}/cards/99/reassign-owner",
            headers=self.headers,
            json={"email": "bia@example.com", "reason": "transferência"},
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertTrue(resp.json().get("ok"))
        entry = (self.repo.path / "specs" / "99" / "spec.md").read_text(encoding="utf-8")
        self.assertIn("owner: bia@example.com", entry)
        self.assertNotEqual(prev_owner, "bia@example.com")

    def test_card_live_openapi_shape(self):
        status, project = self._open_project()
        self.assertEqual(status, 200)
        pid = project["id"]
        resp = self.client.get(f"/api/projects/{pid}/cards/99/live", headers=self.headers)
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertIn("running", body)
        self.assertIn("items", body)
        self.assertIsInstance(body["items"], list)

    def test_studio_token_file_mode(self):
        token_file = Path(self.env["ORCH_HOME"]) / "studio-token"
        from orchstudio.infrastructure.workspace import write_secret_file

        write_secret_file(token_file, "sekret")
        if os.name != "nt":
            mode = token_file.stat().st_mode & 0o777
            self.assertEqual(0o600, mode)

    def test_pwa_manifest_and_service_worker(self):
        web = Path(WEB_DIR)
        created: list[Path] = []
        fixtures = {
            "manifest.webmanifest": '{"name":"Orch Studio","short_name":"Orch"}',
            "sw.js": "// orch studio service worker\n",
        }
        for name, body in fixtures.items():
            path = web / name
            if not path.is_file():
                path.write_text(body, encoding="utf-8")
                created.append(path)
        host = {"Host": f"127.0.0.1:{self.port}"}
        manifest = self.client.get("/manifest.webmanifest", headers=host)
        self.assertEqual(200, manifest.status_code)
        self.assertIn("application/manifest+json", manifest.headers.get("content-type", ""))
        self.assertIn("Orch Studio", manifest.text)
        sw = self.client.get("/sw.js", headers=host)
        self.assertEqual(200, sw.status_code)
        self.assertIn("javascript", sw.headers.get("content-type", ""))
        for path in created:
            path.unlink(missing_ok=True)

    def test_input_reaches_the_pty_while_a_terminal_read_waits_for_output(self):
        """The shell's query replies (DA1, cursor position) are input posted while the read of the same terminal waits
        for output: they must reach the PTY at once, or fish gives up on them after 10 seconds."""
        import asyncio
        import time

        import httpx

        tid = self._open_terminal()
        try:
            offset, _ = self._read_until(tid, 0, b"")

            async def scenario():
                transport = httpx.ASGITransport(app=self.client.app)
                base = f"http://127.0.0.1:{self.port}"
                async with httpx.AsyncClient(transport=transport, base_url=base, headers=self.headers) as http:
                    poll = asyncio.create_task(
                        http.get(f"/api/terminals/{tid}/read", params={"from": offset, "wait": 6})
                    )
                    started = time.monotonic()  # the read blocks its task from here
                    await asyncio.sleep(0.3)
                    sent = await http.post(f"/api/terminals/{tid}/input", json={"data": "printf 'r%sy\\n' epl\r"})
                    elapsed = time.monotonic() - started
                    await poll
                    return sent.status_code, elapsed

            status, elapsed = asyncio.run(scenario())
            _, out = self._read_until(tid, offset, b"reply")
        finally:
            self.client.post(f"/api/terminals/{tid}/close", headers=self.headers, json={})
        self.assertEqual(200, status)
        self.assertLess(elapsed, 3, "the input waited for the pending read")
        self.assertIn(b"reply", out)

    def test_a_query_reply_reaches_the_program_byte_for_byte(self):
        tid = self._open_terminal()
        try:
            offset, _ = self._read_until(tid, 0, b"")
            self.client.post(f"/api/terminals/{tid}/input", headers=self.headers, json={"data": "cat -v\r"})
            offset, _ = self._read_until(tid, offset, b"cat -v")
            reply = "\x1b[?62;22c"
            self.client.post(f"/api/terminals/{tid}/input", headers=self.headers, json={"data": reply + "\r"})
            _, out = self._read_until(tid, offset, b"^[[?62;22c")
        finally:
            self.client.post(f"/api/terminals/{tid}/close", headers=self.headers, json={})
        self.assertIn(b"^[[?62;22c", out)

    def _open_terminal(self) -> str:
        self.studio.terminals.env["SHELL"] = "/bin/sh"  # the same plain shell on every machine
        resp = self.client.post("/api/terminals", headers=self.headers, json={"where": "home", "cols": 80, "rows": 20})
        self.assertEqual(200, resp.status_code, resp.text)
        return resp.json()["id"]

    def _read_until(self, tid: str, offset: int, needle: bytes) -> tuple[int, bytes]:
        """Reads the terminal until needle shows up, or until its output settles when needle is empty."""
        import base64

        out = b""
        for _ in range(40):
            read = self.client.get(
                f"/api/terminals/{tid}/read", headers=self.headers, params={"from": offset, "wait": 0.5}
            ).json()
            chunk = base64.b64decode(read["data"])
            out += chunk
            offset = read["next"]
            if (needle and needle in out) or (not needle and not chunk and out):
                break
        return offset, out

    def _open_project(self):
        resp = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)})
        return resp.status_code, resp.json()

    def _legacy_get(self, path):
        import urllib.request
        from http.server import ThreadingHTTPServer

        httpd = ThreadingHTTPServer(("127.0.0.1", self.port + 1), make_handler(self.studio))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port + 1}{path}",
            headers={"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.loads(r.read())
        finally:
            httpd.shutdown()
