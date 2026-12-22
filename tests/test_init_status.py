"""Project init status (onboarding stages)."""

from __future__ import annotations

import os
import socket
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.interface.server import INIT, Studio, make_handler
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class InitStatusTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.port = free_port()
        env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")}
        self.studio = Studio(self.port, env)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", self.port), make_handler(self.studio))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)

    def tearDown(self):
        os.chdir(self.cwd)
        self.httpd.shutdown()

    def call(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        import json
        import urllib.request

        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=data,
            headers={
                "Content-Type": "application/json",
                "X-Orch-Token": self.studio.token,
                "Host": f"127.0.0.1:{self.port}",
            },
            method=method,
        )
        with urllib.request.urlopen(req) as res:
            return res.status, json.loads(res.read().decode())

    def test_analyzed_follows_needed_not_the_run_log(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        log = self.repo.path / ".orch" / "cache" / "runs" / f"{INIT}.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        log.write_text("init skill finished\n")
        status = self.call("GET", f"/api/projects/{pid}/init")[1]
        self.assertEqual(status["analyzed"], not status["needed"])

    def test_analyzed_false_when_context_still_needed(self):
        agents = self.repo.path / "AGENTS.md"
        agents.write_text("# Agents\n\n## Project\n\nstub\n", encoding="utf-8")
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        status = self.call("GET", f"/api/projects/{pid}/init")[1]
        if status["needed"]:
            self.assertFalse(status["analyzed"])

    def test_analyze_idempotent_while_running(self):
        from unittest import mock

        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        self.studio.runs._procs[(pid, INIT)] = type("P", (), {"poll": lambda self: None})()
        with mock.patch("shutil.which", return_value="/usr/bin/claude"):
            status, body = self.call("POST", f"/api/projects/{pid}/init/analyze", {})
        self.assertEqual(status, 200)
        self.assertTrue(body.get("alreadyRunning"))
        self.studio.runs._procs.clear()


if __name__ == "__main__":
    unittest.main()
