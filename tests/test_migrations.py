"""Migrações do banco local e transição projects.json -> orch.db."""

from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from orchstudio.infrastructure.local_db import LocalDatabase
from orchstudio.infrastructure.migrations import (
    LEGACY_OWNER_FALLBACK,
    applied_versions,
    list_migration_files,
    run_migrations,
)
from orchstudio.infrastructure.workspace import (
    MISSING_GIT_IDENTITY_MESSAGE,
    ProjectRegistry,
    projects_json_sync_enabled,
)


class MigrationRunnerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.db = self.tmp / "orch.db"

    def test_migrations_from_empty_db(self):
        applied = run_migrations(self.db)
        self.assertEqual([1, 2, 3, 4, 5], applied)
        with sqlite3.connect(self.db) as con:
            tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertIn("schema_migrations", tables)
            self.assertIn("health_runs", tables)
            self.assertIn("open_projects", tables)
            self.assertEqual(
                [1, 2, 3, 4, 5], [row[0] for row in con.execute("SELECT version FROM schema_migrations ORDER BY 1")]
            )
            self.assertIn("sprints", tables)

    def test_migrations_are_idempotent(self):
        self.assertEqual([1, 2, 3, 4, 5], run_migrations(self.db))
        self.assertEqual([], run_migrations(self.db))
        with sqlite3.connect(self.db) as con:
            self.assertEqual(5, len(applied_versions(con)))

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

    def test_migration_003_backfills_empty_owner(self):
        run_migrations(self.db)
        with sqlite3.connect(self.db) as con:
            con.execute("DELETE FROM schema_migrations WHERE version=3")
            con.execute(
                "CREATE TABLE open_projects_old AS SELECT id, name, path, opened_at, owner, owner_name FROM open_projects"
            )
            con.execute("DROP TABLE open_projects")
            con.execute(
                "CREATE TABLE open_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, "
                "opened_at REAL NOT NULL DEFAULT 0, owner TEXT NOT NULL DEFAULT '', owner_name TEXT NOT NULL DEFAULT '')"
            )
            folder = self.tmp / "p"
            folder.mkdir()
            con.execute(
                "INSERT INTO open_projects VALUES ('x','p',?,1.0,'','')",
                (str(folder),),
            )
        with mock.patch(
            "orchstudio.infrastructure.migrations._global_git_identity",
            return_value=("Dev@X.com", "Dev"),
        ):
            self.assertEqual([3], run_migrations(self.db))
        with sqlite3.connect(self.db) as con:
            row = con.execute("SELECT owner, removed_at FROM open_projects WHERE id='x'").fetchone()
            self.assertEqual("dev@x.com", row[0])
            self.assertIsNone(row[1])

    def test_migration_003_uses_legacy_fallback_without_identity(self):
        run_migrations(self.db)
        with sqlite3.connect(self.db) as con:
            con.execute("DELETE FROM schema_migrations WHERE version=3")
            con.execute("DROP TABLE open_projects")
            con.execute(
                "CREATE TABLE open_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, "
                "opened_at REAL NOT NULL DEFAULT 0, owner TEXT NOT NULL DEFAULT '', owner_name TEXT NOT NULL DEFAULT '')"
            )
            folder = self.tmp / "q"
            folder.mkdir()
            con.execute("INSERT INTO open_projects VALUES ('y','q',?,1.0,'','')", (str(folder),))
        with (
            mock.patch("orchstudio.infrastructure.migrations._global_git_identity", return_value=("", "")),
            mock.patch("orchstudio.infrastructure.migrations._identity_from_home", return_value=("", "")),
        ):
            self.assertEqual([3], run_migrations(self.db))
        with sqlite3.connect(self.db) as con:
            self.assertEqual(LEGACY_OWNER_FALLBACK, con.execute("SELECT owner FROM open_projects").fetchone()[0])

    def test_open_projects_rejects_empty_owner_insert(self):
        run_migrations(self.db)
        folder = self.tmp / "bad"
        folder.mkdir()
        with sqlite3.connect(self.db) as con, self.assertRaises(sqlite3.IntegrityError):
            con.execute(
                "INSERT INTO open_projects (id,name,path,opened_at,owner,owner_name) VALUES ('a','bad',?,1,'','')",
                (str(folder),),
            )

    def test_sqlite_pragmas_on_local_database(self):
        db = LocalDatabase(self.db)
        pragmas = db.sqlite_pragmas()
        self.assertEqual("wal", pragmas["journal_mode"].lower())
        self.assertEqual("1", pragmas["foreign_keys"])
        self.assertEqual("5000", pragmas["busy_timeout"])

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
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects WHERE removed_at IS NULL").fetchone()[0])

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
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects WHERE removed_at IS NULL").fetchone()[0])

    def test_json_sync_off_writes_only_db(self):
        folder = self.tmp / "only-db"
        folder.mkdir()
        reg = self._registry({"ORCH_HOME": str(self.tmp), "ORCH_PROJECTS_JSON_SYNC": "0"})
        reg.open(str(folder), "solo@x.com", "Solo")
        self.assertFalse((self.tmp / "projects.json").exists())
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects WHERE removed_at IS NULL").fetchone()[0])

    def test_read_fallback_when_db_write_fails(self):
        folder = self.tmp / "fallback"
        folder.mkdir()
        (self.tmp / "projects.json").write_text(
            json.dumps([{"id": "j1", "name": "fallback", "path": str(folder), "opened_at": 1, "owner": "x@y.com"}]),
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

    def test_reopen_other_identity_keeps_owner(self):
        folder = self.tmp / "owned"
        folder.mkdir()
        reg = self._registry()
        first = reg.open(str(folder), "Ana@X.com", "Ana")
        second = reg.open(str(folder), "bia@x.com", "Bia")
        self.assertEqual("ana@x.com", first.owner)
        self.assertEqual("ana@x.com", second.owner)

    def test_forget_soft_delete_and_restore_same_owner(self):
        folder = self.tmp / "soft"
        folder.mkdir()
        reg = self._registry()
        opened = reg.open(str(folder), "owner@x.com", "Owner")
        reg.forget(opened.id)
        self.assertEqual([], reg.all())
        restored = reg.open(str(folder), "other@x.com", "Other")
        self.assertEqual("owner@x.com", restored.owner)
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects").fetchone()[0])
            self.assertIsNone(db.execute("SELECT removed_at FROM open_projects WHERE id=?", (opened.id,)).fetchone()[0])

    def test_removed_not_in_json_mirror(self):
        folder = self.tmp / "json-soft"
        folder.mkdir()
        reg = self._registry()
        opened = reg.open(str(folder), "a@x.com", "A")
        reg.forget(opened.id)
        data = json.loads((self.tmp / "projects.json").read_text(encoding="utf-8"))
        self.assertEqual([], data)

    def test_open_without_git_identity_fails(self):
        folder = self.tmp / "nogit"
        folder.mkdir()
        reg = self._registry()
        with (
            mock.patch("orchstudio.infrastructure.migrations.git_identity_at", return_value=("", "")),
            mock.patch("orchstudio.infrastructure.migrations._global_git_identity", return_value=("", "")),
            mock.patch("orchstudio.infrastructure.migrations._identity_from_home", return_value=("", "")),
            mock.patch("orchstudio.infrastructure.migrations._profile_fallback", return_value=("", "")),
            self.assertRaises(ValueError) as ctx,
        ):
            reg.open(str(folder), "", "")
        self.assertIn("Git", str(ctx.exception))
        self.assertEqual(MISSING_GIT_IDENTITY_MESSAGE, str(ctx.exception))

    def test_claim_assigns_owner_to_legacy_json_import(self):
        folder = self.tmp / "legacy"
        folder.mkdir()
        (self.tmp / "projects.json").write_text(
            json.dumps([{"id": "a", "name": "legacy", "path": str(folder), "opened_at": 1}]),
            encoding="utf-8",
        )
        with mock.patch(
            "orchstudio.infrastructure.migrations._global_git_identity",
            return_value=("ana@x.com", "Ana"),
        ):
            reg = self._registry()
        self.assertEqual("ana@x.com", reg.all()[0].owner)
        reg.claim("bia@x.com", "Bia")
        self.assertEqual("ana@x.com", reg.all()[0].owner)


if __name__ == "__main__":
    unittest.main()
