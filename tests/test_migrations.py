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
from orchstudio.infrastructure.workspace import MISSING_GIT_IDENTITY_MESSAGE, ProjectRegistry


class MigrationRunnerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.db = self.tmp / "orch.db"

    def test_migrations_from_empty_db(self):
        applied = run_migrations(self.db)
        self.assertEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], applied)
        with sqlite3.connect(self.db) as con:
            tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertIn("schema_migrations", tables)
            self.assertIn("health_runs", tables)
            self.assertIn("open_projects", tables)
            self.assertEqual(
                [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
                [row[0] for row in con.execute("SELECT version FROM schema_migrations ORDER BY 1")],
            )
            self.assertIn("sprints", tables)
            self.assertIn("machine_settings", tables)
            self.assertIn("pairing_challenges", tables)
            self.assertIn("device_sessions", tables)
            self.assertIn("push_subscriptions", tables)
            self.assertIn("push_preferences", tables)
            self.assertIn("journal_entries", tables)
            self.assertNotIn("terminal_commands", tables)

    def test_migrations_are_idempotent(self):
        self.assertEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], run_migrations(self.db))
        self.assertEqual([], run_migrations(self.db))
        with sqlite3.connect(self.db) as con:
            self.assertEqual(12, len(applied_versions(con)))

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
        run_migrations(self.tmp / "orch.db")
        reg = self._registry()
        projects = reg.all()
        self.assertEqual(1, len(projects))
        self.assertEqual("p1", projects[0].id)
        self.assertFalse((self.tmp / "projects.json").exists())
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

    def test_open_persists_only_db(self):
        folder = self.tmp / "app"
        folder.mkdir()
        reg = self._registry()
        reg.open(str(folder), "dev@x.com", "Dev")
        self.assertFalse((self.tmp / "projects.json").exists())
        with sqlite3.connect(self.tmp / "orch.db") as db:
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM open_projects WHERE removed_at IS NULL").fetchone()[0])
            opened = db.execute("SELECT opened_at FROM open_projects").fetchone()[0]
            self.assertTrue(str(opened).endswith("Z"))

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

    def test_machine_settings_import_removes_json(self):
        (self.tmp / "models.json").write_text(json.dumps({"mode": "auto"}), encoding="utf-8")
        run_migrations(self.tmp / "orch.db")
        self.assertFalse((self.tmp / "models.json").exists())
        db = LocalDatabase(self.tmp / "orch.db")
        self.assertEqual("auto", (db.get_setting("models") or {}).get("mode"))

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
            json.dumps([{"id": "a", "name": "legacy", "path": str(folder), "opened_at": 1, "owner": "ana@x.com"}]),
            encoding="utf-8",
        )
        run_migrations(self.tmp / "orch.db")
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
