"""F4b: projeção do studio, sprints globais e dono do card."""

from __future__ import annotations

import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path

from orchstudio.infrastructure.global_sprints import GlobalSprintStore
from orchstudio.infrastructure.local_db import LocalDatabase
from orchstudio.infrastructure.migrations import run_migrations
from orchstudio.infrastructure.studio_projection import PROJECTION_VERSION, StudioProjectionStore
from orchstudio.interface.container import Container
from tests.sprint_fixture import open_sprint
from tests.test_cli import Repo


class F4bProjectionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp, "p")

    def test_global_sprint_migration_removes_legacy_file(self):
        open_sprint(self.repo.path)  # legado: só .orch/sprints.json
        self.assertTrue((self.repo.path / ".orch" / "sprints.json").is_file())
        store = GlobalSprintStore(LocalDatabase(Path(self.repo.env["ORCH_HOME"]) / "orch.db"), self.repo.path / ".orch")
        loaded = store.load()
        self.assertEqual(1, len(loaded))
        self.assertFalse((self.repo.path / ".orch" / "sprints.json").exists())

    def test_new_card_writes_owner_and_sprint_ref(self):
        self.repo.orch("new", "7", "--type", "feature", "--title", "Dono")
        entry = (self.repo.path / "specs" / "7" / "spec.md").read_text(encoding="utf-8")
        self.assertIn("owner: ana@example.com", entry)
        self.assertIn("sprint_id:", entry)

    def test_projection_rebuild_and_board(self):
        self.repo.orch("new", "8", "--type", "feature", "--title", "Proj")
        c = Container(start=self.repo.path)
        c.env.update(self.repo.env)
        n = c.rebuild_studio_projection().execute()
        self.assertEqual(1, n)
        board = c.studio().board()
        self.assertEqual(1, len(board))
        self.assertEqual("8", board[0]["id"])
        self.assertEqual("ana@example.com", board[0].get("owner"))

        db = c.config.orch_dir / "orch.db"
        with sqlite3.connect(db) as con:
            ver = con.execute("SELECT value FROM projection_meta WHERE key='version'").fetchone()[0]
            self.assertEqual(PROJECTION_VERSION, ver)
            self.assertEqual(1, con.execute("SELECT COUNT(*) FROM cards").fetchone()[0])

    def test_reassign_owner_event(self):
        self.repo.orch("new", "9", "--type", "feature", "--title", "T")
        c = Container(start=self.repo.path)
        c.env.update(self.repo.env)
        from orchstudio.application.use_cases.card_owner import ReassignCardOwner

        prev = ReassignCardOwner(c.repo, c.events, c.vcs, c.clock).execute("9", "bia@x.com", "transferência")
        self.assertEqual("ana@example.com", prev)
        entry = (c.config.root / "specs" / "9" / "spec.md").read_text(encoding="utf-8")
        self.assertIn("owner: bia@x.com", entry)
        types = [e.get("type") for e in c.events.read("9")]
        self.assertIn("owner", types)


class F4bCloneTest(unittest.TestCase):
    def test_clone_restores_projection(self):
        base = Path(tempfile.mkdtemp())
        source = Repo(base, "src")
        source.orch("new", "1", "--type", "feature", "--title", "Clone me")
        c_src = Container(start=source.path)
        c_src.env.update(source.env)
        c_src.rebuild_index().execute()
        c_src.rebuild_studio_projection().execute()
        board_src = c_src.studio().board()
        sprints_src = c_src.sprint_store().load()

        dest_home = base / "dest-home"
        dest_home.mkdir()
        dest_root = base / "dest-repo"
        shutil.copytree(source.path, dest_root, ignore=shutil.ignore_patterns(".orch/orch.db", ".orch/cache"))
        git_env = dict(source.env)
        env = {**git_env, "ORCH_HOME": str(dest_home), "HOME": str(dest_home)}
        c_dest = Container(start=dest_root)
        c_dest.env.update(env)
        run_migrations(dest_home / "orch.db")
        c_dest.rebuild_index().execute()
        c_dest.rebuild_studio_projection().execute()

        board_dest = c_dest.studio().board()
        self.assertEqual(len(board_src), len(board_dest))
        self.assertEqual(board_src[0]["id"], board_dest[0]["id"])
        self.assertEqual(board_src[0].get("owner"), board_dest[0].get("owner"))
        self.assertEqual(board_src[0]["title"], board_dest[0]["title"])
        sprints_dest = c_dest.sprint_store().load()
        self.assertTrue(sprints_dest)
        self.assertEqual({s.id for s in sprints_src}, {s.id for s in sprints_dest})