"""How Orch Studio files fit Claude Code's .claude directory: skills, CLAUDE.md, rules, ignores and plugins."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.application.use_cases.repository_setup import plugins_for
from orchstudio.infrastructure import markdown
from orchstudio.infrastructure.skills import FileSkillCatalog, with_version


class SkillFrontmatterTest(unittest.TestCase):
    def test_no_skill_loads_by_itself_and_versions_live_in_metadata(self):
        for skill in sorted((STUDIO_ROOT / ".claude" / "skills").glob("*/SKILL.md")):
            fm, _ = markdown.split(skill.read_text(encoding="utf-8"))
            self.assertIn("disable-model-invocation: true", fm, skill.parent.name)  # the engine reads SKILL.md itself
            self.assertNotRegex(fm, r"(?m)^version:", skill.parent.name)  # Claude Code ignores it, claude.ai refuses it
            self.assertRegex(fm, r"(?m)^metadata:\n  version: \d+\.\d+\.\d+$", skill.parent.name)

    def test_with_version_moves_an_old_top_level_line(self):
        old = "---\nname: x\nversion: 1.0.0\ndescription: d\n---\nbody\n"
        new = with_version(old, "1.1.0")
        self.assertEqual(new, "---\nname: x\ndescription: d\nmetadata:\n  version: 1.1.0\n---\nbody\n")
        self.assertEqual(with_version(new, "1.2.0"), new.replace("1.1.0", "1.2.0"))

    def test_the_version_does_not_change_the_content_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "x"
            folder.mkdir()
            (folder / "SKILL.md").write_text(with_version("---\nname: x\n---\nbody\n", "1.0.0"))
            before = FileSkillCatalog._hash(folder)
            FileSkillCatalog(Path(tmp)).set_version("x", "2.0.0")
            self.assertEqual(FileSkillCatalog._hash(folder), before)
            self.assertEqual(FileSkillCatalog(Path(tmp)).files("x").version, "2.0.0")


class ProjectSetupTest(unittest.TestCase):
    def test_init_writes_claude_md_imports_the_testing_rule_ignores_and_plugins(self):
        root = Path(tempfile.mkdtemp())
        (root / "src").mkdir()
        (root / "src" / "A.java").write_text("class A {}\n")
        (root / "CLAUDE.md").write_text("Notas do time\n")
        subprocess.run(["git", "init", "-q"], cwd=root, check=True)
        env = {k: v for k, v in os.environ.items() if k not in ("CLAUDECODE", "ORCH_AGENT")}
        subprocess.run(
            [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), "init", "--no-input", "--no-analysis"],
            cwd=root,
            env={**env, "ORCH_NO_INDEX": "1"},
            capture_output=True,
            check=True,
        )
        claude = (root / "CLAUDE.md").read_text()
        self.assertTrue(
            claude.startswith(
                "@AGENTS.md\n@.orch/context/principles.md\n@.orch/context/architecture.md\n"
                "@.orch/context/conventions.md\n"
            )
        )
        self.assertIn("Notas do time", claude)
        rule = (root / ".claude" / "rules" / "orch-testing.md").read_text()
        self.assertIn("**/*Test.java", rule)
        ignored = (root / ".gitignore").read_text().splitlines()
        self.assertIn("CLAUDE.local.md", ignored)
        self.assertIn(".claude/settings.local.json", ignored)
        plugins = json.loads((root / ".claude" / "settings.json").read_text())["enabledPlugins"]
        self.assertTrue(plugins["jdtls-lsp@claude-plugins-official"])

    def test_plugins_follow_the_stack_and_keep_the_teams_choice(self):
        self.assertEqual(
            plugins_for(["TypeScript", "JavaScript", "Python"]),
            [
                "typescript-lsp@claude-plugins-official",
                "pyright-lsp@claude-plugins-official",
                "security-guidance@claude-plugins-official",
            ],
        )
        self.assertEqual(plugins_for([]), [])


if __name__ == "__main__":
    unittest.main()
