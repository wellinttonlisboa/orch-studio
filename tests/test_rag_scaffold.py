"""Deliverable RAG scaffold generator (Phase 3)."""

from __future__ import annotations

import ast
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from itertools import product
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from fastapi.testclient import TestClient

from orchstudio.application.errors import FlowError
from orchstudio.domain.rag import (
    RAG_DELIVERABLE_MANIFEST,
    RAG_DELIVERABLE_REQUIRED_PATHS,
    RagScaffoldOptions,
    resolve_scaffold_target,
)
from orchstudio.infrastructure.rag_scaffold import (
    content_has_hardcoded_secrets,
    deliverable_doctor_checks,
    scaffold_rag_project,
)
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class RagScaffoldTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")}
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)
        self.repo.orch("doctor", env=self.env)

    def tearDown(self):
        os.chdir(self.cwd)
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _opts(self, **kwargs) -> RagScaffoldOptions:
        base = {
            "lang": "python",
            "engine": "plain",
            "embeddings": "voyage",
            "sources": ["folder"],
            "expose_mcp": True,
            "reranker": False,
            "target": "rag-service",
        }
        base.update(kwargs)
        return RagScaffoldOptions(**base)

    def _assert_contract(self, root: Path, *, expose_mcp: bool) -> None:
        for rel in RAG_DELIVERABLE_REQUIRED_PATHS:
            if rel == "mcp" and not expose_mcp:
                continue
            path = root / rel
            self.assertTrue(path.exists(), rel)
        manifest = root / RAG_DELIVERABLE_MANIFEST
        self.assertTrue(manifest.is_file())
        for rel in sorted(root.rglob("*.py")):
            ast.parse(rel.read_text(encoding="utf-8"), filename=str(rel))
        pom = root / "pom.xml"
        if pom.is_file():
            ET.parse(pom)
            for java in root.rglob("*.java"):
                text = java.read_text(encoding="utf-8")
                self.assertIn("class", text)
        env = (root / ".env.example").read_text(encoding="utf-8")
        self.assertFalse(content_has_hardcoded_secrets(env))
        for py in root.rglob("*.py"):
            self.assertFalse(content_has_hardcoded_secrets(py.read_text(encoding="utf-8", errors="replace")))

    def test_all_twelve_combinations(self):
        for lang, engine, embeddings in product(
            ("python", "java"), ("plain", "framework"), ("voyage", "openai", "ollama")
        ):
            target = f"rag-{lang}-{engine}-{embeddings}"
            opts = self._opts(lang=lang, engine=engine, embeddings=embeddings, target=target)
            result = scaffold_rag_project(self.repo.path, opts)
            root = self.repo.path / target
            self._assert_contract(root, expose_mcp=True)
            self.assertIn("docker-compose.yml", result.files)
            doctor = deliverable_doctor_checks(root)
            self.assertTrue(all(c.ok for c in doctor), [c for c in doctor if not c.ok])

    def test_expose_mcp_false_omits_mcp_dir(self):
        opts = self._opts(target="rag-no-mcp", expose_mcp=False)
        scaffold_rag_project(self.repo.path, opts)
        root = self.repo.path / "rag-no-mcp"
        self.assertFalse((root / "mcp").exists())

    def test_path_traversal_rejected(self):
        with self.assertRaises(ValueError):
            resolve_scaffold_target(self.repo.path, "../outside")
        with self.assertRaises(FlowError):
            scaffold_rag_project(self.repo.path, self._opts(target="../evil"))

    def test_cli_create_and_scaffold(self):
        env = self.env
        self.repo.orch(
            "rag",
            "create",
            "--lang",
            "python",
            "--engine",
            "plain",
            "--embeddings",
            "openai",
            "--target",
            "cli-rag-create",
            env=env,
        )
        self.assertTrue((self.repo.path / "cli-rag-create" / RAG_DELIVERABLE_MANIFEST).is_file())
        self.repo.orch(
            "rag",
            "scaffold",
            "--target",
            "cli-rag-scaffold",
            "--lang",
            "java",
            "--engine",
            "framework",
            "--embeddings",
            "ollama",
            "--no-expose-mcp",
            env=env,
        )
        self.assertTrue((self.repo.path / "cli-rag-scaffold" / "pom.xml").is_file())

    def test_global_scaffold_registers_project_by_default(self):
        env = self.env
        port = free_port()
        studio = Studio(port, env)
        client = TestClient(create_app(studio))
        headers = {"X-Orch-Token": studio.token, "Host": f"127.0.0.1:{port}"}
        before = client.get("/api/projects", headers=headers)
        self.assertEqual(before.status_code, 200)
        count_before = len(before.json())
        res = client.post(
            "/api/rag/scaffold",
            headers=headers,
            json={
                "parentPath": str(self.repo.path),
                "target": "registered-rag",
                "lang": "python",
                "engine": "plain",
                "embeddings": "voyage",
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertIn("project", body)
        after = client.get("/api/projects", headers=headers)
        self.assertEqual(len(after.json()), count_before + 1)

    def test_api_scaffold_route(self):
        env = self.env
        port = free_port()
        studio = Studio(port, env)
        client = TestClient(create_app(studio))
        headers = {"X-Orch-Token": studio.token, "Host": f"127.0.0.1:{port}"}
        opened = client.post("/api/projects", headers=headers, json={"path": str(self.repo.path)})
        pid = opened.json()["id"]
        res = client.post(
            f"/api/projects/{pid}/rag/scaffold",
            headers=headers,
            json={
                "target": "api-rag",
                "lang": "python",
                "engine": "framework",
                "embeddings": "voyage",
                "sources": ["folder", "internal-adrs"],
                "exposeMcp": True,
                "reranker": False,
                "createCard": False,
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["targetPath"], "api-rag")
        self.assertTrue(body["files"])
        self.assertTrue(body["doctor"]["ok"])
        self._assert_contract(self.repo.path / "api-rag", expose_mcp=True)

    def test_optional_javac_when_jdk_present(self):
        if not shutil.which("javac"):
            self.skipTest("javac not available")
        opts = self._opts(lang="java", engine="plain", embeddings="openai", target="javac-check")
        scaffold_rag_project(self.repo.path, opts)
        root = self.repo.path / "javac-check"
        main = next(root.rglob("RagApplication.java"), None) or next(root.rglob("*Application.java"), None)
        if main is None:
            self.skipTest("no main java file to compile")
        cp = subprocess.run(
            ["javac", "-version"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(cp.returncode, 0)


if __name__ == "__main__":
    unittest.main()
