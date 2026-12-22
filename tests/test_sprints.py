"""Sprints: goal and days off, edit (moving the next empty sprints), remove only without cards, close moving the open
cards, never a card into a sprint that ended, and the numbers of the Sprints screen."""

import datetime as dt
import json
import sys
import unittest

from tests.test_cli import STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain.sprints import Sprint, SprintCalendar

D = dt.date.fromisoformat


class SprintDomainTest(unittest.TestCase):
    def test_days_off_are_not_working_days_and_round_trip(self):
        s = Sprint("26", "Sprint 26", "2026-12-21", "2027-01-01", off=("2027-01-01", "2026-12-25", "2026-12-25"))
        self.assertEqual(("2026-12-25", "2027-01-01"), s.off)
        self.assertEqual(8, s.working_days())
        self.assertNotIn(D("2026-12-25"), s.dates())
        self.assertEqual(s, Sprint.from_dict(json.loads(json.dumps(s.to_dict()))))
        self.assertNotIn("goal", s.to_dict())  # empty fields stay out of the file
        with self.assertRaises(ValueError):
            Sprint.from_dict({"id": "1", "name": "x", "start": "2026-12-01", "end": "2026-12-02", "off": "2026-12-01"})

    def test_an_edit_pushes_the_next_empty_sprints_and_never_one_with_cards(self):
        cal = SprintCalendar(
            [
                Sprint("26", "S26", "2026-12-21", "2027-01-01"),
                Sprint("27", "S27", "2027-01-04", "2027-01-15"),
                Sprint("28", "S28", "2027-01-18", "2027-01-29"),
            ]
        )
        moved = cal.replace(Sprint("26", "S26", "2026-12-21", "2027-01-05"), movable={"27", "28"})
        self.assertEqual(
            [("27", "2027-01-06", "2027-01-19"), ("28", "2027-01-20", "2027-02-02")],
            [(b.id, b.start, b.end) for _, b in moved],
        )  # each keeps its working days
        cal = SprintCalendar(
            [Sprint("26", "S26", "2026-12-21", "2027-01-01"), Sprint("27", "S27", "2027-01-04", "2027-01-15")]
        )
        with self.assertRaisesRegex(ValueError, "which has cards"):
            cal.replace(Sprint("26", "S26", "2026-12-21", "2027-01-05"), movable=set())

    def test_a_card_never_goes_into_a_sprint_that_ended_or_was_closed(self):
        cal = SprintCalendar(
            [
                Sprint("24", "S24", "2026-11-23", "2026-12-04"),
                Sprint("25", "S25", "2026-12-07", "2026-12-18"),
                Sprint("26", "S26", "2026-12-21", "2027-01-01", closed_at="2026-12-10T10:00:00"),
            ]
        )
        with self.assertRaisesRegex(ValueError, "ended on 2026-12-04"):
            cal.resolve("24", D("2026-12-10"))
        with self.assertRaisesRegex(ValueError, "ended"):
            cal.resolve("26", D("2026-12-10"))
        self.assertEqual("25", cal.resolve(None, D("2026-12-10")).id)


class SprintCliTest(CliTestCase):
    def sprint(self, *args, expect=0):
        return self.repo.orch("sprint", *args, expect=expect)

    def test_add_edit_close_and_remove_keep_cards_and_numbers_right(self):
        r = self.repo
        today = dt.date.today()
        start = today + dt.timedelta(days=90)
        while start.weekday():
            start += dt.timedelta(days=1)
        self.sprint(
            "add",
            "2",
            "--start",
            start.isoformat(),
            "--days",
            "5",
            "--goal",
            "Extrato",
            "--off",
            (start + dt.timedelta(days=2)).isoformat(),
        )
        self.sprint("add", "3")
        listed = {s["id"]: s for s in json.loads(self.sprint("--json"))}
        self.assertEqual(("Extrato", 5), (listed["2"]["goal"], listed["2"]["working_days"]))
        self.assertEqual(listed["3"]["start"], (start + dt.timedelta(days=8)).isoformat())  # after the day off

        r.orch("new", "70", "--type", "feature", "--title", "Extrato", "--sprint", "2")
        out = self.sprint("edit", "2", "--days", "7")
        self.assertIn("sprint 3 moved", out)  # empty: it moves forward
        self.sprint("add", "4")
        r.orch("new", "71", "--type", "bug", "--title", "Erro", "--sprint", "3")
        self.assertIn("which has cards", self.sprint("edit", "2", "--days", "12", expect=1))
        self.assertIn("has cards", self.sprint("remove", "3", expect=1))
        self.sprint("remove", "4")

        r.orch("new", "72", "--type", "feature", "--title", "Aberto")  # current sprint 1
        self.assertIn("say where they go", self.sprint("close", "1", expect=1))
        self.assertIn("1 open card(s) → 2", self.sprint("close", "1", "--to", "2"))
        self.assertIn("ended", r.orch("new", "73", "--type", "bug", "--title", "x", "--sprint", "1", expect=1))
        events = [
            json.loads(x) for x in (r.task("72") / ".state" / "events.jsonl").read_text(encoding="utf-8").splitlines()
        ]
        moved = [e for e in events if e.get("type") == "sprint"]
        self.assertEqual(("2", "1", "sprint 1 closed"), (moved[-1]["sprint"], moved[-1]["previous"], moved[-1]["note"]))

    def test_the_sprints_screen_counts_what_is_in_each_sprint(self):
        r = self.repo
        r.orch("new", "80", "--type", "feature", "--title", "Um")
        r.orch("new", "81", "--type", "bug", "--title", "Dois")
        sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
        import os

        from orchstudio.interface.container import Container
        from orchstudio.interface.sprint_report import report

        old = dict(os.environ)
        os.environ.update(r.env)
        try:
            data = report(Container(r.path, dict(r.env)), "1")
        finally:
            os.environ.clear()
            os.environ.update(old)
        s = data["sprint"]
        self.assertEqual((2, 0), (s["cards"], s["shipped"]))
        self.assertEqual({"80", "81"}, {c["id"] for c in s["items"]})
        self.assertEqual({"define"}, {c["part"] for c in s["items"]})
        self.assertEqual(2, s["parts"]["define"])
        self.assertTrue(s["burndown"] and s["burndown"][0]["ideal"] == 2)
        self.assertEqual(["Ana Dev"], [p["name"] for p in s["developers"]])


class SprintReportSkipTest(unittest.TestCase):
    def test_report_skips_projects_without_orch(self):
        import tempfile
        from pathlib import Path
        from unittest.mock import MagicMock

        sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
        from orchstudio.interface.sprint_report import report

        with tempfile.TemporaryDirectory() as tmp:
            bare = Path(tmp) / "bare-repo"
            bare.mkdir()
            studio = MagicMock()
            studio.projects.all.return_value = [MagicMock(id="bare", path=str(bare), name="bare")]
            c = MagicMock()
            c.clock.now.return_value = "2026-01-15"
            c.sprints.return_value.calendar.return_value.current.return_value = None
            c.sprints.return_value.calendar.return_value.sprints = []
            report(c, studio=studio)
            studio.container.assert_not_called()


if __name__ == "__main__":
    unittest.main()


class SprintTeamTest(unittest.TestCase):
    def test_the_team_has_who_created_cards_and_who_decided_on_them(self):
        sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
        from orchstudio.interface.sprint_report import _deciders, _developers

        events = [
            {"type": "create", "user": "ana@x"},
            {"type": "approve", "user": "bia@x", "actor": "Bia Lima"},
            {"type": "activity", "user": "bot"},
            {"type": "reject", "user": "bia@x", "actor": "Bia Lima"},
        ]
        card = {
            "owner": "ana@x",
            "ownerName": "Ana Dev",
            "initials": "AD",
            "situation": "you",
            "cost": 1.5,
            "deciders": _deciders(events, {}),
        }
        self.assertEqual(
            [("Ana Dev", 1, 0), ("Bia Lima", 0, 1)],
            [(p["name"], p["cards"], p["decisions"]) for p in _developers([card])],
        )
