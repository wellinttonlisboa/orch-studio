"""The journal of the terminals in SQL: filters, search, sort, pages, total and filter options, over the API."""

import json
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.infrastructure.local_db import LocalDatabase
from orchstudio.infrastructure.migrations import list_migration_files, run_migrations
from orchstudio.infrastructure.terminal_journal import JournalQuery, TerminalJournal, parse_card_key
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo
from test_device_pairing import free_port


def _open(db: Path, pid: str, name: str) -> None:
    with sqlite3.connect(db) as con:
        con.execute(
            "INSERT INTO open_projects (id, name, path, opened_at, owner, owner_name) VALUES (?,?,?,?,?,?)",
            (pid, name, f"/code/{name}", "2026-01-01T00:00:00Z", "ana@x.com", "Ana"),
        )


class TerminalJournalTest(unittest.TestCase):
    def setUp(self):
        self.db = Path(tempfile.mkdtemp()) / "orch.db"
        self.local = LocalDatabase(self.db)
        run_migrations(self.db)
        _open(self.db, "p1", "calculator")
        _open(self.db, "p2", "phone")
        self.journal = TerminalJournal(self.local)
        for i, (project, card, command) in enumerate(
            [("", "", "ls"), ("p1", "38", "pytest -k pix"), ("p1", "41", "echo 100%"), ("p2", "7", "npm test")]
        ):
            self.journal.record_command(
                {
                    "ts": f"2026-12-14T10:0{i}:00Z",
                    "project": project,
                    "card": card,
                    "command": command,
                    "name": "Ana",
                    "terminal": f"t{i % 2}",
                }
            )
        agent = {"source": "activity", "actor": "agent", "result": "ok", "origin": "skill"}
        self.journal.replace_project(
            "p1",
            "f1",
            [
                {
                    **agent,
                    "key": "a1",
                    "ts": "2026-12-14T11:00:00Z",
                    "card": "38",
                    "command": "implement",
                    "seconds": 48.0,
                    "cost": 0.11,
                },
                {
                    **agent,
                    "key": "a2",
                    "ts": "2026-12-14T11:01:00Z",
                    "card": "38",
                    "command": "review",
                    "seconds": 12.0,
                    "cost": 0.3,
                },
            ],
            {"38": "Pix payment", "41": "Add two numbers"},
        )

    def page(self, **kw):
        return self.journal.page(JournalQuery(visible=("p1", "p2"), **kw))

    def test_every_row_newest_first_with_the_total(self):
        page = self.page()
        self.assertEqual(6, page["total"])
        self.assertEqual(["review", "implement", "npm test"], [r["command"] for r in page["rows"][:3]])
        self.assertEqual(("calculator", "Pix payment"), (page["rows"][0]["projectName"], page["rows"][0]["cardTitle"]))

    def test_filters_by_several_projects_cards_and_actor(self):
        self.assertEqual(4, self.page(projects=("p1",))["total"])
        self.assertEqual(5, self.page(projects=("p1", ""))["total"])
        cards = self.page(cards=(("p1", "38"), ("p2", "7")))
        self.assertEqual({"38", "7"}, {r["card"] for r in cards["rows"]})
        self.assertEqual(4, cards["total"])
        self.assertEqual(2, self.page(actors=("agent",))["total"])
        self.assertEqual(1, self.page(projects=("p1",), cards=(("p1", "38"),), actors=("developer",))["total"])

    def test_keeps_one_terminal(self):
        self.assertEqual(["npm test", "pytest -k pix"], [r["command"] for r in self.page(terminal="t1")["rows"]])

    def test_searches_the_command_text_literally(self):
        self.assertEqual(["echo 100%"], [r["command"] for r in self.page(q="100%")["rows"]])
        self.assertEqual(0, self.page(q="1_0")["total"])
        self.assertEqual(["pytest -k pix"], [r["command"] for r in self.page(q="PYTEST")["rows"]])

    def test_sorts_by_date_duration_and_cost(self):
        self.assertEqual("ls", self.page(sort="oldest")["rows"][0]["command"])
        self.assertEqual(["implement", "review"], [r["command"] for r in self.page(sort="duration")["rows"][:2]])
        self.assertEqual(["review", "implement"], [r["command"] for r in self.page(sort="cost")["rows"][:2]])

    def test_pages_with_limit_and_offset(self):
        first = self.page(limit=4)
        self.assertEqual((4, 4, 6), (len(first["rows"]), first["nextOffset"], first["total"]))
        last = self.page(limit=4, offset=4)
        self.assertEqual((2, None), (len(last["rows"]), last["nextOffset"]))
        ids = [r["id"] for r in first["rows"] + last["rows"]]
        self.assertEqual(len(ids), len(set(ids)))

    def test_rows_of_projects_no_longer_in_the_studio_never_show(self):
        page = self.journal.page(JournalQuery(visible=("p2",)))
        self.assertEqual({"", "p2"}, {r["project"] for r in page["rows"]})

    def test_invalid_queries_are_refused(self):
        for bad in ({"sort": "name"}, {"limit": 0}, {"limit": 500}, {"offset": -1}, {"actors": ("robot",)}):
            with self.assertRaises(ValueError):
                JournalQuery(visible=(), **bad)
        with self.assertRaises(ValueError):
            parse_card_key("38")
        self.assertEqual(("p1", "38"), parse_card_key("p1/38"))

    def test_options_count_projects_and_cards_scoped_to_the_chosen_projects(self):
        options = self.journal.options(JournalQuery(visible=("p1", "p2")))
        self.assertEqual({"p1": 4, "p2": 1, "": 1}, {p["id"]: p["count"] for p in options["projects"]})
        self.assertEqual(
            {"p1/38": (3, "Pix payment"), "p1/41": (1, "Add two numbers"), "p2/7": (1, "")},
            {c["key"]: (c["count"], c["title"]) for c in options["cards"]},
        )
        scoped = self.journal.options(JournalQuery(visible=("p1", "p2"), projects=("p2",)))
        self.assertEqual(["p2/7"], [c["key"] for c in scoped["cards"]])
        self.assertEqual(3, len(scoped["projects"]))  # the project list ignores the project filter

    def test_resync_replaces_the_agent_rows_and_keeps_the_terminal_commands(self):
        self.assertTrue(self.journal.is_current("p1", "f1"))
        self.journal.replace_project("p1", "f2", [], {})
        self.assertFalse(self.journal.is_current("p1", "f1"))
        self.assertEqual(4, self.page()["total"])


class MoveTerminalCommandsTest(unittest.TestCase):
    def test_version_12_moves_the_terminal_commands_with_the_project_id(self):
        db = Path(tempfile.mkdtemp()) / "orch.db"
        folder = Path(tempfile.mkdtemp())
        with sqlite3.connect(db) as con:
            con.execute("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)")
            con.executemany(
                "INSERT INTO schema_migrations VALUES (?, '2026-01-01T00:00:00Z')",
                [(v,) for v, _ in list_migration_files() if v < 12],
            )
            con.execute(
                "CREATE TABLE terminal_commands (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, root TEXT, terminal TEXT, "
                "cwd TEXT, card TEXT, user_id TEXT, name TEXT, command TEXT)"
            )
            con.execute("CREATE TABLE open_projects (id TEXT, name TEXT, path TEXT, opened_at TEXT, removed_at TEXT)")
            con.execute("INSERT INTO open_projects VALUES ('p1', 'calc', ?, '2026', NULL)", (str(folder),))
            con.executemany(
                "INSERT INTO terminal_commands (ts, root, terminal, cwd, card, user_id, name, command) "
                "VALUES (?,?,?,?,?,?,?,?)",
                [
                    ("2026-12-14T10:00:00Z", str(folder.resolve()), "t1", "/", "38", "a@x", "Ana", "make"),
                    ("2026-12-14T10:01:00Z", "", "t2", "~", "", "a@x", "Ana", "ls"),
                    ("2026-12-14T10:02:00Z", "/gone", "t3", "/", "", "a@x", "Ana", "rm"),
                ],
            )
        self.assertEqual([12], [v for v in run_migrations(db) if v == 12])
        with sqlite3.connect(db) as con:
            rows = con.execute("SELECT project, card, command, terminal FROM journal_entries ORDER BY ts").fetchall()
            tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertEqual([("p1", "38", "make", "t1"), ("", "", "ls", "t2")], rows)
        self.assertNotIn("terminal_commands", tables)


class JournalApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.port = free_port()
        self.studio = Studio(self.port, {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")})
        self.client = TestClient(create_app(self.studio))
        self.headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"}
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)  # the git user of the repo signs, as in the server tests
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})

    def tearDown(self):
        os.chdir(self.cwd)

    def get(self, url: str):
        return self.client.get(url, headers=self.headers)

    def test_the_api_filters_pages_and_lists_the_options(self):
        pid = self.client.post("/api/projects", headers=self.headers, json={"path": str(self.repo.path)}).json()["id"]
        created = self.client.post(
            f"/api/projects/{pid}/cards",
            headers=self.headers,
            json={"id": "77", "title": "Statement", "type": "feature"},
        )
        self.assertEqual(200, created.status_code, created.text)
        state = self.repo.path / "specs" / "77" / ".state"
        state.mkdir(parents=True, exist_ok=True)
        activity = {"type": "activity_completed", "ts": "2026-12-14T11:00:00Z", "skill": "implement", "ok": True}
        with (state / "workflow.jsonl").open("a", encoding="utf-8") as handle:
            handle.write(json.dumps({**activity, "seq": 1, "model": "sonnet", "cost": 0.2}) + "\n")
        journal = TerminalJournal(self.studio.local_db())
        journal.record_command({"ts": "2026-12-14T10:00:00Z", "project": pid, "card": "77", "command": "make test"})
        journal.record_command({"ts": "2026-12-14T10:01:00Z", "project": "", "command": "ls"})

        page = self.get(f"/api/terminals/journal?project={pid}&actor=agent").json()
        self.assertEqual(1, page["total"])
        self.assertEqual(
            ("implement", "agent", "Statement"),
            (page["rows"][0]["command"], page["rows"][0]["who"], page["rows"][0]["cardTitle"]),
        )
        both = self.get(f"/api/terminals/journal?project={pid}&project=&limit=1").json()
        self.assertEqual((1, 1), (len(both["rows"]), both["nextOffset"]))
        self.assertGreaterEqual(both["total"], 3)
        self.assertEqual(1, self.get("/api/terminals/journal?q=make").json()["total"])
        cards = self.get(f"/api/terminals/journal?card={pid}/77&sort=cost").json()
        self.assertEqual("implement", cards["rows"][0]["command"])

        options = self.get(f"/api/terminals/journal/options?project={pid}").json()
        self.assertIn(pid, [p["id"] for p in options["projects"]])
        self.assertEqual([(f"{pid}/77", "Statement")], [(c["key"], c["title"]) for c in options["cards"]])

        self.assertEqual(422, self.get("/api/terminals/journal?sort=name").status_code)
        self.assertEqual(422, self.get("/api/terminals/journal?limit=1000").status_code)
        self.assertEqual(400, self.get("/api/terminals/journal?card=77").status_code)
