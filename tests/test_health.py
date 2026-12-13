"""orch doctor is a gate: after an install nothing runs before it, and nothing runs while a required check fails.
The developer is whoever git says, never the system account."""

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from tests.test_cli import Repo


class GateTest(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.mkdtemp())
        self.repo = Repo(self.base)
        self.home = Path(self.repo.env["ORCH_HOME"])

    def test_nothing_runs_before_the_doctor_nor_while_something_is_pending(self):
        r = self.repo
        fresh = {"ORCH_HOME": str(self.base / "fresh-home")}  # a terminal where orch was just installed
        out = r.orch("new", "1", "--type", "feature", "--title", "x", env=fresh, expect=3)
        self.assertIn("has not been checked here yet", out)
        from sprint_fixture import open_sprint

        open_sprint(r.path, home=Path(fresh["ORCH_HOME"]))
        self.assertIn("Ready", r.orch("doctor", env=fresh))
        r.orch("new", "1", "--type", "feature", "--title", "x", env=fresh)

        from orchstudio.infrastructure.local_db import LocalDatabase

        LocalDatabase(self.home / "orch.db").replace_sprints([])
        self.assertIn("1 pending item(s)", r.orch("doctor", expect=1))
        refused = r.orch("next", "1", expect=3)
        self.assertIn("orch is stopped: 1 pending item(s)", refused)
        self.assertIn("sprint", refused)
        self.assertIn("orch doctor --fix", refused)
        r.orch("next", "1", env={"CI": "true"})  # the pipeline has its own checks and no developer
        self.assertIn("skipped", r.orch("doctor", "--fix", "--no-input", expect=1))  # a suggestion needs a yes
        self.assertIn("agents do not fix", r.orch("doctor", "--fix", env={"ORCH_AGENT": "1"}, expect=1))
        self.assertIn("Sprint 1 opened", r.orch("doctor", "--fix", "--yes"))
        r.orch("next", "1")

        with sqlite3.connect(self.home / "orch.db") as db:  # every run is kept, by scope
            runs = db.execute("SELECT scope, blocking, fixed, user_id FROM health_runs ORDER BY ts, rowid").fetchall()
            self.assertEqual({"machine", "repo"}, {row[0] for row in runs})
            self.assertEqual(("repo", 0, 1, "ana@example.com"), runs[-1])
            fixed = db.execute("SELECT fixed FROM health_checks WHERE key = 'sprint' AND fixed != ''").fetchone()[0]
            self.assertIn("opened", fixed)

    def test_without_a_git_email_there_is_no_developer_and_nothing_runs(self):
        r = self.repo
        r.git("config", "--unset", "user.email")
        env = {"GIT_CONFIG_GLOBAL": str(self.base / "no-global"), "GIT_CONFIG_NOSYSTEM": "1"}
        refused = r.orch("next", "1", env=env, expect=3)
        self.assertIn("git user", refused)
        me = json.loads(r.orch("whoami", "--json", env=env))
        self.assertEqual("", me["user"])  # never the login of the system account
        report = json.loads(r.orch("doctor", "--json", env=env, expect=1))
        user = next(c for c in report["checks"] if c["key"] == "git-user")
        self.assertEqual(("machine", "manual"), (user["scope"], user["how"]))
        self.assertIn("git config --global user.email", user["fix"])


class ProfileTest(unittest.TestCase):
    def test_name_and_email_are_written_to_git_and_the_developer_follows_git(self):
        r = Repo(Path(tempfile.mkdtemp()))
        before = json.loads(r.orch("whoami", "--json"))
        r.orch("whoami", "--name", "Ana Souza", "--email", "Ana.Souza@Example.com", "--repo")
        self.assertEqual("Ana Souza", r.git("config", "user.name").strip())
        r.git("config", "user.email", "ana.s@example.com")  # changed in git directly
        me = json.loads(r.orch("whoami", "--json"))
        self.assertEqual(("ana.s@example.com", "Ana Souza", before["client"]), (me["user"], me["name"], me["client"]))
        r.orch("new", "9", "--type", "feature", "--title", "x")  # no new doctor needed for a new git user
        team = json.loads((r.path / ".orch" / "team.json").read_text(encoding="utf-8"))
        self.assertIn("ana.s@example.com", team["users"])
        self.assertIn("not an e-mail", r.orch("whoami", "--email", "nope", expect=1))
        self.assertIn("agents do not change", r.orch("whoami", "--name", "Bot", env={"ORCH_AGENT": "1"}, expect=1))

    def test_the_avatar_is_kept_in_this_terminals_database(self):
        r = Repo(Path(tempfile.mkdtemp()))
        photo = r.path / "me.png"
        photo.write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 100)
        self.assertIn("avatar: yes", r.orch("whoami", "--avatar", str(photo)))
        with sqlite3.connect(Path(r.env["ORCH_HOME"]) / "orch.db") as db:
            kind, data = db.execute(
                "SELECT avatar_type, avatar FROM profiles WHERE user_id = 'ana@example.com'"
            ).fetchone()
        self.assertEqual(("image/png", photo.read_bytes()), (kind, data))
        fake = r.path / "fake.png"
        fake.write_bytes(b"GIF89a" + b"0" * 10)
        self.assertIn("not the image its type says", r.orch("whoami", "--avatar", str(fake), expect=1))
        self.assertIn("avatar: no", r.orch("whoami", "--no-avatar"))


if __name__ == "__main__":
    unittest.main()
