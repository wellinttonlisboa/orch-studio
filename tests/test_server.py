"""orch serve: the API Orch Studio uses, over real HTTP on 127.0.0.1."""

import base64
import json
import os
import socket
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.application.errors import FlowError
from orchstudio.interface.server import Studio, make_handler, serve
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)  # the init skill already read the code
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.port = free_port()
        env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")}
        self.studio = Studio(self.port, env)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", self.port), make_handler(self.studio))
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.cwd = os.getcwd()
        os.chdir(self.repo.path)  # the git user of the repo signs the decisions
        self.repo.orch("doctor", env={"ORCH_HOME": str(self.tmp / "home")})  # this terminal checked, as after install

    def tearDown(self):
        os.chdir(self.cwd)
        self.httpd.shutdown()
        self.httpd.server_close()

    def call(self, method, path, body=None, token=True, host=None):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data, method=method)
        request.add_header("Content-Type", "application/json")
        if token:
            request.add_header("X-Orch-Token", self.studio.token)
        if host:
            request.add_header("Host", host)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, json.loads(response.read() or b"null")
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read() or b"null")

    def test_open_a_project_create_a_card_and_answer_from_the_browser(self):
        self.assertEqual(self.call("GET", "/api/projects", token=False)[0], 403)
        self.assertEqual(self.call("GET", "/api/projects", host="evil.example:80")[0], 403)
        folders = self.call("GET", f"/api/folders?path={self.tmp}")[1]
        self.assertIn("repo", [f["name"] for f in folders["folders"]])
        status, project = self.call("POST", "/api/projects", {"path": str(self.repo.path)})
        self.assertEqual(status, 200)
        self.assertTrue(project["initialized"])
        pid = project["id"]
        self.assertEqual(self.call("GET", "/api/projects")[1][0]["id"], pid)

        tree = self.call("GET", f"/api/projects/{pid}/tree")[1]
        self.assertIn(".orch/config.json", tree["files"])
        self.assertIn('"orchestrator"', self.call("GET", f"/api/projects/{pid}/file?path=.orch/config.json")[1]["text"])
        self.assertEqual(self.call("GET", f"/api/projects/{pid}/file?path=../../etc/passwd")[0], 400)

        status, card = self.call(
            "POST", f"/api/projects/{pid}/cards", {"id": "77", "title": "Extrato por período", "type": "feature"}
        )
        self.assertEqual(status, 200, card)
        self.assertEqual(card["phase"], "specify")
        board = self.call("GET", f"/api/projects/{pid}/board")[1]
        self.assertEqual([c["id"] for c in board], ["77"])
        page = self.call("GET", f"/api/projects/{pid}/cards?status=idle&scope=all&pageSize=1")[1]
        self.assertEqual([c["id"] for c in page["items"]], ["77"])
        self.assertEqual((page["total"], page["counts"]["status"]["all"]), (1, 1))
        self.assertEqual(self.call("GET", f"/api/projects/{pid}/cards?status=you")[1]["items"], [])
        refused = self.call("GET", f"/api/projects/{pid}/cards?status=nope")
        self.assertEqual((refused[0], refused[1]["error"]["code"]), (400, "api.error.invalid_param"))
        detail = self.call("GET", f"/api/projects/{pid}/cards/77")[1]
        self.assertEqual(len(detail["phases"]), 10)
        self.assertEqual(detail["phases"][1]["label"], "Análise técnica")
        self.assertEqual(detail["phases"][3]["label"], "Plano de desenvolvimento")

        # A decision the engine refuses comes back as a readable error, not a crash.
        status, error = self.call("POST", f"/api/projects/{pid}/cards/77/approve", {"target": "feature"})
        self.assertEqual(status, 400)
        self.assertIn("error", error)
        self.assertEqual(
            self.call("POST", f"/api/projects/{pid}/cards/77/deploy", {"env": "homolog", "version": "v1"})[0], 400
        )

        # The review and the live activity of a card come as JSON.
        usage = self.repo.path / ".orch" / "cache" / "terminal-usage.json"
        usage.parent.mkdir(parents=True, exist_ok=True)
        usage.write_text(
            json.dumps({"77": {"turns": 2, "tokens_in": 10, "tokens_out": 4, "cache_read": 90, "ms": 3000}})
        )
        review = self.call("GET", f"/api/projects/{pid}/cards/77/review")[1]
        self.assertEqual(review["files"], [])
        self.assertEqual(
            review["costs"]["terminal"],
            {"turns": 2, "tokens_in": 10, "tokens_out": 4, "cache_read": 90, "cache_write": 0, "ms": 3000},
        )
        self.assertEqual(
            {
                "summary",
                "flow",
                "steps",
                "criteria",
                "tests",
                "findings",
                "issues",
                "timeline",
                "prompts",
                "costs",
                "metrics",
            }
            - set(review),
            set(),
        )
        self.assertEqual(set(review["costs"]), {"summary", "waits", "activities", "terminal"})
        live_dir = self.repo.path / ".orch" / "cache" / "live"
        live_dir.mkdir(parents=True, exist_ok=True)
        (live_dir / "77.jsonl").write_text(
            "\n".join(
                json.dumps(r)
                for r in [
                    {"type": "orch_activity", "skill": "specify", "model": "opus", "started": 1.0},
                    {
                        "type": "assistant",
                        "message": {
                            "content": [
                                {"type": "text", "text": "lendo"},
                                {"type": "tool_use", "name": "Read", "input": {"file_path": "a.py"}},
                            ]
                        },
                    },
                ]
            )
            + "\n",
            encoding="utf-8",
        )
        live = self.call("GET", f"/api/projects/{pid}/cards/77/live")[1]
        self.assertEqual([i["event"] for i in live["items"]], ["start", "text", "tool"])
        self.assertEqual(live["items"][2]["detail"], "a.py")

        # A new card can bring what the developer wrote and attached; it lands in specs/<id>/source/ for refinement.
        status, card = self.call(
            "POST",
            f"/api/projects/{pid}/cards",
            {
                "id": "78",
                "title": "Extrato em PDF",
                "type": "feature",
                "description": "Precisa do logo no topo.",
                "attachments": [{"name": "../../exemplo extrato.png", "data": base64.b64encode(b"PNG").decode()}],
            },
        )
        self.assertEqual(status, 200, card)
        source = self.repo.path / "specs" / "78" / "source"
        self.assertEqual((source / "card.md").read_text(encoding="utf-8"), "Precisa do logo no topo.\n")
        self.assertEqual((source / "attachments" / "exemplo-extrato.png").read_bytes(), b"PNG")
        self.assertEqual(self.call("GET", f"/api/projects/{pid}/tracker/78")[1]["found"], False)
        search = self.call("GET", f"/api/projects/{pid}/tracker?q=extrato&state=open")
        self.assertEqual(search[0], 200)
        self.assertEqual(search[1]["tracker"], "none")
        self.assertEqual(search[1]["items"], [])

        # Size and severity: the developer's choice is written; "auto" (or nothing) leaves it to the agent.
        self.assertEqual(
            self.call(
                "POST", f"/api/projects/{pid}/cards", {"id": "79", "title": "x", "type": "feature", "size": "large"}
            )[0],
            200,
        )
        self.assertIn(
            "size: large\nsize_reason: escolhido pelo desenvolvedor",
            (self.repo.path / "specs/79/spec.md").read_text(encoding="utf-8"),
        )
        self.assertEqual(
            self.call(
                "POST", f"/api/projects/{pid}/cards", {"id": "80", "title": "y", "type": "bug", "severity": "auto"}
            )[0],
            200,
        )
        self.assertRegex((self.repo.path / "specs/80/spec.md").read_text(encoding="utf-8"), r"(?m)^severity:\s*$")
        facts = {c["id"]: c["facts"] for c in self.call("GET", f"/api/projects/{pid}/board")[1]}
        self.assertEqual((facts["79"]["size"]["set"], facts["79"]["size"]["by"]), (True, "developer"))
        self.assertEqual((facts["78"]["size"]["set"], facts["78"]["refined"]), (False, False))
        self.assertEqual(facts["78"]["tests"]["levels"], {})
        tokens = {c["id"]: c["tokens"] for c in self.call("GET", f"/api/projects/{pid}/board")[1]}
        self.assertEqual(tokens["78"], {"in": 0, "out": 0, "cacheRead": 0, "cacheWrite": 0})

        # Sprints: the form lists them and can add the next one; a card goes to the one chosen (moving one is the CLI's).
        sprints = self.call("GET", f"/api/projects/{pid}/sprints")[1]
        self.assertEqual((sprints["current"], sprints["next"]["id"]), ("1", "2"))
        self.assertEqual(facts["79"]["sprint"], "1")
        added = self.call("POST", f"/api/projects/{pid}/sprints", {})[1]
        self.assertEqual([s["state"] for s in added["sprints"]], ["current", "planned"])
        self.assertEqual(
            self.call(
                "POST", f"/api/projects/{pid}/cards", {"id": "81", "title": "z", "type": "feature", "sprint": "2"}
            )[0],
            200,
        )
        self.repo.orch("sprint", "move", "79", "2", "--reason", "ficou", env={"ORCH_HOME": str(self.tmp / "home")})
        moved = {s["id"]: s["cards"] for s in self.call("GET", f"/api/projects/{pid}/sprints")[1]["sprints"]}
        self.assertEqual(moved["2"], ["79", "81"])
        status, error = self.call(
            "POST", f"/api/projects/{pid}/cards", {"id": "82", "title": "w", "type": "feature", "sprint": "9"}
        )
        self.assertEqual(status, 400, error)

        # A developer takes an answer back while the artifact is a draft.
        feature = self.repo.path / "specs" / "78" / "spec.md"
        text = feature.read_text(encoding="utf-8")
        feature.write_text(
            text.replace(
                "## Dúvidas em aberto", "## Dúvidas em aberto\n- **QUESTION-1** [open] A ou B?\n  - opção: A", 1
            ),
            encoding="utf-8",
        )
        self.assertEqual(
            self.call("POST", f"/api/projects/{pid}/cards/78/answer", {"question": "QUESTION-1", "text": "A"})[0], 200
        )
        self.assertIn("[answered]", feature.read_text(encoding="utf-8"))
        self.assertEqual(self.call("POST", f"/api/projects/{pid}/cards/78/reopen", {"question": "QUESTION-1"})[0], 200)
        self.assertIn("**QUESTION-1** [open]", feature.read_text(encoding="utf-8"))
        self.assertNotIn("  - resposta: A (", feature.read_text(encoding="utf-8"))

    def test_settings_choose_the_models_for_me_or_for_the_team(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        view = self.call("GET", f"/api/projects/{pid}/models")[1]
        self.assertEqual([m["name"] for m in view["catalog"]], ["haiku", "sonnet", "opus", "fable"])
        self.assertIn("stats", view["steps"][0])
        status, view = self.call(
            "POST", f"/api/projects/{pid}/models", {"scope": "mine", "skill": "review", "model": "fable"}
        )
        self.assertEqual(status, 200)
        review = next(s for s in view["steps"] if s["skill"] == "review")
        self.assertEqual((review["effective"], review["mine"]), ("fable", "fable"))
        view = self.call("POST", f"/api/projects/{pid}/models", {"scope": "team", "fixed": "opus"})[1]
        self.assertEqual(view["team"], {"mode": "fixed", "fixed": "opus"})
        self.assertEqual(self.call("POST", f"/api/projects/{pid}/models", {"scope": "team", "fixed": "gpt"})[0], 400)
        self.assertEqual(
            self.call("POST", f"/api/projects/{pid}/models", {"scope": "mine", "reset": True})[1]["mine"]["changes"], 0
        )

    def test_the_studio_shows_what_is_pending_and_runs_nothing_until_it_is_fixed(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        from orchstudio.infrastructure.local_db import LocalDatabase

        LocalDatabase(self.tmp / "home" / "orch.db").replace_sprints([])
        health = self.call("POST", f"/api/projects/{pid}/health", {})[1]
        self.assertFalse(health["ok"])
        self.assertEqual(["sprint"], [i["key"] for i in health["pending"]])
        self.assertEqual("partial", health["pending"][0]["how"])
        self.assertEqual({"machine", "repo"}, {c["scope"] for c in health["checks"]})
        status, refused = self.call("POST", f"/api/projects/{pid}/cards", {"id": "78", "title": "x", "type": "feature"})
        self.assertEqual(423, status)
        self.assertEqual("sprint", refused["health"]["pending"][0]["key"])
        fixed = self.call(
            "POST", f"/api/projects/{pid}/health", {"fix": True, "only": ["sprint"], "accept": ["sprint"]}
        )[1]
        self.assertTrue(fixed["ok"])
        self.assertIn("opened", next(c for c in fixed["checks"] if c["key"] == "sprint")["fixed"])
        self.assertEqual(
            200, self.call("POST", f"/api/projects/{pid}/cards", {"id": "78", "title": "x", "type": "feature"})[0]
        )

    def test_without_the_project_context_no_card_and_no_session_start(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        (self.repo.path / "AGENTS.md").unlink()
        (self.repo.path / "src").mkdir(exist_ok=True)
        (self.repo.path / "src" / "app.py").write_text("print(1)\n")
        health = self.call("POST", f"/api/projects/{pid}/health", {})[1]
        context = next(c for c in health["checks"] if c["key"] == "context")
        self.assertEqual((False, False), (context["ok"], context["required"]))  # orch still runs
        self.assertTrue(health["ok"])
        status, refused = self.call("POST", f"/api/projects/{pid}/cards", {"id": "79", "title": "x", "type": "feature"})
        self.assertEqual(400, status)
        self.assertEqual("project.context.required", refused["error"]["code"])
        self.assertEqual(400, self.call("POST", f"/api/projects/{pid}/sessions", {"title": "x"})[0])
        analyzed(self.repo.path)
        self.call("POST", f"/api/projects/{pid}/health", {})
        self.assertEqual(
            200, self.call("POST", f"/api/projects/{pid}/cards", {"id": "79", "title": "x", "type": "feature"})[0]
        )

    def test_the_profile_comes_from_git_and_the_avatar_is_kept_here(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        me = self.call("GET", f"/api/profile?project={pid}")[1]
        self.assertEqual(("ana@example.com", "Ana Dev", None), (me["email"], me["name"], me["avatar"]))
        png = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 64).decode()
        me = self.call(
            "POST",
            "/api/profile",
            {"project": pid, "name": "Ana Souza", "email": "Ana.Souza@Example.com", "scope": "repo", "avatar": png},
        )[1]
        self.assertEqual(("ana.souza@example.com", "Ana Souza", png), (me["email"], me["name"], me["avatar"]))
        self.assertEqual("Ana Souza", self.repo.git("config", "user.name").strip())  # written to git
        self.assertEqual(400, self.call("POST", "/api/profile", {"project": pid, "email": "nope"})[0])
        self.assertEqual(
            400, self.call("POST", "/api/profile", {"project": pid, "avatar": "data:image/gif;base64,R0lG"})[0]
        )
        self.assertIsNone(self.call("POST", "/api/profile", {"project": pid, "removeAvatar": True})[1]["avatar"])

    def test_settings_choose_the_models_of_this_machine_with_no_project(self):
        view = self.call("GET", "/api/models")[1]
        self.assertEqual("auto", view["mine"]["mode"])
        changed = self.call("POST", "/api/models", {"fixed": "sonnet"})[1]
        self.assertEqual(("fixed", "sonnet"), (changed["mine"]["mode"], changed["mine"]["fixed"]))
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        self.assertEqual("fixed", self.call("GET", f"/api/projects/{pid}/models")[1]["mine"]["mode"])  # every project

    def test_a_terminal_runs_the_shell_and_the_journal_keeps_the_commands(self):
        import base64 as b64

        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        status, term = self.call("POST", "/api/terminals", {"project": pid, "where": "project", "cols": 80, "rows": 20})
        self.assertEqual(200, status, term)
        self.assertEqual((str(self.repo.path), pid), (term["cwd"], term["project"]))
        self.call("POST", f"/api/terminals/{term['id']}/input", {"data": "echo orch-$((40+2))\r"})
        out, offset = b"", 0
        for _ in range(40):
            read = self.call("GET", f"/api/terminals/{term['id']}/read?from={offset}&wait=0.5")[1]
            out += b64.b64decode(read["data"])
            offset = read["next"]
            if b"orch-42" in out:
                break
        self.assertIn(b"orch-42", out)
        journal = self.call("GET", f"/api/terminals/journal?project={pid}")[1]["rows"]
        self.assertEqual("echo orch-$((40+2))", journal[0]["command"])
        self.assertEqual(
            ("developer", "terminal", term["id"], pid),
            (journal[0]["who"], journal[0]["origin"], journal[0]["terminal"], journal[0]["project"]),
        )
        self.call("POST", f"/api/terminals/{term['id']}/close", {})

    def test_the_journal_keeps_the_command_without_the_terminal_replies_or_keys(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        term = self.call("POST", "/api/terminals", {"project": pid, "where": "project", "cols": 80, "rows": 20})[1]
        replies = "\x1b]11;rgb:0b0b/1010/2222\x1b\\\x1b[35;1R\x1b[?62;22c\x1bP>|Orch Studio\x1b\\"
        self.call("POST", f"/api/terminals/{term['id']}/input", {"data": replies})
        self.call("POST", f"/api/terminals/{term['id']}/input", {"data": "echo journal-ok\x1b[D\x1b[C\r"})
        journal = self.call("GET", f"/api/terminals/journal?project={pid}")[1]["rows"]
        self.call("POST", f"/api/terminals/{term['id']}/close", {})
        self.assertEqual("echo journal-ok", journal[0]["command"])

    def test_a_terminal_opens_in_the_home_folder_with_no_project(self):
        status, term = self.call("POST", "/api/terminals", {"where": "home", "cols": 80, "rows": 20})
        self.assertEqual(200, status, term)
        self.assertEqual(("", "home"), (term["project"], term["kind"]))
        listed = self.call("GET", "/api/terminals")[1]
        self.assertEqual([term["id"]], [t["id"] for t in listed["terminals"]])
        self.call("POST", f"/api/terminals/{term['id']}/close", {})
        self.assertEqual([], self.call("GET", "/api/terminals")[1]["terminals"])
        self.assertIn("rows", self.call("GET", "/api/terminals/journal")[1])

    def test_a_project_belongs_to_who_opened_it(self):
        folder = Path(tempfile.mkdtemp()) / "phone"
        folder.mkdir()
        me = self.call("GET", "/api/profile")[1]
        opened = self.call("POST", "/api/projects", {"path": str(folder)})[1]
        self.assertTrue(opened["owner"])
        profile_user = (me.get("email") or me.get("user") or "").lower()
        if profile_user:
            self.assertEqual(profile_user, opened["owner"])
        from orchstudio.infrastructure.workspace import ProjectRegistry

        registry = ProjectRegistry(Path(tempfile.mkdtemp()))
        first = registry.open(str(folder), "Ana@X.com", "Ana")
        self.assertEqual(("ana@x.com", "Ana"), (first.owner, first.owner_name))
        self.assertEqual("ana@x.com", registry.open(str(folder), "bia@x.com", "Bia").owner)  # the first one stays
        older = Path(tempfile.mkdtemp())
        (older / "projects.json").write_text(
            json.dumps([{"id": "a", "name": "a", "path": str(folder), "opened_at": 1, "owner": "ana@example.com"}])
        )
        from orchstudio.infrastructure.migrations import run_migrations

        run_migrations(older / "orch.db")
        imported = ProjectRegistry(older)
        self.assertEqual("ana@example.com", imported.all()[0].owner)  # import sem dono: git desta máquina
        imported.claim("ana@x.com", "Ana")
        self.assertEqual("ana@example.com", ProjectRegistry(older).all()[0].owner)  # dono não troca no claim

    def test_start_project_on_a_folder_without_git(self):
        folder = Path(tempfile.mkdtemp()) / "calculator"
        folder.mkdir()
        (folder / "main.py").write_text("print(1)\n")
        pid = self.call("POST", "/api/projects", {"path": str(folder)})[1]["id"]
        status, body = self.call("POST", f"/api/projects/{pid}/init", {})
        self.assertEqual(200, status, body)
        self.assertTrue((folder / ".git").is_dir())
        self.assertTrue((folder / ".orch").is_dir())

    def test_the_card_of_a_project_on_the_projects_screen(self):
        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        self.call("POST", f"/api/projects/{pid}/cards", {"id": "91", "title": "Card", "type": "feature"})
        summary = self.call("GET", f"/api/projects/{pid}/summary")[1]
        self.assertEqual((1, 7, 7), (summary["open"], len(summary["openByDay"]), len(summary["costByDay"])))
        self.assertEqual(1, summary["openByDay"][-1])
        self.assertEqual(1, summary["cards"])
        self.assertEqual("1", summary["sprint"]["id"])
        self.assertEqual(["Ana Dev"], [p["name"] for p in summary["developers"]])

    def test_the_sprints_screen_creates_edits_closes_and_moves_cards(self):
        import datetime as dt

        pid = self.call("POST", "/api/projects", {"path": str(self.repo.path)})[1]["id"]
        start = dt.date.today() + dt.timedelta(days=120)
        while start.weekday():
            start += dt.timedelta(days=1)
        added = self.call(
            "POST",
            f"/api/projects/{pid}/sprints",
            {
                "start": start.isoformat(),
                "days": 5,
                "goal": "Extrato",
                "off": [(start + dt.timedelta(days=1)).isoformat()],
            },
        )[1]
        self.assertEqual("2", added["created"])
        self.call("POST", f"/api/projects/{pid}/cards", {"id": "90", "title": "Card", "type": "feature"})
        report = self.call("GET", f"/api/projects/{pid}/sprints?report=1")[1]
        self.assertEqual(["2", "1"], [s["id"] for s in report["sprints"]])  # newest first
        self.assertEqual(
            (1, "Extrato", 5),
            (report["sprints"][1]["cards"], report["sprints"][0]["goal"], report["sprints"][0]["workingDays"]),
        )
        self.assertEqual(
            404, self.call("POST", f"/api/projects/{pid}/cards/90/sprint", {"sprint": "2"})[0]
        )  # the CLI moves it
        studio_home = {"ORCH_HOME": str(self.tmp / "home")}
        self.repo.orch("sprint", "move", "90", "2", "--reason", "depois", env=studio_home)
        edited = self.call("POST", f"/api/projects/{pid}/sprints/2", {"goal": "Extrato e PIX", "days": 6})[1]
        self.assertEqual(("Extrato e PIX", 6), (edited["sprints"][0]["goal"], edited["sprints"][0]["workingDays"]))
        self.assertEqual(400, self.call("POST", f"/api/projects/{pid}/sprints/2/remove", {})[0])  # it has a card
        detail = self.call("GET", f"/api/projects/{pid}/sprints/2")[1]["sprint"]
        self.assertEqual(["90"], [c["id"] for c in detail["items"]])
        self.repo.orch("sprint", "move", "90", "1", env=studio_home)
        closed = self.call("POST", f"/api/projects/{pid}/sprints/1/close", {"to": "2", "cards": ["90"]})[1]
        self.assertEqual("closed", next(s for s in closed["sprints"] if s["id"] == "1")["state"])
        self.assertEqual(1, next(s for s in closed["sprints"] if s["id"] == "2")["cards"])

    def test_an_agent_session_cannot_start_the_studio(self):
        with self.assertRaises(FlowError):
            serve(free_port(), False, None, {"CLAUDECODE": "1"})


if __name__ == "__main__":
    unittest.main()


class PrepareProjectTest(unittest.TestCase):
    """Prepare project in the studio does what orch init --claude does in a terminal."""

    def setUp(self):
        import subprocess

        self.tmp = Path(tempfile.mkdtemp())
        self.root = self.tmp / "shop"
        (self.root / "src").mkdir(parents=True)
        (self.root / "src" / "Order.java").write_text("class Order {}\n")
        git = lambda *a: subprocess.run(["git", *a], cwd=self.root, capture_output=True, check=True)
        git("init", "-q")
        git("config", "user.email", "ana@example.com")
        git("config", "user.name", "Ana")
        git("add", "-A")
        git("commit", "-qm", "start")
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        self.studio = Studio(
            0, {**env, "ORCH_HOME": str(self.tmp / "home"), "ORCH_NO_INDEX": "1", "PATH": "/usr/bin:/bin"}
        )

    def test_prepare_links_claude_code_and_reports_what_the_analysis_must_fill(self):
        from unittest import mock

        project = self.studio.projects.open(str(self.root))
        self.assertFalse(project.to_dict()["initialized"])
        with mock.patch("shutil.which", return_value=None):  # a machine without Claude Code
            out = self.studio._init(project.id, self.root)
        for path in ("CLAUDE.md", "AGENTS.md", ".claude/settings.json", ".claude/skills", ".orch/config.json"):
            self.assertTrue((self.root / path).exists(), path)
        self.assertTrue(out["prepared"])
        self.assertTrue(out["claude"])
        # there is code and the blocks only the init skill writes are empty: the analysis is due
        self.assertTrue(out["needed"])
        self.assertIn("architecture", out["empty"])
        # without Claude Code the studio says so instead of starting a run that cannot work
        self.assertFalse(out["agent"])
        self.assertFalse(out["running"])
        from orchstudio.application.errors import CodedError

        with mock.patch("shutil.which", return_value=None), self.assertRaises(CodedError) as ctx:
            self.studio._analyze(project.id, self.root)
        self.assertEqual(ctx.exception.code, "project.init.claude_not_installed")


class LiveTodoTest(unittest.TestCase):
    """The agent's own task list reaches the studio as items, not as a bare tool name."""

    def test_todo_tools_become_todo_events(self):
        from orchstudio.infrastructure.live_feed import summarize

        write = {
            "type": "assistant",
            "message": {
                "content": [
                    {
                        "type": "tool_use",
                        "name": "TodoWrite",
                        "input": {
                            "todos": [
                                {"content": "Ler TASK-1", "status": "completed"},
                                {"content": "Testar", "status": "in_progress"},
                            ]
                        },
                    }
                ]
            },
        }
        self.assertEqual(
            summarize(write),
            {
                "kind": "agent",
                "event": "todo",
                "op": "set",
                "items": [{"text": "Ler TASK-1", "status": "completed"}, {"text": "Testar", "status": "in_progress"}],
            },
        )
        create = {
            "type": "assistant",
            "message": {"content": [{"type": "tool_use", "name": "TaskCreate", "input": {"subject": "Rodar testes"}}]},
        }
        self.assertEqual(summarize(create)["op"], "add")
        update = {
            "type": "assistant",
            "message": {
                "content": [{"type": "tool_use", "name": "TaskUpdate", "input": {"taskId": "1", "status": "completed"}}]
            },
        }
        self.assertEqual((summarize(update)["op"], summarize(update)["status"]), ("update", "completed"))


class GitPanelTest(unittest.TestCase):
    """The studio's source control panel: what is staged, changed and new, the history, and the developer's actions."""

    def setUp(self):
        import subprocess

        self.root = Path(tempfile.mkdtemp())
        self.git = lambda *a: (
            subprocess.run(["git", *a], cwd=self.root, capture_output=True, text=True, check=True).stdout
        )
        self.git("init", "-q")
        self.git("config", "user.email", "ana@example.com")
        self.git("config", "user.name", "Ana")
        (self.root / "a.txt").write_text("one\n")
        (self.root / "b.txt").write_text("b\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "start")

    def test_status_actions_and_history(self):
        from orchstudio.infrastructure.git_panel import GitError, GitPanel

        panel = GitPanel(self.root)
        (self.root / "a.txt").write_text("two\n")
        (self.root / "new.txt").write_text("n\n")
        s = panel.status()
        self.assertEqual(
            ([f["path"] for f in s["changed"]], [f["path"] for f in s["untracked"]], s["staged"]),
            (["a.txt"], ["new.txt"], []),
        )
        panel.stage(["a.txt"])
        self.assertEqual([f["path"] for f in panel.status()["staged"]], ["a.txt"])
        panel.unstage(["a.txt"])
        self.assertEqual(panel.status()["staged"], [])
        with self.assertRaises(GitError):
            panel.commit("nada staged")
        sha = panel.commit("muda a", everything=True)
        self.assertEqual(panel.log(1)[0]["short"], sha)
        self.assertEqual(panel.log(1)[0]["subject"], "muda a")
        files = {p: (b, a) for p, b, a in panel.commit_files(panel.log(1)[0]["sha"])}
        self.assertEqual(files["a.txt"], ("one\n", "two\n"))
        (self.root / "b.txt").write_text("changed\n")
        (self.root / "tmp.txt").write_text("x\n")
        panel.discard(["b.txt", "tmp.txt"])
        self.assertEqual((self.root / "b.txt").read_text(), "b\n")
        self.assertFalse((self.root / "tmp.txt").exists())
        with self.assertRaises(GitError):
            panel.stage(["../fora.txt"])


class SessionCommitFromPanelTest(unittest.TestCase):
    """A commit made from the Git panel whose message cites #SESSION-n counts as that session's commit."""

    def test_the_panel_commit_is_recorded_in_the_session(self):
        import subprocess

        root = Path(tempfile.mkdtemp()) / "shop"
        root.mkdir()
        git = lambda *a: subprocess.run(["git", *a], cwd=root, capture_output=True, text=True, check=True).stdout
        git("init", "-q")
        git("config", "user.email", "ana@example.com")
        git("config", "user.name", "Ana")
        (root / "a.txt").write_text("one\n")
        git("add", "-A")
        git("commit", "-qm", "start")
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        subprocess.run(
            [sys.executable, str(Path(__file__).resolve().parents[1] / "scripts" / "orch.py"), "init", "--no-input"],
            cwd=root,
            env={**env, "ORCH_NO_INDEX": "1"},
            capture_output=True,
            check=True,
        )
        studio = Studio(0, {**env, "ORCH_HOME": str(root.parent / "home"), "ORCH_NO_INDEX": "1"})
        project = studio.projects.open(str(root))
        c = studio.container(project.id)
        open_sprint(root)
        c.health().check()  # as the studio does when the project opens: orch doctor first
        session = c.sessions().open("Renomear", "Ana", None, None)
        sid = session["id"] if isinstance(session, dict) else session
        (root / "a.txt").write_text("two\n")
        out = studio.post(f"/api/projects/{project.id}/git/commit", {"message": f"#{sid}: renomeia", "all": True})
        self.assertTrue(out["committed"])
        self.assertEqual(c.sessions().view(sid)["commits"], [out["committed"]])


class CommitMessageTest(unittest.TestCase):
    """The ✨ of the commit box: the flow's prefix plus one line about the change."""

    def test_prefix_follows_the_trace(self):
        from orchstudio.infrastructure.commit_message import clean, prefix_for

        self.assertEqual(prefix_for("SESSION-3", [], "main"), "#SESSION-3: ")
        self.assertEqual(prefix_for(None, ["#600 TASK-1: Validar"], "main"), "#600 TASK-1: ")
        self.assertEqual(prefix_for(None, [], "feature/WALLET-7-saque"), "#WALLET-7: ")
        self.assertEqual(prefix_for(None, ["#1 TASK-1: a", "#2 TASK-1: b"], "main"), "")
        self.assertEqual(clean('"#SESSION-3: renomeia Saldo."\nmais'), "renomeia Saldo")

    def test_the_line_comes_from_the_agent_or_from_the_files(self):
        import subprocess

        from orchstudio.infrastructure.commit_message import suggest

        root = Path(tempfile.mkdtemp())
        git = lambda *a: subprocess.run(["git", *a], cwd=root, capture_output=True, text=True, check=True)
        git("init", "-q")
        git("config", "user.email", "a@x")
        git("config", "user.name", "A")
        (root / "a.txt").write_text("one\n")
        git("add", "-A")
        git("commit", "-qm", "start")
        (root / "a.txt").write_text("two\n")
        fake = [sys.executable, str(Path(__file__).resolve().parent / "fixtures" / "fake_agent.py")]
        out = suggest(root, fake, dict(os.environ), "SESSION-2")
        self.assertEqual(out["message"], "#SESSION-2: ajusta o arquivo de exemplo")
        self.assertTrue(out["generated"])
        out = suggest(root, ["orch-no-such-agent"], dict(os.environ), None)
        self.assertEqual((out["message"], out["generated"]), ("atualiza a.txt", False))


class GitPanelAmendPushTest(unittest.TestCase):
    def test_amend_and_push(self):
        import subprocess

        from orchstudio.infrastructure.git_panel import GitError, GitPanel

        base = Path(tempfile.mkdtemp())
        root, remote = base / "work", base / "remote.git"
        root.mkdir()
        git = lambda *a, cwd=root: (
            subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True, check=True).stdout
        )
        git("init", "-q")
        git("config", "user.email", "a@x")
        git("config", "user.name", "A")
        (root / "a.txt").write_text("1\n")
        git("add", "-A")
        git("commit", "-qm", "start")
        panel = GitPanel(root)
        with self.assertRaises(GitError):
            panel.push()  # no remote yet
        (root / "a.txt").write_text("2\n")
        panel.commit("primeira", everything=True)
        panel.commit("primeira, melhor", amend=True)
        self.assertEqual([c["subject"] for c in panel.log(2)], ["primeira, melhor", "start"])
        git("init", "-q", "--bare", str(remote), cwd=base)
        git("remote", "add", "origin", str(remote))
        branch = panel.push()
        self.assertEqual(panel.status()["upstream"], f"origin/{branch}")
