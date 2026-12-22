"""FastAPI RAG routes."""

import os
import socket
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from fastapi.testclient import TestClient

from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class RagApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        (self.repo.path / "docs").mkdir(exist_ok=True)
        (self.repo.path / "docs" / "rag.md").write_text("# RAG\n\nProject retrieval test phrase.\n", encoding="utf-8")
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

    def _open_project(self) -> str:
        opened = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)})
        self.assertEqual(opened.status_code, 200, opened.text)
        return opened.json()["id"]

    def test_rag_status_index_search(self):
        pid = self._open_project()
        status = self.client.get(f"/api/projects/{pid}/rag", headers=self.headers)
        self.assertEqual(status.status_code, 200)
        self.assertFalse(status.json().get("enabled"))
        enabled = self.client.post(f"/api/projects/{pid}/rag/enable", headers=self.headers, json={})
        self.assertEqual(enabled.status_code, 200)
        self.assertTrue(enabled.json().get("enabled"))
        indexed = self.client.post(f"/api/projects/{pid}/rag/index", headers=self.headers, json={})
        self.assertEqual(indexed.status_code, 200)
        self.assertGreater(indexed.json().get("chunks", 0), 0)
        search = self.client.get(
            f"/api/projects/{pid}/rag/search",
            headers=self.headers,
            params={"q": "retrieval test"},
        )
        self.assertEqual(search.status_code, 200)
        self.assertTrue(search.json().get("hits"))
        doctor = self.client.get(f"/api/projects/{pid}/rag/doctor", headers=self.headers)
        self.assertEqual(doctor.status_code, 200)
        self.assertIn("checks", doctor.json())
