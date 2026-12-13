"""Who did it and in which sprint: every record carries the developer and the terminal, every card a sprint."""

import datetime as dt
import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tests.test_cli import STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain.identity import Identity, developer_id, register
from orchstudio.domain.sprints import Sprint, SprintCalendar, add_working_days, card_sprint


def day(text):
    return dt.date.fromisoformat(text)


class SprintRulesTest(unittest.TestCase):
    def setUp(self):
        self.calendar = SprintCalendar(
            [
                Sprint("24", "Sprint 24", "2026-11-30", "2026-12-11"),  # Monday to Friday
                Sprint("23", "Sprint 23", "2026-11-16", "2026-11-27"),
            ]
        )

    def test_the_current_sprint_is_the_one_that_covers_today(self):
        self.assertEqual("24", self.calendar.current(day("2026-12-09")).id)
        self.assertIsNone(self.calendar.current(day("2026-12-12")))
        self.assertEqual(["23", "24"], [s.id for s in self.calendar.sprints])  # kept in date order

    def test_a_card_goes_to_the_sprint_named_or_the_current_one_and_never_without_one(self):
        with self.assertRaisesRegex(ValueError, "sprint 23 ended on 2026-11-27"):  # its numbers are closed
            self.calendar.resolve("Sprint 23", day("2026-12-09"))
        self.assertEqual("24", self.calendar.resolve("Sprint 24", day("2026-12-09")).id)
        self.assertEqual("24", self.calendar.resolve(None, day("2026-12-09")).id)
        with self.assertRaisesRegex(ValueError, "no sprint covers 2026-12-14.*24.*ended 2026-12-11"):
            self.calendar.resolve(None, day("2026-12-14"))
        with self.assertRaisesRegex(ValueError, "no sprint 99"):
            self.calendar.resolve("99", day("2026-12-09"))

    def test_the_next_sprint_follows_the_last_one(self):
        self.assertEqual(("25", day("2026-12-14"), 10), self.calendar.following(day("2026-12-09")))
        self.assertEqual(("1", day("2026-12-14"), 10), SprintCalendar([]).following(day("2026-12-12")))  # a Saturday
        self.assertEqual(day("2026-12-25"), add_working_days(day("2026-12-14"), 10))

    def test_sprints_cannot_overlap_or_repeat_and_dates_must_make_sense(self):
        with self.assertRaisesRegex(ValueError, "overlaps sprint 24"):
            self.calendar.add(Sprint("25", "Sprint 25", "2026-12-10", "2026-12-20"))
        with self.assertRaisesRegex(ValueError, "already exists"):
            self.calendar.add(Sprint("24", "x", "2027-01-01", "2027-01-02"))
        with self.assertRaisesRegex(ValueError, "after end"):
            Sprint("26", "x", "2027-01-10", "2027-01-02")
        with self.assertRaisesRegex(ValueError, "YYYY-MM-DD"):
            Sprint("26", "x", "10/01/2027", "2027-01-02")

    def test_working_days_and_the_day_of_the_sprint(self):
        sprint = self.calendar.get("24")
        self.assertEqual(10, sprint.working_days())
        self.assertEqual(8, sprint.day_of(day("2026-12-09")))
        self.assertEqual(0, sprint.day_of(day("2026-11-29")))

    def test_the_cards_sprint_is_the_last_one_its_events_set(self):
        events = [{"type": "create", "sprint": "23"}, {"type": "approve"}, {"type": "sprint", "sprint": "24"}]
        self.assertEqual("24", card_sprint(events))
        self.assertEqual("", card_sprint([{"type": "approve"}]))


class IdentityRulesTest(unittest.TestCase):
    def test_the_developer_is_the_git_email_and_never_the_system_account(self):
        self.assertEqual("ana@example.com", developer_id(" Ana@Example.com "))
        self.assertEqual("", developer_id(""))
        nobody = Identity("", "Ana", "", "ana", "mac", "c1", "2026-12-09")
        self.assertFalse(nobody.from_git)
        self.assertFalse(register({}, nobody))  # nobody joins the team without a git e-mail

    def test_the_team_record_keeps_every_developer_and_every_terminal_once(self):
        team = {}
        mac = Identity("ana@example.com", "Ana", "ana@example.com", "ana", "mac", "c1", "2026-12-09")
        self.assertTrue(register(team, mac))
        self.assertFalse(register(team, mac))
        self.assertTrue(register(team, Identity("ana@example.com", "Ana", "ana@example.com", "ana", "pc", "c2", "x")))
        self.assertEqual(["ana@example.com"], list(team["users"]))
        self.assertEqual({"c1": "mac", "c2": "pc"}, {k: v["host"] for k, v in team["clients"].items()})


class PeopleAndSprintsCliTest(CliTestCase):
    def test_a_card_needs_a_sprint_and_can_move_to_another(self):
        r = self.repo
        from orchstudio.infrastructure.local_db import LocalDatabase

        LocalDatabase(Path(r.env["ORCH_HOME"]) / "orch.db").replace_sprints([])
        out = r.orch("new", "70", "--type", "feature", "--title", "Extrato", expect=1)
        self.assertIn("no sprint covers", out)
        self.assertFalse((r.path / "specs" / "70").exists())
        today = dt.date.today()
        start = today - dt.timedelta(days=today.weekday())  # this week's Monday
        self.assertIn("sprint added: 24", r.orch("sprint", "add", "24", "--start", start.isoformat(), "--days", "10"))
        self.assertIn("sprint added: 25", r.orch("sprint", "add"))  # follows the last one
        self.assertIn("overlaps", r.orch("sprint", "add", "26", "--start", start.isoformat(), "--days", "2", expect=1))
        ask = json.loads(r.orch("ask", "new", "70", "--type", "feature", "--title", "Extrato"))
        self.assertTrue(ask["ready"])
        self.assertEqual(
            (["24", "25"], "24", True),
            (ask["questions"][0]["choices"], ask["questions"][0]["default"], ask["questions"][0]["confirm"]),
        )  # the mod still asks it
        self.assertIn("(sprint 24)", r.orch("new", "70", "--type", "feature", "--title", "Extrato"))
        self.assertIn("(sprint 25)", r.orch("new", "71", "--type", "hotfix", "--title", "Fora", "--sprint", "25"))
        self.assertIn("24", r.orch("sprint", "current", "--quiet"))
        self.assertIn(
            "card 70: sprint 24 → 25", r.orch("sprint", "move", "70", "25", "--reason", "ficou para a próxima")
        )
        self.assertIn("already in sprint 25", r.orch("sprint", "move", "70", "25", expect=1))
        listing = json.loads(r.orch("sprint", "list", "--json"))
        self.assertEqual({"24": [], "25": ["70", "71"]}, {s["id"]: s["cards"] for s in listing})
        self.assertIn("has cards", r.orch("sprint", "remove", "25", expect=1))

    def test_every_record_carries_the_developer_and_the_terminal(self):
        r = self.repo
        me = json.loads(r.orch("whoami", "--json"))
        self.assertEqual(("ana@example.com", "Ana Dev"), (me["user"], me["name"]))
        self.assertEqual(32, len(me["client"]))
        r.orch("new", "72", "--type", "feature", "--title", "Limite")
        r.orch("workflow", "cancel", "72")
        records = [
            json.loads(line)
            for name in ("events.jsonl", "workflow.jsonl")
            for line in (r.path / "specs" / "72" / ".state" / name).read_text(encoding="utf-8").splitlines()
        ]
        self.assertTrue(records)
        for record in records:
            self.assertEqual((me["user"], me["client"]), (record["user"], record["client"]))
        self.assertEqual(len(records), len({rec["uid"] for rec in records}))  # each record has its own id
        team = json.loads((r.path / ".orch" / "team.json").read_text(encoding="utf-8"))
        self.assertEqual("Ana Dev", team["users"]["ana@example.com"]["name"])
        self.assertEqual("ana@example.com", team["clients"][me["client"]]["user"])
        again = json.loads(r.orch("whoami", "--setup", "--json"))
        self.assertEqual(me["client"], again["client"])  # recording again keeps the terminal

    def test_the_database_and_the_report_count_by_sprint_and_by_developer(self):
        r = self.repo
        r.orch("new", "73", "--type", "feature", "--title", "Limite")
        r.orch("index")
        with sqlite3.connect(r.path / ".orch" / "orch.db") as db:
            self.assertEqual(("1", "ana@example.com"), db.execute("SELECT sprint_id, created_by FROM tasks").fetchone())
            self.assertEqual("Sprint 1", db.execute("SELECT name FROM sprints").fetchone()[0])
            self.assertEqual("Ana Dev", db.execute("SELECT name FROM users").fetchone()[0])
            self.assertEqual(1, db.execute("SELECT COUNT(*) FROM clients").fetchone()[0])
            user, client, uid = db.execute(
                "SELECT user_id, client_id, uid FROM events WHERE type = 'create'"
            ).fetchone()
            self.assertEqual("ana@example.com", user)
            self.assertTrue(client and uid)
        report = r.orch("report")
        self.assertIn("## By sprint", report)
        self.assertIn("| 1 Sprint 1 |", report)
        self.assertIn("| Ana Dev <ana@example.com> | 1 |", report)

    def test_init_records_the_developer_and_says_when_there_is_no_sprint(self):
        r = self.repo
        from pathlib import Path

        from orchstudio.infrastructure.local_db import LocalDatabase

        LocalDatabase(Path(r.env["ORCH_HOME"]) / "orch.db").replace_sprints([])
        out = r.orch("init", "--no-analysis")
        self.assertIn("user: ana@example.com", out)
        self.assertIn("sprints: none yet", out)

    def test_whoami_works_outside_a_project_as_at_install_time(self):
        outside = Path(tempfile.mkdtemp())
        subprocess.run(["git", "init", "-q"], cwd=outside, check=True)
        subprocess.run(["git", "config", "user.email", "bia@example.com"], cwd=outside, check=True)
        proc = subprocess.run(
            [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), "whoami", "--setup"],
            cwd=outside,
            capture_output=True,
            text=True,
            env={**self.repo.env, "ORCH_HOME": str(outside / "home")},
        )
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("user:   bia@example.com", proc.stdout)
        self.assertIsNotNone(
            __import__("sqlite3")
            .connect(outside / "home" / "orch.db")
            .execute("SELECT 1 FROM machine_settings WHERE key='identity'")
            .fetchone()
        )
        self.assertFalse((outside / ".orch").exists())  # no team file outside a project


if __name__ == "__main__":
    unittest.main()
