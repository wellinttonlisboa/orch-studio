"""Migrações do banco local e transição projects.json -> orch.db."""

from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from orchstudio.infrastructure.local_db import LocalDatabase
from orchstudio.infrastructure.migrations import applied_versions, list_migration_files, run_migrations
from orchstudio.infrastructure.workspace import ProjectRegistry, projects_json_sync_enabled


class MigrationRunnerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.db = self.tmp / "orch.db"

    def test_migrations_from_empty_db(self):
        applied = run_migrations(self.db)
        self.assertEqual([1, 2], applied)
        with sqlite3.connect(self.db) as con:
            tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertIn("schema_migrations", tables)
            self.assertIn("health_runs", tables)
            self.assertIn("open_projects", tables)
            self.assertEqual(
                [1, 2], [row[0] for row in con.execute("SELECT version FROM schema_migrations ORDER BY 1")]
            )

    def test_migrations_are_idempotent(self):
        self.assertEqual([1, 2], run_migrations(self.db))
        self.assertEqual([], run_migrations(self.db))
        with sqlite3.connect(self.db) as con:
            self.assertEqual(2, len(applied_versions(con)))

    def test_existing_health_data_survives_baseline_migration(self):
        self.db.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db) as con:
            con.execute(
                "CREATE TABLE health_runs (id TEXT PRIMARY KEY, ts TEXT, scope TEXT, root TEXT, version TEXT, "
                "fingerprint TEXT, user_id TEXT, client_id TEXT, blocking INTEGER, warnings INTEGER, fixed INTEGER)"
            )
            con.execute("INSERT INTO health_runs VALUES ('r1','t','machine','','1','fp','u','c',0,0,0)")
        run_migrations(self.db)
        with sqlite3.connect(self.db) as con:
            row = con.execute("SELECT id FROM health_runs").fetchone()
            self.assertEqual("r1", row[0])
            self.assertIn(
                "open_projects", {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            )

    def test_migration_files_are_ordered(self):
        versions = [v for v, _ in list_migration_files()]
        self.assertEqual(sorted(versions), versions)


class ProjectRegistryDbTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def _registry(self, env: dict | None = None) -> ProjectRegistry:
        return ProjectRegistry(self.tmp, env or {"ORCH_HOME": str(self.tmp)})

    def test_import_from_json_on_first_run(self):
        folder = self.tmp / "repo"
        folder.mkdir()
        payload = [
            {"id": "p1", "name": "repo", "path": str(folder), "opened_at": 10.0, "owner": "a@x.com", "owner_name": "A"}
        ]
        (self.tmp / "projects.json").write_text(json.dumps(payload), encoding="utf-8")
        reg = self._registry()
        projects = reg.all()
        self.assertEqual(1, len(projects))
        self.assertEqual("p1", projects[0].id)
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])

    def test_import_missing_json_is_noop(self):
        reg = self._registry()
        self.assertEqual([], reg.all())

    def test_import_empty_json(self):
        (self.tmp / "projects.json").write_text("[]", encoding="utf-8")
        reg = self._registry()
        self.assertEqual([], reg.all())

    def test_import_corrupt_json(self):
        (self.tmp / "projects.json").write_text("{not json", encoding="utf-8")
        reg = self._registry()
        self.assertEqual([], reg.all())

    def test_dual_write_updates_json_and_db(self):
        folder = self.tmp / "app"
        folder.mkdir()
        reg = self._registry()
        reg.open(str(folder), "dev@x.com", "Dev")
        self.assertTrue((self.tmp / "projects.json").is_file())
        data = json.loads((self.tmp / "projects.json").read_text(encoding="utf-8"))
        self.assertEqual(1, len(data))
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])

    def test_json_sync_off_writes_only_db(self):
        folder = self.tmp / "only-db"
        folder.mkdir()
        reg = self._registry({"ORCH_HOME": str(self.tmp), "ORCH_PROJECTS_JSON_SYNC": "0"})
        reg.open(str(folder))
        self.assertFalse((self.tmp / "projects.json").exists())
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])

    def test_read_fallback_when_db_write_fails(self):
        folder = self.tmp / "fallback"
        folder.mkdir()
        (self.tmp / "projects.json").write_text(
            json.dumps([{"id": "j1", "name": "fallback", "path": str(folder), "opened_at": 1}]),
            encoding="utf-8",
        )
        reg = self._registry()
        with mock.patch.object(LocalDatabase, "list_open_projects", side_effect=sqlite3.OperationalError("db locked")):
            loaded = reg.all()
        self.assertEqual("j1", loaded[0].id)

    def test_save_fallback_to_json_when_db_unavailable(self):
        folder = self.tmp / "save-fb"
        folder.mkdir()
        reg = self._registry()
        with mock.patch.object(LocalDatabase, "replace_open_projects", side_effect=sqlite3.DatabaseError("fail")):
            project = reg.open(str(folder), "u@x.com", "U")
        self.assertTrue((self.tmp / "projects.json").is_file())
        data = json.loads((self.tmp / "projects.json").read_text(encoding="utf-8"))
        self.assertEqual(project.id, data[0]["id"])

    def test_projects_json_sync_flag(self):
        self.assertTrue(projects_json_sync_enabled({"ORCH_PROJECTS_JSON_SYNC": "1"}))
        self.assertFalse(projects_json_sync_enabled({"ORCH_PROJECTS_JSON_SYNC": "0"}))


if __name__ == "__main__":
    unittest.main()
