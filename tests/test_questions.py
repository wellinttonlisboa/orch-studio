"""Commands that ask for what is missing: a developer at a terminal answers questions, everything else (CI, agents,
Claude Code, --no-input) gets a clear error, and "orch ask" hands the same questions to an assistant as JSON."""

import json
import os
import pty
import re
import subprocess
import sys
import unittest

from tests.test_cli import STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.application.use_cases.developers import ManageSprints
from orchstudio.application.use_cases.integrations import DescribeCard
from orchstudio.domain.sprints import Sprint
from orchstudio.infrastructure.project_files import RETIRED_SKILLS
from orchstudio.infrastructure.trackers import RedmineTracker
from orchstudio.interface.questions import FIELDS, Questionnaire, equivalent, interactive_session


class FakeConfig:
    def __init__(self, root, card_pattern=r"(\d{2,})"):
        self.root, self.test_suites, self.tracker = root, {}, {"card_pattern": card_pattern}


class FakeSprints:
    def __init__(self, sprints):
        self._store = type("Store", (), {"load": lambda _self: list(sprints), "save": lambda _self, _: None})()

    def __call__(self):
        return ManageSprints(self._store, FIXED_CLOCK, lambda: "ana@example.com")


FIXED_CLOCK = type("Clock", (), {"now": lambda _self: "2026-12-09T10:00:00-03:00"})()


class FakeContainer:
    """Only what the questions of `orch new` read: the branch, the card in the tracker, the sprints, the root."""

    def __init__(self, branch="feature/4821-agenda-csv", card=None, root=STUDIO_ROOT):
        self.vcs = type("Vcs", (), {"branch": lambda _self: branch})()
        self._card, self.config = card or {}, FakeConfig(root)
        self.clock = FIXED_CLOCK
        self.sprints = FakeSprints(
            [
                Sprint("23", "Sprint 23", "2026-11-17", "2026-11-28"),
                Sprint("24", "Sprint 24", "2026-12-01", "2026-12-12"),
                Sprint("25", "Sprint 25", "2026-12-14", "2026-12-25"),
            ]
        )

    def card_info(self, card):
        return self._card


class Args:
    def __init__(self, **values):
        self.__dict__.update(values)


def scripted(*answers):
    pending, shown = list(answers), []
    return (lambda prompt: shown.append(prompt) or pending.pop(0)), shown


class QuestionnaireTest(unittest.TestCase):
    def test_asks_only_what_is_missing_with_suggestions_from_the_branch_and_the_card(self):
        ask, prompts = scripted("", "", "", "", "")
        args = Args(card=None, type=None, title=None, severity=None, sprint=None)
        c = FakeContainer(card={"type": "bug", "title": "Erro no cálculo do faturamento"})
        answers = Questionnaire(True, ask, lambda _: None).fill(c, "new", args)
        self.assertEqual(
            ("4821", "bug", "Erro no cálculo do faturamento", "S3", "24"),
            (args.card, args.type, args.title, args.severity, args.sprint),
        )
        self.assertEqual(5, len(prompts))
        self.assertEqual(
            "orch new --type feature 4821",
            equivalent(["new", "--type", "feature"], [(f, v) for f, v in answers if f.dest == "card"]),
        )

    def test_severity_is_asked_only_for_bug_and_hotfix(self):
        ask, prompts = scripted("Painel novo", "")
        args = Args(card="10", type="feature", title=None, severity=None, sprint=None)
        Questionnaire(True, ask, lambda _: None).fill(FakeContainer(branch="main"), "new", args)
        self.assertEqual("Title: ", prompts[0])
        self.assertEqual(2, len(prompts))  # title and sprint, no severity
        self.assertIsNone(args.severity)

    def test_the_sprint_offers_the_current_one_and_those_to_come(self):
        ask, prompts = scripted("2")
        args = Args(card="10", type="feature", title="Painel", severity=None, sprint=None)
        Questionnaire(True, ask, lambda _: None).fill(FakeContainer(branch="main"), "new", args)
        self.assertEqual("25", args.sprint)  # 23 ended: the choices are 24 (current, default) and 25
        self.assertIn("24", prompts[0])

    def test_an_invalid_choice_is_asked_again_and_numbers_pick_a_choice(self):
        ask, _ = scripted("story", "3", "Fora do ar", "", "")
        args = Args(card="11", type=None, title=None, severity=None, sprint=None)
        Questionnaire(True, ask, lambda _: None).fill(FakeContainer(branch="main"), "new", args)
        self.assertEqual(("hotfix", "S1"), (args.type, args.severity))

    def test_without_a_terminal_nothing_is_asked_and_the_error_lists_what_is_missing(self):
        args = Args(card="12", type=None, title=None, severity=None, sprint=None)
        with self.assertRaises(Exception) as error:
            Questionnaire(False).fill(FakeContainer(), "new", args)
        self.assertIn("missing --type, --title", str(error.exception))
        self.assertEqual(2, error.exception.exit_code)

    def test_agents_ci_and_claude_code_never_get_questions(self):
        tty = type("Tty", (), {"isatty": lambda _self: True})()
        self.assertTrue(interactive_session({}, False, tty))
        for env in ({"ORCH_AGENT": "1"}, {"CLAUDECODE": "1"}, {"CI": "true"}):
            self.assertFalse(interactive_session(env, False, tty))
        self.assertFalse(interactive_session({}, True, tty))

    def test_every_developer_command_has_questions(self):
        for command in (
            "init",
            "new",
            "approve",
            "reject",
            "run",
            "next",
            "trace",
            "code-scan",
            "verify",
            "test-run",
            "workflow",
            "skills",
            "tracker",
        ):
            self.assertIn(command, FIELDS)


class CardSuggestionTest(unittest.TestCase):
    def test_the_card_in_the_tracker_gives_the_title_and_the_type(self):
        calls = []

        def fetch(url, headers, data, method):
            calls.append(url)
            return {"issue": {"subject": "Exportar a agenda", "tracker": {"name": "Feature"}}}

        tracker = RedmineTracker("https://tracker.example", "key", fetch)
        info = DescribeCard(tracker, {"Feature": "feature", "Bug": "bug"}).execute("4821")
        self.assertEqual({"title": "Exportar a agenda", "type": "feature"}, info)
        self.assertEqual(["https://tracker.example/issues/4821.json"], calls)

    def test_jira_style_card_comes_from_the_branch_with_its_pattern(self):
        from orchstudio.interface.questions import card_from_branch

        c = FakeContainer(branch="feature/APP-12-agenda")
        c.config = FakeConfig(STUDIO_ROOT, r"([A-Z][A-Z0-9]+-\d+)")
        self.assertEqual("APP-12", card_from_branch(c, None))

    def test_offline_or_unknown_tracker_means_no_suggestion(self):
        def offline(*_):
            raise OSError("offline")

        self.assertEqual({}, DescribeCard(RedmineTracker("https://r", "k", offline), {}).execute("1"))
        self.assertEqual({}, DescribeCard(None, {}).execute("1"))


class CommandLineQuestionsTest(CliTestCase):
    def test_a_developer_at_a_terminal_answers_and_sees_the_full_command(self):
        r = self.repo
        r.git("switch", "-q", "-c", "feature/4821-agenda-csv")
        master, slave = pty.openpty()
        os.write(master, "\n2\nErro no cálculo\n\n\n".encode())
        proc = subprocess.run(
            [sys.executable, "scripts/orch.py", "new"],
            cwd=r.path,
            stdin=slave,
            capture_output=True,
            text=True,
            env=r.env,
            timeout=60,
        )
        os.close(slave)
        os.close(master)
        self.assertEqual(0, proc.returncode, proc.stdout + proc.stderr)
        self.assertIn(
            "Same as: orch new 4821 --type bug --title 'Erro no cálculo' --severity S3 --sprint 1", proc.stdout
        )
        self.assertIn("severity: S3", (r.task("4821") / "bug.md").read_text(encoding="utf-8"))

    def test_without_a_terminal_the_command_fails_listing_what_is_missing(self):
        out = self.repo.orch("new", "62", expect=2)
        self.assertIn("missing --type, --title", out)
        self.assertIn("missing <card>", self.repo.orch("approve", expect=2))
        self.assertIn("missing <target>, --reason", self.repo.orch("reject", "62", expect=2))

    def test_ask_prints_the_questions_for_an_assistant(self):
        data = json.loads(self.repo.orch("ask", "new", "63", "--type", "bug"))
        self.assertFalse(data["ready"])
        title, severity, sprint = data["questions"]
        self.assertEqual(("--title", True), (title["argument"], title["required"]))
        self.assertEqual(["S1", "S2", "S3", "S4"], severity["choices"])
        self.assertEqual("S3", severity["default"])
        self.assertEqual((["1"], "1", False), (sprint["choices"], sprint["default"], sprint["required"]))
        self.assertNotIn("confirm", sprint)  # one open sprint: nothing to choose
        ready = json.loads(self.repo.orch("ask", "new", "63", "--type", "feature", "--title", "Painel"))
        self.assertTrue(ready["ready"])
        self.assertEqual("orch new 63 --type feature --title Painel", ready["run"])

    def test_inside_claude_code_approval_needs_the_persons_action_in_the_chat(self):
        r = self.repo
        r.orch("new", "64", "--type", "feature", "--title", "Limite")
        r.fill_all(
            "specs/64/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado limite, quando excede, então bloqueia.",
                "Dúvidas em aberto": "Nenhuma",
            },
        )
        claude = {"CLAUDECODE": "1"}
        self.assertIn("types /orch-approve 64", r.orch("approve", "64", "--yes", env=claude, expect=1))
        preview = r.orch("approve", "64", "--dry-run", env=claude)
        self.assertIn("feature: feature.md", preview)
        self.assertIn("Stage: spec", r.orch("next", "64"))
        self.assertIn("the orchestrator", r.orch("approve", "64", "--yes", env={"ORCH_AGENT": "1"}, expect=1))
        from orchstudio.domain.grants import Grant
        from orchstudio.infrastructure.grants import FileGrantStore

        FileGrantStore(r.path).issue(Grant("64", "approve", 'chose "Aprovar"'))
        self.assertIn("approved: feature", r.orch("approve", "64", env=claude))
        self.assertIn("no decision from the developer", r.orch("approve", "64", "--yes", env=claude, expect=1))
        events = (r.task("64") / ".state" / "events.jsonl").read_text(encoding="utf-8")
        self.assertIn('"via": "chose \\"Aprovar\\""', events)


class ClaudeCodeHarnessTest(CliTestCase):
    """What orch init gives Claude Code: developer skills, flow skills, subagents, hooks and permissions."""

    def skill(self, name):
        return (self.repo.path / ".claude" / "skills" / name / "SKILL.md").read_text(encoding="utf-8")

    @staticmethod
    def frontmatter(text):
        import re

        head = re.match(r"---\n(.*?)\n---\n", text, re.S).group(1)
        return dict(line.split(": ", 1) for line in head.splitlines() if ": " in line and not line.startswith(" "))

    def hook(self, event, payload, *extra, env=None):
        proc = subprocess.run(
            [sys.executable, "scripts/orch.py", "hook", event, *extra],
            cwd=self.repo.path,
            input=json.dumps({"cwd": str(self.repo.path), **payload}),
            capture_output=True,
            text=True,
            env={**self.repo.env, **(env or {})},
            timeout=60,
        )
        self.assertEqual(0, proc.returncode, proc.stderr)
        return json.loads(proc.stdout) if proc.stdout.strip() else None

    def test_init_installs_a_skill_per_developer_command_the_subagents_and_the_settings(self):
        root = self.repo.path / ".claude"
        skills = {p.name for p in (root / "skills").iterdir()}
        # A developer's command is a skill when it needs Claude (a conversation); the others are commands of the mod
        # (register.js), which ask in Claude Code dialogs and run without a turn of Claude.
        mod = (
            STUDIO_ROOT
            / "scripts"
            / "orchstudio"
            / "interface"
            / "claude_mod"
            / "marketplace"
            / "orch-studio"
            / "hooks"
            / "register.js"
        ).read_text(encoding="utf-8")
        commands = set(re.findall(r"^  '([\w-]+)': \{", mod, re.M)) | set(re.findall(r"name: '([\w-]+)'", mod))
        for command in set(FIELDS) - {"questions", "gate", "answer", "init"}:
            name = f"orch-{command}"
            self.assertTrue((name in skills) != (name in commands), name)
        self.assertIn("clarify", commands)
        self.assertTrue({"orch", "orch-approve", "orch-init", "review", "implement", "checklist", "converge"} <= skills)
        self.assertFalse(set(RETIRED_SKILLS) & skills)
        self.assertEqual(
            {"orch-reviewer.md", "orch-auditor.md", "orch-analyst.md"}, {p.name for p in (root / "agents").iterdir()}
        )
        settings = json.loads((root / "settings.json").read_text())
        for event in ("SessionStart", "PreToolUse", "PostToolUse", "Stop"):
            self.assertIn("orch hook", json.dumps(settings["hooks"][event]))
        self.assertIn("Read(./.env)", settings["permissions"]["deny"])
        self.assertFalse((root / "commands").exists())

    def test_developer_skills_are_only_called_by_developers_and_inject_their_questions(self):
        import re

        from orchstudio.interface.cli import build_parser

        real = set(build_parser()._subparsers._group_actions[0].choices)
        for folder in (self.repo.path / ".claude" / "skills").glob("orch*"):
            text = (folder / "SKILL.md").read_text(encoding="utf-8")
            fm = self.frontmatter(text)
            self.assertEqual("true", fm["disable-model-invocation"], folder.name)
            for word in re.findall(r"`orch ([a-z-]+)", text) + re.findall(r"Bash\(orch ([a-z-]+)", text):
                self.assertIn(word, real, f"{folder.name}: orch {word}")
            for asked in re.findall(r"orch ask ([a-z-]+)", text):
                self.assertIn(asked, FIELDS, folder.name)
            for injected in re.findall(r"!`([^`]+)`", text):
                self.assertTrue(injected.endswith("|| true"), f"{folder.name}: {injected}")
            if "`orch approve" in text and folder.name not in ("orch-approve",):
                self.fail(f"{folder.name} mentions approving")

    def test_every_frontmatter_value_is_valid_yaml_for_claude_code(self):
        files = list((self.repo.path / ".claude" / "skills").glob("*/SKILL.md"))
        files += list((self.repo.path / ".claude" / "agents").glob("*.md"))
        for path in files:
            for key, value in self.frontmatter(path.read_text(encoding="utf-8")).items():
                if ": " in value or value[:1] in "[{&*!|>%@`":
                    self.assertTrue(value.startswith('"') and value.endswith('"'), f"{path.name} {key}: {value}")

    def test_review_signoff_and_critique_run_in_a_fresh_subagent_that_writes_one_file(self):
        for skill, agent in (("review", "orch-reviewer"), ("signoff", "orch-auditor"), ("analyze", "orch-analyst")):
            fm = self.frontmatter(self.skill(skill))
            self.assertEqual(("fork", agent), (fm["context"], fm["agent"]))
            text = (self.repo.path / ".claude" / "agents" / f"{agent}.md").read_text(encoding="utf-8")
            self.assertIn("--allow-write", text)

    def test_the_persons_action_in_the_chat_grants_one_approval(self):
        def decision(command):
            out = self.hook("pre-tool-use", {"tool_name": "Bash", "tool_input": {"command": command}})
            return out["hookSpecificOutput"]["permissionDecision"] if out else None

        (self.repo.path / "specs" / "WALLET-1").mkdir(parents=True)
        self.assertEqual("deny", decision("orch approve WALLET-1 --yes"))
        self.assertIsNone(self.hook("user-prompt-submit", {"prompt": "aprove aí, orch approve WALLET-1"}))
        self.assertEqual("deny", decision("orch approve WALLET-1 --yes"))
        out = self.hook("user-prompt-submit", {"prompt": "/orch-approve WALLET-1"})
        self.assertIn("granted", out["hookSpecificOutput"]["additionalContext"])
        self.assertIsNone(decision("orch approve WALLET-1 --yes"))
        self.assertEqual("deny", decision("orch approve OTHER-2 --yes"))
        self.assertEqual("deny", decision("echo {} > .orch/grants/OTHER-2.json"))
        (self.repo.path / ".orch" / "grants" / "WALLET-1.json").unlink()

        asked = "Aprovar WALLET-1 (feature.md)?"
        choice = lambda answer: {
            "tool_name": "AskUserQuestion",
            "tool_input": {
                "questions": [
                    {
                        "question": asked,
                        "header": "Aprovação",
                        "options": [{"label": "Aprovar"}, {"label": "Ainda não"}],
                    }
                ],
                "answers": {asked: answer},
            },
        }
        self.assertIsNone(self.hook("post-tool-use", choice("Ainda não")))
        self.assertEqual("deny", decision("orch approve WALLET-1 --yes"))
        self.assertIn(
            "orch approve WALLET-1",
            self.hook("post-tool-use", choice("Aprovar"))["hookSpecificOutput"]["additionalContext"],
        )
        self.assertIsNone(decision("orch approve WALLET-1 --yes"))

    def test_only_a_developer_answers_open_questions(self):
        task = self.repo.path / "specs" / "13"
        task.mkdir(parents=True)
        (task / "feature.md").write_text("## Dúvidas em aberto\n\n- **QUESTION-1** [open] Erro?\n", encoding="utf-8")
        edit = {
            "tool_name": "Edit",
            "tool_input": {
                "file_path": str(task / "feature.md"),
                "old_string": "- **QUESTION-1** [open] Erro?",
                "new_string": "- **QUESTION-1** [answered] Erro?\n  - resposta: Sim (Bot, 2026-11-30)",
            },
        }
        out = self.hook("pre-tool-use", edit)
        self.assertEqual("deny", out["hookSpecificOutput"]["permissionDecision"])

    def test_pre_tool_use_blocks_approvals_releases_and_engine_files(self):
        def decision(payload, *extra):
            out = self.hook("pre-tool-use", payload, *extra)
            return out["hookSpecificOutput"]["permissionDecision"] if out else None

        bash = lambda c: {"tool_name": "Bash", "tool_input": {"command": c}}
        self.assertEqual("deny", decision(bash("orch approve 12")))
        self.assertEqual("deny", decision(bash("cd x && ORCH_X=1 orch approve 12 --yes")))
        self.assertEqual("deny", decision(bash("python3 scripts/orch.py skills release review --note x")))
        self.assertEqual("deny", decision(bash("python scripts/orch.py approve 12")))
        self.assertEqual("deny", decision(bash("py -3 scripts\\orch.py approve 12".replace("\\", "/"))))
        self.assertIsNone(decision(bash("orch approve 12 --dry-run")))
        self.assertIsNone(decision(bash("echo orch approve 12")))
        task = self.repo.path / "specs" / "12"
        task.mkdir(parents=True)
        (task / "feature.md").write_text("---\nstatus: draft\n---\n", encoding="utf-8")
        write = lambda path, content: {
            "tool_name": "Write",
            "tool_input": {"file_path": str(self.repo.path / path), "content": content},
        }
        self.assertEqual(
            "deny", decision(write("specs/12/feature.md", "---\nstatus: approved\napproved_by: Bot\n---\n"))
        )
        self.assertIsNone(decision(write("specs/12/feature.md", "---\nstatus: draft\n---\nmais texto\n")))
        edit = {
            "tool_name": "Edit",
            "tool_input": {
                "file_path": str(task / "feature.md"),
                "old_string": "status: draft",
                "new_string": "status: approved",
            },
        }
        self.assertEqual("deny", decision(edit))
        self.assertEqual("deny", decision(write(".orch/skills.lock.json", "{}")))
        self.assertEqual("deny", decision(write("specs/12/.state/events.jsonl", "{}")))
        self.assertEqual("deny", decision(write("src/App.java", "class App {}"), "--allow-write", "specs/*/review.md"))
        self.assertIsNone(decision(write("specs/12/review.md", "# review"), "--allow-write", "specs/*/review.md"))

    def test_post_tool_use_hands_lint_errors_back_and_stop_blocks_an_agent_with_errors(self):
        r = self.repo
        r.orch("new", "70", "--type", "feature", "--title", "Painel")
        path = r.task("70") / "feature.md"
        path.write_text(path.read_text(encoding="utf-8").replace("status: draft", "status: approved"), encoding="utf-8")
        lint_failed = r.orch("lint", "70", expect=None)
        self.assertIn("ERROR", lint_failed)
        edited = {"tool_name": "Edit", "tool_input": {"file_path": str(path)}}
        self.assertIn("orch lint 70", self.hook("post-tool-use", edited)["hookSpecificOutput"]["additionalContext"])
        agent = {"ORCH_AGENT": "1", "ORCH_CARD": "70"}
        self.assertEqual("block", self.hook("stop", {}, env=agent)["decision"])
        self.assertIsNone(self.hook("stop", {"stop_hook_active": True}, env=agent))
        self.assertIsNone(self.hook("stop", {}))

    def test_session_start_tells_claude_where_the_task_of_the_branch_stopped(self):
        r = self.repo
        r.git("switch", "-q", "-c", "feature/71-painel")
        self.assertIn(
            "card 71, which has no task yet", self.hook("session-start", {})["hookSpecificOutput"]["additionalContext"]
        )
        r.orch("new", "71", "--type", "feature", "--title", "Painel")
        self.assertIn(
            "Current task 71 (feature), stage specify",
            self.hook("session-start", {})["hookSpecificOutput"]["additionalContext"],
        )

    def test_init_merges_the_kit_settings_into_the_team_settings(self):
        from orchstudio.infrastructure.project_files import merge_settings

        bundled = (STUDIO_ROOT / ".claude" / "settings.json").read_text(encoding="utf-8")
        team = json.dumps(
            {
                "permissions": {"allow": ["Bash(make *)"]},
                "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "make fmt"}]}]},
            }
        )
        merged = json.loads(merge_settings(team, bundled))
        self.assertIn("Bash(make *)", merged["permissions"]["allow"])
        self.assertIn("Bash(orch ask *)", merged["permissions"]["allow"])
        self.assertEqual(["make fmt", "orch hook stop"], [g["hooks"][0]["command"] for g in merged["hooks"]["Stop"]])
        self.assertIsNone(merge_settings(json.dumps(merged), bundled))

    def test_doctor_reports_each_check_with_a_fix(self):
        report = json.loads(self.repo.orch("doctor", "--json", expect=None))
        checks = {c["key"]: c for c in report["checks"]}
        for name in (
            "python",
            "git",
            "git-user",
            "claude",
            "repository",
            "files",
            "hooks",
            "subagents",
            "skills",
            "tracker",
        ):
            self.assertIn(name, checks)
        self.assertEqual({"machine"}, {checks[k]["scope"] for k in ("python", "git", "git-user", "claude")})
        self.assertEqual({"repo"}, {checks[k]["scope"] for k in ("files", "hooks", "skills", "sprint")})
        self.assertTrue(checks["hooks"]["ok"] and checks["subagents"]["ok"] and checks["skills"]["ok"])
        if not checks["claude"]["ok"]:
            self.assertIn("brew install --cask claude-code", checks["claude"]["fix"])

    def test_the_agent_command_gets_the_model_of_the_skill_and_a_turn_limit(self):
        from pathlib import Path

        from orchstudio.application.ports import AgentRequest
        from orchstudio.infrastructure.orchestration import CommandAgentRunner

        request = AgentRequest(card="1", skill="review", prompt="p", cwd=Path("."), model="opus")
        claude = CommandAgentRunner(["claude", "-p", "{prompt}"], 10, max_turns=40)
        self.assertEqual(["claude", "-p", "p", "--model", "opus", "--max-turns", "40"], claude.argv(request))
        tools = CommandAgentRunner(["claude", "-p", "{prompt}"], 10, allowed_tools=["Bash(java *)", "Bash(javac *)"])
        self.assertEqual(
            ["claude", "-p", "p", "--model", "opus", "--allowedTools", "Bash(java *)", "Bash(javac *)"],
            tools.argv(request),
        )
        other = CommandAgentRunner(["python3", "agent.py", "{skill}", "--llm", "{model}"], 10, max_turns=40)
        self.assertEqual(["python3", "agent.py", "review", "--llm", "opus"], other.argv(request))

    def test_the_agent_talks_in_the_language_of_the_studio_and_keeps_documents_in_the_project_language(self):
        from pathlib import Path

        from orchstudio.application.ports import AgentRequest
        from orchstudio.infrastructure.orchestration import CommandAgentRunner

        request = AgentRequest(card="1", skill="specify", prompt="p", cwd=Path("."))
        english = CommandAgentRunner(["claude", "-p", "{prompt}"], 10, env={"ORCH_NARRATION_LANG": "en"}).argv(request)
        self.assertEqual(english[:3], ["claude", "-p", "p"])
        self.assertIn("--append-system-prompt", english)
        self.assertIn("in English", english[-1])
        self.assertNotIn(
            "--append-system-prompt",
            CommandAgentRunner(["claude", "-p", "{prompt}"], 10, env={"ORCH_NARRATION_LANG": "pt"}).argv(request),
        )
        other = CommandAgentRunner(["python3", "agent.py", "{prompt}"], 10, env={"ORCH_NARRATION_LANG": "es"}).argv(
            request
        )
        self.assertIn("in Spanish", other[2])


if __name__ == "__main__":
    unittest.main()


class FilesUpdateTest(CliTestCase):
    """A repository prepared with an older Orch Studio files get the new skills, hooks and releases with orch init --update-files."""

    def test_update_files_brings_new_skills_settings_and_their_releases(self):
        import shutil

        r = self.repo
        lock_path = r.path / ".orch" / "skills.lock.json"
        lock = json.loads(lock_path.read_text(encoding="utf-8"))
        old = dict(lock["skills"]["orch-approve"])
        old.update(
            version="1.0.0",
            sha256="0" * 64,
            history=[{"version": "1.0.0", "sha256": "0" * 64, "released_by": "orch-studio", "bump": "initial"}],
        )
        lock["skills"]["orch-approve"] = old
        del lock["skills"]["converge"]
        lock_path.write_text(json.dumps(lock), encoding="utf-8")
        run_skill = r.path / ".claude" / "skills" / "orch-approve" / "SKILL.md"
        run_skill.write_text("---\nname: orch-approve\nversion: 1.0.0\n---\naprove no terminal\n", encoding="utf-8")
        shutil.rmtree(r.path / ".claude" / "skills" / "converge")
        settings = r.path / ".claude" / "settings.json"
        data = json.loads(settings.read_text(encoding="utf-8"))
        del data["hooks"]["UserPromptSubmit"]
        settings.write_text(json.dumps(data), encoding="utf-8")

        proc = subprocess.run(
            [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), "init", "--update-files", "--no-input"],
            cwd=r.path,
            capture_output=True,
            text=True,
            env=r.env,
            timeout=120,
        )
        self.assertEqual(0, proc.returncode, proc.stdout + proc.stderr)

        self.assertIn("Dúvidas em aberto, uma a uma", run_skill.read_text(encoding="utf-8"))
        self.assertTrue((r.path / ".claude" / "skills" / "converge" / "SKILL.md").is_file())
        self.assertIn("UserPromptSubmit", json.loads(settings.read_text(encoding="utf-8"))["hooks"])
        lock = json.loads(lock_path.read_text(encoding="utf-8"))["skills"]
        entry = json.loads((STUDIO_ROOT / ".orch" / "skills.lock.json").read_text(encoding="utf-8"))["skills"][
            "orch-approve"
        ]
        self.assertEqual(entry["version"], lock["orch-approve"]["version"])
        self.assertEqual(
            ["1.0.0"] + [h["version"] for h in entry["history"][1:]],
            [h["version"] for h in lock["orch-approve"]["history"]],
        )
        self.assertIn("converge", lock)
        self.assertNotIn("skills/", r.orch("lint", expect=None))


class ChatDecisionTest(unittest.TestCase):
    """Which questions and answers turn into a developer's decision (domain/grants.py)."""

    @staticmethod
    def choice(question, answer):
        return {"questions": [{"question": question}], "answers": {question: answer}}

    def test_each_gate_question_grants_only_its_own_decision(self):
        from orchstudio.domain import grants as g

        self.assertEqual(g.from_prompt("/orch-approve 4821")[0].card, "4821")
        self.assertEqual(g.from_prompt("/orch-approve 4821 PROMPT-2")[0].targets, ("PROMPT-2",))
        self.assertEqual(g.from_prompt("pode aprovar o 4821"), [])
        approve = g.from_choice(self.choice("Aprovar 4821 (feature.md)?", "Aprovar"))
        self.assertEqual([(x.card, x.action) for x in approve], [("4821", "approve")])
        self.assertEqual(g.from_choice(self.choice("Aprovar 4821 (feature.md)?", "Ainda não")), [])
        some = g.from_choice(self.choice("Quais aprovar em 4821?", "PROMPT-1, PROMPT-3"))
        self.assertEqual(some[0].targets, ("PROMPT-1", "PROMPT-3"))
        deploy = g.from_choice(self.choice("Deploy de 4821?", "Publicado em homologação"))[0]
        self.assertEqual((deploy.action, deploy.value), ("deploy", "homolog"))
        self.assertEqual(g.from_choice(self.choice("Deploy de 4821?", "Ainda não")), [])
        validate = g.from_choice(self.choice("Validação de 4821?", ["CRITERION-1 extrato", "Regressão"]))[0]
        self.assertEqual((validate.action, validate.targets), ("validate", ("CRITERION-1", "REGRESSION")))
        verdict = g.from_choice(self.choice("Veredito de 4821?", "Aprovado com ressalva (sugerido)"))
        self.assertEqual(
            [(x.action, x.value, x.targets) for x in verdict],
            [("verdict", "approved_with_reservations", None), ("approve", None, ("signoff",))],
        )
        failing = g.from_choice(self.choice("Casos falhando em 4821?", "Seguir para o parecer com ressalva"))
        self.assertEqual(failing[0].targets, ("test-report",))
        self.assertEqual(g.from_choice(self.choice("Casos falhando em 4821?", "Mais uma rodada de correção")), [])
        accept = g.from_choice(self.choice("Aceitar quais achados de 4821?", "FINDING-2, FINDING-5"))
        self.assertEqual(accept[0].targets, ("FINDING-2", "FINDING-5"))
        one = g.from_choice(self.choice("Achado FINDING-3 de 4821?", "Aceitar"))
        self.assertEqual([(x.action, x.targets) for x in one], [("accept", ("FINDING-3",))])
        self.assertEqual(g.from_choice(self.choice("Achado FINDING-3 de 4821?", "Corrigir no build")), [])

    def test_a_grant_allows_only_what_was_chosen(self):
        from orchstudio.domain.grants import matches

        some = {"action": "approve", "targets": ["PROMPT-1"]}
        self.assertTrue(matches(some, "approve", ["prompt-1"]))
        self.assertFalse(matches(some, "approve", ["PROMPT-2"]))
        self.assertFalse(matches({"action": "verdict", "value": "rejected"}, "verdict", value="approved"))
        self.assertFalse(matches({"action": "accept", "targets": ["FINDING-1"]}, "accept", ["FINDING-1", "FINDING-2"]))
        self.assertFalse(matches({"action": "approve", "targets": None}, "deploy", value="homolog"))
        self.assertFalse(matches({"action": "deploy", "value": "homolog"}, "deploy", value="production"))


class ChatDecisionCommandTest(CliTestCase):
    """The engine and the hooks in a Claude Code session: each decision only after the developer's choice."""

    def hook(self, event, payload, env=None):
        proc = subprocess.run(
            [sys.executable, "scripts/orch.py", "hook", event],
            cwd=self.repo.path,
            input=json.dumps({"cwd": str(self.repo.path), **payload}),
            capture_output=True,
            text=True,
            env={**self.repo.env, **(env or {})},
            timeout=60,
        )
        self.assertEqual(0, proc.returncode, proc.stderr)
        return json.loads(proc.stdout) if proc.stdout.strip() else None

    def decide(self, question, answer):
        return self.hook(
            "post-tool-use",
            {
                "tool_name": "AskUserQuestion",
                "tool_input": {"questions": [{"question": question}], "answers": {question: answer}},
            },
        )

    def denied(self, command):
        out = self.hook("pre-tool-use", {"tool_name": "Bash", "tool_input": {"command": command}})
        return bool(out) and out["hookSpecificOutput"]["permissionDecision"] == "deny"

    def test_verdict_accept_release_and_answers_need_the_persons_choice(self):
        r, claude = self.repo, {"CLAUDECODE": "1"}
        task = r.task("4821")
        task.mkdir(parents=True)
        r.orch("new", "77", "--type", "feature", "--title", "Extrato")
        (task / "review.md").write_text(
            "---\nartifact: review\nstatus: draft\n---\n## Achados\n"
            "- **FINDING-1** [major] [open] Falta paginação.\n- **FINDING-2** [minor] [open] Nome confuso.\n",
            encoding="utf-8",
        )

        self.assertTrue(self.denied("orch deploy 4821 --env homolog --version v1"))
        self.assertTrue(self.denied("orch validate 4821 CRITERION-1"))
        self.assertTrue(self.denied("orch verdict 4821 approved --reason ok"))
        self.assertTrue(self.denied("orch accept 4821 FINDING-1 --reason aceito"))
        self.decide("Deploy de 4821?", "Publicado em homologação")
        self.assertTrue(self.denied("orch deploy 4821 --env production --version v1"))
        self.assertFalse(self.denied("orch deploy 4821 --env homolog --version v1"))
        self.decide("Validação de 4821?", "CRITERION-1 extrato")
        self.assertTrue(self.denied("orch validate 4821 CRITERION-2"))
        self.assertFalse(self.denied("orch validate 4821 CRITERION-1 --evidence x.png"))
        self.decide("Veredito de 4821?", "Reprovado")
        self.assertFalse(self.denied("orch verdict 4821 rejected --reason x"))
        self.assertTrue(self.denied("orch verdict 4821 approved --reason x"))
        self.assertFalse(self.denied("orch approve 4821 signoff --yes"))
        self.decide("Aceitar quais achados de 4821?", "FINDING-2")
        self.assertFalse(self.denied("orch accept 4821 FINDING-2 --reason 'nome fica'"))
        self.assertTrue(self.denied("orch accept 4821 FINDING-1 FINDING-2 --reason x"))

        # Accepting through the engine: signed with the developer's reason, refused for what was not chosen.
        self.assertIn(
            "no decision from the developer",
            r.orch("accept", "4821", "FINDING-1", "--reason", "x", env=claude, expect=1),
        )
        r.orch("accept", "4821", "FINDING-2", env=claude)  # the finding already explains itself: no reason needed
        review = (task / "review.md").read_text(encoding="utf-8")
        self.assertIn("**FINDING-2** [minor] [accepted] Nome confuso. — aceito por Ana Dev em", review)
        self.assertIn("risco aceito como descrito no achado", review)
        self.assertIn("[open] Falta paginação", review)

        # Editing the review or the verdict by hand is denied.
        edit = lambda path, old, new: {
            "tool_name": "Edit",
            "tool_input": {"file_path": str(path), "old_string": old, "new_string": new},
        }
        out = self.hook("pre-tool-use", edit(task / "review.md", "[major] [open]", "[major] [accepted]"))
        self.assertEqual("deny", out["hookSpecificOutput"]["permissionDecision"])
        out = self.hook("pre-tool-use", edit(task / "signoff.md", "verdict: rejected", "verdict: approved"))
        self.assertEqual("deny", out["hookSpecificOutput"]["permissionDecision"])
        self.assertIsNone(self.hook("pre-tool-use", edit(task / "signoff.md", "verdict:", "verdict: approved")))

        # Answers: only what the developer chose or typed.
        r.fill_all(
            "specs/77/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado a, quando b, então c.",
                "Dúvidas em aberto": "- **QUESTION-1** [open] Por mês?\n  - opção: Sim",
            },
        )
        self.assertTrue(self.denied('orch answer 77 QUESTION-1 --text "Sim"'))
        self.assertIn(
            "exactly what the developer chose or typed",
            r.orch("answer", "77", "QUESTION-1", "--text", "Sim", env=claude, expect=1),
        )
        self.decide("QUESTION-1: Por mês?", "Sim")
        self.assertFalse(self.denied('orch answer 77 QUESTION-1 --text "Sim"'))
        r.orch("answer", "77", "QUESTION-1", "--text", "Sim", env=claude)
        self.hook("user-prompt-submit", {"prompt": "somente dias úteis"})
        self.assertFalse(self.denied('orch answer 77 QUESTION-2 --text "somente dias úteis"'))

        # The subagents and the orchestrator never get the developer's grants.
        self.decide("Aprovar 77 (feature.md)?", "Aprovar")
        self.assertFalse(self.denied("orch approve 77 --yes"))
        out = self.hook(
            "pre-tool-use",
            {"tool_name": "Bash", "tool_input": {"command": "orch approve 77 --yes"}},
            env={"ORCH_AGENT": "1"},
        )
        self.assertEqual("deny", out["hookSpecificOutput"]["permissionDecision"])
        self.assertEqual(json.loads(r.orch("gate", "77", "--json"))["open_questions"], [])
        self.assertIn("approved: feature", r.orch("approve", "77", "--yes", env=claude))

    def test_prompt_questions_block_its_approval_and_are_listed(self):
        r = self.repo
        r.orch("new", "78", "--type", "feature", "--title", "Extrato")
        prompts = r.task("78") / "prompts"
        prompts.mkdir(exist_ok=True)
        (prompts / "PROMPT-1-api.md").write_text(
            "---\nid: PROMPT-1\nartifact: prompt\nstep: TASK-1\nstatus: draft\n---\n# PROMPT-1\n\n"
            "## Dúvidas em aberto\n- **QUESTION-1** [open] Qual tabela?\n  - opção: wallet\n",
            encoding="utf-8",
        )
        listed = json.loads(r.orch("questions", "78", "--json"))["questions"]
        self.assertEqual([(q["id"], q["target"]) for q in listed], [("QUESTION-1", "PROMPT-1")])
        self.assertIn("open question", r.orch("lint", "78", expect=None))


class QuestionsPerArtifactTest(CliTestCase):
    def test_ids_repeat_across_artifacts_and_questions_outside_the_section_are_flagged(self):
        r = self.repo
        r.orch("new", "91", "--type", "bug", "--severity", "S3", "--title", "Reabertura")
        r.fill_all(
            "specs/91/bug.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado a, quando b, então c.",
                "Dúvidas em aberto": "- **QUESTION-1** [answered] Escopo?\n"
                "  - resposta: só o atual (Ana Dev, 2026-12-01)",
            },
        )
        release = r.task("91") / "release.md"
        release.write_text(
            "---\nartifact: release\nstatus: draft\n---\n## Deploy\n"
            "- **QUESTION-1** [open] Qual ambiente?\n  - opção: local\n",
            encoding="utf-8",
        )
        self.assertIn("questions go in '## Dúvidas em aberto'", r.orch("lint", "91", expect=None))
        release.write_text(
            "---\nartifact: release\nstatus: draft\n---\n## Deploy\nver dúvidas\n\n"
            "## Dúvidas em aberto\n- **QUESTION-1** [open] Qual ambiente?\n  - opção: local\n",
            encoding="utf-8",
        )
        listed = json.loads(r.orch("questions", "91", "--json"))["questions"]
        self.assertEqual([(q["id"], q["target"]) for q in listed], [("QUESTION-1", "release")])
        r.orch("answer", "91", "QUESTION-1", "--text", "local")  # the open one: release, not the answered bug one
        self.assertIn("- resposta: local (", release.read_text(encoding="utf-8"))
