"""2.0.0: sdd-kit became Orch Studio. What the old names left on disk moves the first time orch runs."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.infrastructure import renames
from orchstudio.infrastructure.config import find_root
from orchstudio.infrastructure.workspace import config_home


class RepositoryTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)
        old = self.root / ".sdd"
        (old / "context").mkdir(parents=True)
        (old / "context" / "stack.md").write_text("# Stack\n")
        (old / "sdd.db").write_text("index")
        (old / "config.json").write_text(json.dumps({"cards_dir": "specs", "cache": ".sdd/cache/x"}))
        (self.root / ".gitignore").write_text("node_modules/\n.sdd/sdd.db\n.sdd/cache/\n.orch/cache/\n")

    def test_any_orch_command_finds_the_repository_and_moves_sdd_to_orch(self):
        self.assertEqual(find_root(self.root), self.root)
        self.assertFalse((self.root / ".sdd").exists())
        self.assertEqual((self.root / ".orch" / "context" / "stack.md").read_text(), "# Stack\n")
        self.assertTrue((self.root / ".orch" / "orch.db").exists())
        self.assertIn('".orch/cache/x"', (self.root / ".orch" / "config.json").read_text())
        self.assertEqual(
            (self.root / ".gitignore").read_text().splitlines(), ["node_modules/", ".orch/orch.db", ".orch/cache/"]
        )
        self.assertEqual(renames.move_repository(self.root), [])  # once

    def test_the_old_skills_subagents_permissions_and_hooks_go_with_the_kit_update(self):
        renames.move_repository(self.root)
        skills = self.root / ".claude" / "skills"
        for name in ("sdd", "sdd-approve", "sdd-init"):
            (skills / name).mkdir(parents=True)
            (skills / name / "SKILL.md").write_text(f"---\nname: {name}\n---\n")
        agents = self.root / ".claude" / "agents"
        agents.mkdir(parents=True)
        (agents / "sdd-reviewer.md").write_text("x")
        (self.root / ".orch" / "skills.lock.json").write_text(
            json.dumps({"skills": {"sdd-approve": {"version": "1.10.0"}}})
        )
        (self.root / ".claude" / "settings.json").write_text(
            json.dumps(
                {
                    "permissions": {"allow": ["Bash(sdd next *)", "Bash(git log *)", "Skill(sdd-approve)"]},
                    "hooks": {"SessionStart": [{"hooks": [{"type": "command", "command": "sdd hook session-start"}]}]},
                }
            )
        )
        renames.migrate(self.root)
        self.assertEqual(sorted(p.name for p in skills.iterdir()), ["orch", "orch-approve", "orch-init"])
        self.assertFalse((agents / "sdd-reviewer.md").exists())
        self.assertIn("orch-approve", json.loads((self.root / ".orch" / "skills.lock.json").read_text())["skills"])
        settings = json.loads((self.root / ".claude" / "settings.json").read_text())
        self.assertEqual(settings["permissions"]["allow"], ["Bash(git log *)", "Skill(orch-approve)"])
        self.assertEqual(settings["hooks"]["SessionStart"], [])


class HomeTest(unittest.TestCase):
    def test_the_config_of_this_machine_moves_once(self):
        base = Path(tempfile.mkdtemp())
        (base / "sdd").mkdir()
        (base / "sdd" / "projects.json").write_text("[]")
        (base / "sdd" / "sdd.db").write_text("db")
        home = config_home({"XDG_CONFIG_HOME": str(base)})
        self.assertEqual(home, base / "orch")
        self.assertFalse((base / "sdd").exists())
        self.assertEqual((home / "projects.json").read_text(), "[]")
        self.assertTrue((home / "orch.db").exists())


if __name__ == "__main__":
    unittest.main()
