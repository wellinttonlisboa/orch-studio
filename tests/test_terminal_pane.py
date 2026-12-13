"""The Orch Studio pane of the Claude Code mod: each tab's data from `orch mod pane`, the developer's own source control
through `orch mod git`, and the full studio opened on the same view with `orch mod open`."""

import json
import socket
import subprocess
import sys
import unittest
import urllib.request

from tests.test_cli import STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.interface.claude_mod.pane import age, bars, initials, status_line


class PaneRulesTest(unittest.TestCase):
    def test_four_bars_follow_the_part_of_the_journey_and_who_holds_it(self):
        self.assertEqual(["done", "you", "todo", "todo"], bars("you", 1))
        self.assertEqual(["done", "done", "agents", "todo"], bars("agent", 2))
        self.assertEqual(["next", "todo", "todo", "todo"], bars("ready", 0))
        self.assertEqual(["done"] * 4, bars("done", 3))

    def test_the_status_says_what_the_card_waits_for(self):
        gate = {"name": "plan", "choice": "approve", "waiting": [{"target": "plan"}], "openQuestions": []}
        self.assertEqual("◆ plan · approve plan", status_line({"situation": "you", "gate": gate}))
        self.assertEqual(
            "? 2 question(s) to answer",
            status_line({"situation": "you", "gate": {**gate, "openQuestions": ["Q1", "Q2"]}}),
        )
        self.assertEqual("▶ implement:TASK-3", status_line({"situation": "agent"}, {"activity": "implement:TASK-3"}))

    def test_initials_and_age(self):
        self.assertEqual("AD", initials("Ana Dev", "ana@example.com"))
        self.assertEqual("BI", initials("", "bia@example.com"))
        self.assertEqual("", age(None))


class PaneCliTest(CliTestCase):
    def pane(self, *args):
        return json.loads(self.repo.orch("mod", "pane", *args))

    def test_board_and_card_tabs(self):
        r = self.repo
        r.orch("new", "80", "--type", "feature", "--title", "Extrato")
        board = self.pane("board")
        self.assertEqual("1", board["sprint"]["id"])
        card = board["cards"][0]
        self.assertEqual(
            ("80", "ready", ["next", "todo", "todo", "todo"], "AD", True),
            (card["id"], card["situation"], card["bars"], card["initials"], card["mine"]),
        )
        view = self.pane("card", "80")
        self.assertEqual(["Define", "Plan", "Build", "Deliver"], [g["label"] for g in view["groups"]])
        self.assertEqual("1", view["sprint"]["id"])
        self.assertIn("which card", r.orch("mod", "pane", "card", expect=1))

    def test_commit_tab_stages_shows_diffs_and_commits_the_cards_pending_work(self):
        r = self.repo
        r.commit("base")
        r.orch("new", "81", "--type", "feature", "--title", "Limite")
        r.commit("card")
        (r.path / "novo.txt").write_text("um\n", encoding="utf-8")
        (r.path / "f0.txt").write_text("mudou\n", encoding="utf-8")
        git = self.pane("git")
        self.assertIn("novo.txt", [f["path"] for f in git["untracked"]])
        self.assertIn("f0.txt", [f["path"] for f in git["changed"]])
        self.assertEqual("+um", self.pane("diff", "novo.txt")["text"].splitlines()[-1])
        staged = json.loads(r.orch("mod", "git", "stage", "--targets", "novo.txt"))
        self.assertEqual(["novo.txt"], [f["path"] for f in staged["staged"]])
        self.assertEqual(1, staged["staged"][0]["added"])
        self.assertIn("+um", self.pane("diff", "novo.txt", "--staged")["text"])
        # the card waits for a commit: committing in the pane closes that gate with the card in the message
        events = r.path / "specs" / "81" / ".state" / "events.jsonl"
        with events.open("a", encoding="utf-8") as handle:
            handle.write(
                json.dumps(
                    {"card": "81", "ts": "2026-12-09T10:00:00-03:00", "type": "commit_pending", "scope": "TASK-1"}
                )
                + "\n"
            )
        self.assertEqual("81", self.pane("git")["pending"]["card"])
        done = json.loads(r.orch("mod", "git", "commit", "--text", "adiciona o arquivo"))
        self.assertIn("#81 adiciona o arquivo", done["done"])
        self.assertIsNone(done["pending"])
        self.assertIn("f0.txt", [f["path"] for f in done["changed"]])  # only what was staged went in
        self.assertIn("nothing staged", r.orch("mod", "git", "commit", "--text", "x", expect=1))
        json.loads(r.orch("mod", "git", "discard", "--targets", "f0.txt"))
        self.assertNotIn("f0.txt", [f["path"] for f in self.pane("git")["changed"]])

    def test_agents_do_not_use_the_persons_source_control(self):
        out = self.repo.orch("mod", "git", "stage", "--targets", "x", env={"ORCH_AGENT": "1"}, expect=1)
        self.assertIn("agents do not use the pane", out)

    def test_usage_by_period_with_the_terminal_by_day(self):
        r = self.repo
        r.orch("new", "82", "--type", "bug", "--title", "Saldo")
        r.orch("mod", "usage", "82", "--tokens-in", "1000", "--tokens-out", "200")
        today = self.pane("usage", "--period", "today")
        self.assertEqual((1200, 1200, 0), (today["total"], today["terminal"], today["agents"]))
        self.assertEqual([{"card": "82", "tokens": 1200}], today["byCard"])
        sprint = self.pane("usage")
        self.assertEqual(("1", 1200), (sprint["label"], sprint["total"]))
        numbers = sprint["sprint"]  # the same numbers as the studio's Sprints screen
        self.assertEqual(
            ("current", 1, 0, 1), (numbers["state"], numbers["cards"], numbers["shipped"], numbers["parts"]["define"])
        )
        self.assertIsNone(self.pane("usage", "--period", "today")["sprint"])
        self.assertIn(
            "starts after it ends",
            r.orch(
                "mod", "pane", "usage", "--period", "custom", "--start", "2026-12-10", "--end", "2026-12-01", expect=1
            ),
        )

    def test_open_goes_to_the_app_only_on_a_mac_that_has_it(self):
        sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
        from orchstudio.interface.claude_mod import pane
        from orchstudio.interface.container import Container

        self.assertEqual("/p/x/c/7/live", pane._view_path("x", "runs", "7"))
        self.assertEqual("/p/x/sessions", pane._view_path("x", "runs", None))
        self.assertEqual("/p/x/files?panel=git", pane._view_path("x", "commit", None))
        c = Container(self.repo.path, dict(self.repo.env))
        if sys.platform != "darwin":
            self.assertIsNone(pane.open_in_app(c, "card", "7"))  # elsewhere: the browser
        self.assertIsNone(
            pane.open_in_app(Container(self.repo.path, {**self.repo.env, "ORCH_STUDIO_BROWSER": "1"}), "board")
        )

    def test_open_starts_the_studio_once_and_opens_the_same_view(self):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        env = {"ORCH_TERMINAL_STUDIO_PORT": str(port), "BROWSER": "true"}
        first = json.loads(self.repo.orch("mod", "open", "card", "83", env=env))
        try:
            self.assertTrue(first["started"])
            self.assertTrue(first["url"].startswith(f"http://127.0.0.1:{port}/p/"))
            self.assertTrue(first["url"].endswith("/c/83"))
            again = json.loads(self.repo.orch("mod", "open", "commit", env=env))
            self.assertFalse(again["started"])  # the same studio, with its key kept for the terminal
            self.assertTrue(again["url"].endswith("/files?panel=git"))
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=5) as page:
                self.assertEqual(200, page.status)
        finally:
            try:  # the studio started for the test (pkill is not on Windows; there the process ends with the run)
                subprocess.run(["pkill", "-f", f"serve --no-open --port {port}"], check=False)
            except OSError:
                pass


if __name__ == "__main__":
    unittest.main()
