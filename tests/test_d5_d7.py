"""D5-D7: ingestao incremental, settings no banco e UTC."""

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
from tests.test_cli import Repo


class D5IncrementalProjectionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp, "p")

    def test_incremental_matches_full_rebuild(self):
        self.repo.orch("new", "1", "--type", "feature", "--title", "A")
        self.repo.orch("new", "2", "--type", "feature", "--title", "B")
        c = Container(start=self.repo.path)
        c.env.update(self.repo.env)
        store: StudioProjectionStore = c.studio_projection
        kwargs = {
            "queries": c.studio_queries(),
            "events": c.events,
            "journal": c.journal,
            "team": {},
            "sprint_store": c.sprints(),
            "global_sprints": GlobalSprintStore(c.local_db, c.config.orch_dir),
            "repo_root": c.config.root,
            "clock": c.clock,
        }
        kwargs["global_sprints"] = GlobalSprintStore(c.local_db, c.config.orch_dir)
        store.rebuild(**kwargs)
        full_board = store.list_board()

        c.sync_studio_projection().execute()
        sync_board = store.list_board()
        self.assertEqual(full_board, sync_board)

        spec = self.repo.path / "specs" / "1" / "spec.md"
        spec.write_text(spec.read_text(encoding="utf-8") + "\n", encoding="utf-8")
        c.sync_studio_projection().execute()
        self.assertEqual(2, len(store.list_board()))

    def test_removed_card_dropped(self):
        self.repo.orch("new", "3", "--type", "feature", "--title", "Drop")
        c = Container(start=self.repo.path)
        c.env.update(self.repo.env)
        c.rebuild_studio_projection().execute()
        shutil.rmtree(self.repo.path / "specs" / "3")
        c.sync_studio_projection().execute()
        self.assertEqual([], c.studio().board())


class D6SettingsTest(unittest.TestCase):
    def test_models_persist_in_sqlite(self):
        tmp = Path(tempfile.mkdtemp())
        run_migrations(tmp / "orch.db")
        r = Repo(tmp, "x")
        r.orch("models", "set", "--scope", "mine", "--mode", "fixed", "--fixed", "sonnet")
        db = LocalDatabase(Path(r.env["ORCH_HOME"]) / "orch.db")
        saved = db.get_setting("models") or {}
        self.assertEqual("fixed", saved.get("mode"))
        self.assertEqual("sonnet", saved.get("fixed"))
        self.assertFalse((Path(r.env["ORCH_HOME"]) / "models.json").exists())


class D7UtcTest(unittest.TestCase):
    def test_clock_writes_z(self):
        from orchstudio.infrastructure.system import SystemClock

        text = SystemClock().now()
        self.assertTrue(text.endswith("Z"))

    def test_projection_meta_utc(self):
        tmp = Path(tempfile.mkdtemp())
        repo = Repo(tmp, "u")
        repo.orch("new", "1", "--type", "feature", "--title", "T")
        c = Container(start=repo.path)
        c.env.update(repo.env)
        c.rebuild_studio_projection().execute()
        db = c.config.orch_dir / "orch.db"
        with sqlite3.connect(db) as con:
            ver = con.execute("SELECT value FROM projection_meta WHERE key='version'").fetchone()[0]
            self.assertEqual(PROJECTION_VERSION, ver)
            rebuilt = con.execute("SELECT value FROM projection_meta WHERE key='rebuilt_at'").fetchone()[0]
            self.assertTrue(str(rebuilt).endswith("Z"))
