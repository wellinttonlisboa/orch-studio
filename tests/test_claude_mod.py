"""The orch-studio mod of Claude Code: what `orch mod` gives it, who may approve through it, and its packaging."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio import VERSION
from orchstudio.domain.guardrails import forbidden_command
from orchstudio.infrastructure.project_files import RETIRED_SKILLS, PackagedProjectFiles, iter_assets
from orchstudio.interface import claude_mod
from tests.sprint_fixture import open_sprint, pass_doctor

ORCH = [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py")]
PLUGIN = claude_mod.MARKETPLACE_DIR / "orch-studio"


HOME = tempfile.mkdtemp()  # this terminal's developer, apart from the real one


def _env(**extra):
    env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT", "ORCH_CARD")}
    return {**env, "ORCH_NO_INDEX": "1", "ORCH_HOME": HOME, **extra}


class ModCommandTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.run_orch("init", "--no-input", "--no-analysis", git=True)
        open_sprint(self.root)
        pass_doctor(self.root, _env())
        subprocess.run(["git", "checkout", "-q", "-b", "feature/600-saque"], cwd=self.root, check=True)
        self.run_orch("new", "600", "--title", "Saque", "--type", "feature", "--no-input")

    def run_orch(self, *args, git=False, check=True, **env):
        if git:
            subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        proc = subprocess.run([*ORCH, *args], cwd=self.root, capture_output=True, text=True, env=_env(**env))
        if check:
            self.assertEqual(0, proc.returncode, proc.stderr)
        return proc

    def test_state_names_the_card_of_the_branch_and_what_waits(self):
        state = json.loads(self.run_orch("mod", "state").stdout)
        self.assertEqual((state["card"], state["type"], state["stage"]), ("600", "feature", "specify"))
        self.assertEqual(state["version"], VERSION)
        self.assertIn("waiting", state)

    def test_state_outside_a_repository_says_so(self):
        outside = Path(tempfile.mkdtemp())
        proc = subprocess.run([*ORCH, "mod", "state"], cwd=outside, capture_output=True, text=True, env=_env())
        self.assertEqual(json.loads(proc.stdout), {"orch": False, "version": VERSION})

    def test_usage_adds_up_per_card_in_the_persons_cache(self):
        self.run_orch("mod", "usage", "600", "--tokens-in", "100", "--tokens-out", "20", "--model", "opus")
        total = json.loads(self.run_orch("mod", "usage", "600", "--tokens-in", "5", "--cache-read", "50").stdout)
        self.assertEqual((total["turns"], total["tokens_in"], total["cache_read"]), (2, 105, 50))
        self.assertTrue((self.root / ".orch" / "cache" / claude_mod.USAGE_FILE).is_file())
        self.assertEqual(json.loads(self.run_orch("mod", "state").stdout)["usage"]["turns"], 2)

    def test_the_report_shows_the_tokens_of_the_terminal_per_card(self):
        self.run_orch("mod", "usage", "600", "--tokens-in", "100", "--tokens-out", "20", "--cache-read", "30")
        env = {k: v for k, v in _env().items() if k != "ORCH_NO_INDEX"}
        out = subprocess.run([*ORCH, "report"], cwd=self.root, capture_output=True, text=True, env=env).stdout
        self.assertIn("## Claude Code in the terminal", out)
        self.assertIn("- 600: 1 turn(s), 150 tokens (100 in, 20 out, 30 cache read)", out)

    def test_an_agent_never_approves_through_the_mod(self):
        proc = self.run_orch("mod", "approve", "600", check=False, ORCH_AGENT="1")
        self.assertNotEqual(0, proc.returncode)
        self.assertIn("agents do not approve", proc.stderr)

    def test_agents_cannot_call_the_mod_door_from_a_shell(self):
        for command in ("orch mod approve 600", "ORCH_X=1 orch mod state", "python3 scripts/orch.py mod usage 600"):
            self.assertIn("orch mod", forbidden_command(command) or "", command)
        self.assertIsNone(forbidden_command("orch next 600"))

    def test_a_choice_in_a_mod_dialog_lets_the_regular_command_run_inside_claude_code(self):
        subprocess.run(["git", "config", "user.name", "Ana Dev"], cwd=self.root, check=True)
        subprocess.run(["git", "config", "user.email", "ana@x.dev"], cwd=self.root, check=True)
        refused = self.run_orch("verdict", "600", "approved", check=False, CLAUDECODE="1")
        self.assertIn("no decision from the developer", refused.stderr)
        self.run_orch("mod", "grant", "600", "verdict", "--value", "approved", CLAUDECODE="1")
        grants = json.loads((self.root / ".orch" / "grants" / "600.json").read_text())["grants"]
        self.assertEqual(
            (grants[0]["action"], grants[0]["value"], grants[0]["by"]), ("verdict", "approved", "claude-code mod")
        )
        self.assertIn(
            "agents do not decide", self.run_orch("mod", "grant", "600", "approve", check=False, ORCH_AGENT="1").stderr
        )

    def test_the_brief_has_what_the_dialogs_show(self):
        brief = json.loads(self.run_orch("mod", "brief", "600").stdout)
        self.assertEqual(brief["run"], {"running": False, "activity": None})
        self.assertIn(brief["gate"]["status"], ("ready", "gate"))
        self.assertEqual(brief["size"], "medium")

    def test_a_detached_run_says_so_when_the_card_is_already_running(self):
        lock = self.root / "specs" / "600" / ".state" / "workflow.lock"
        lock.parent.mkdir(parents=True, exist_ok=True)
        lock.write_text(json.dumps({"owner": "host:1:abc", "expires": 9e12}))
        out = self.run_orch("run", "600", "--detach").stdout
        self.assertIn("already running", out)
        self.assertEqual(json.loads(self.run_orch("mod", "state").stdout)["run"]["running"], True)


class ModPackageTest(unittest.TestCase):
    def test_the_plugin_and_its_marketplace_carry_the_version_of_orch(self):
        plugin = json.loads((PLUGIN / ".claude-plugin" / "plugin.json").read_text())
        market = json.loads((claude_mod.MARKETPLACE_DIR / ".claude-plugin" / "marketplace.json").read_text())
        self.assertEqual(plugin["version"], VERSION)
        self.assertEqual([(p["name"], p["version"]) for p in market["plugins"]], [("orch-studio", VERSION)])
        self.assertEqual(json.loads((PLUGIN / "hooks" / "hooks.json").read_text())["modules"], ["./register.js"])

    def test_retired_skills_are_gone_from_the_kit_and_from_its_registry(self):
        lock = json.loads((STUDIO_ROOT / ".orch" / "skills.lock.json").read_text())["skills"]
        for name in RETIRED_SKILLS:
            self.assertFalse((STUDIO_ROOT / ".claude" / "skills" / name).exists(), name)
            self.assertNotIn(name, lock)

    def test_update_files_removes_retired_skills_from_a_repository(self):
        repo = Path(tempfile.mkdtemp())
        old = repo / ".claude" / "skills" / "sdd-next"
        old.mkdir(parents=True)
        (old / "SKILL.md").write_text("---\nname: sdd-next\n---\n")
        (repo / ".orch").mkdir()
        (repo / ".orch" / "skills.lock.json").write_text(json.dumps({"skills": {"sdd-next": {"version": "1.0.0"}}}))
        PackagedProjectFiles(STUDIO_ROOT).install(repo, update=True)
        self.assertFalse(old.exists())
        self.assertNotIn("sdd-next", json.loads((repo / ".orch" / "skills.lock.json").read_text())["skills"])

    def test_a_kit_copied_over_an_older_one_ships_none_of_the_files_that_left(self):
        import shutil

        studio_copy = Path(tempfile.mkdtemp()) / "studio-copy"
        shutil.copytree(STUDIO_ROOT / ".orch", studio_copy / ".orch")
        shutil.copytree(STUDIO_ROOT / ".claude", studio_copy / ".claude")
        for name in ("sdd-run", "build", "brief"):  # retired, renamed, and one the registry does not know
            (studio_copy / ".claude" / "skills" / name).mkdir()
            (studio_copy / ".claude" / "skills" / name / "SKILL.md").write_text(f"---\nname: {name}\n---\n")
        (studio_copy / ".orch" / "templates" / "design.md").write_text("# velho\n")
        targets = {target for _, target in iter_assets(studio_copy)}
        self.assertIn(".claude/skills/review/SKILL.md", targets)
        self.assertFalse({t for t in targets if t.split("/")[2:3] in (["sdd-run"], ["build"], ["brief"])})
        self.assertNotIn(".orch/templates/design.md", targets)

        repo = Path(tempfile.mkdtemp())
        for name in ("sdd-run", "build", "implement"):
            (repo / ".claude" / "skills" / name).mkdir(parents=True)
            (repo / ".claude" / "skills" / name / "SKILL.md").write_text("x")
        (repo / ".claude" / "settings.json").write_text(
            json.dumps(
                {
                    "permissions": {
                        "allow": [
                            "Skill(build)",
                            "Skill(sdd-run)",
                            "Skill(review)",
                            "Skill(review)",
                            "Skill(team:own)",
                            "Bash(git status *)",
                        ]
                    }
                }
            )
        )
        PackagedProjectFiles(studio_copy).install(repo, update=True)
        skills = {p.name for p in (repo / ".claude" / "skills").iterdir()}
        self.assertFalse({"sdd-run", "build", "brief"} & skills)
        self.assertIn("implement", skills)
        allow = json.loads((repo / ".claude" / "settings.json").read_text())["permissions"]["allow"]
        self.assertNotIn("Skill(build)", allow)
        self.assertNotIn("Skill(sdd-run)", allow)
        self.assertEqual(allow.count("Skill(review)"), 1)
        self.assertIn("Skill(team:own)", allow)

    @unittest.skipUnless(
        subprocess.run(["sh", "-c", "command -v claude"], capture_output=True).returncode == 0,
        "Claude Code is not installed here",
    )
    def test_claude_code_validates_and_tests_the_mod(self):
        home = tempfile.mkdtemp()
        env = {"HOME": home, "PATH": os.environ["PATH"]}
        valid = subprocess.run(["claude", "plugin", "validate", str(PLUGIN)], capture_output=True, text=True, env=env)
        self.assertEqual(0, valid.returncode, valid.stdout + valid.stderr)
        tests = subprocess.run(["claude", "plugin", "test"], cwd=PLUGIN, capture_output=True, text=True, env=env)
        self.assertEqual(0, tests.returncode, tests.stdout + tests.stderr)
        self.assertIn(" 0 fail", tests.stdout)


if __name__ == "__main__":
    unittest.main()
