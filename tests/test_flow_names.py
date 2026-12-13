"""The flow after spec-kit: verbs for skills (renames, migration), checklist and converge, principles, overrides."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain import renames
from orchstudio.domain.guardrails import engine_file
from orchstudio.domain.orchestration import history_from
from orchstudio.infrastructure import renames as migration
from orchstudio.infrastructure.project_files import PackagedProjectFiles, outdated


class NamesTest(unittest.TestCase):
    def test_the_kit_ships_the_verbs_and_none_of_the_old_names(self):
        skills = {p.name for p in (STUDIO_ROOT / ".claude" / "skills").iterdir()}
        self.assertTrue({"specify", "checklist", "plan", "analyze", "implement", "converge"} <= skills)
        self.assertFalse(set(renames.SKILLS) & skills)
        lock = json.loads((STUDIO_ROOT / ".orch" / "skills.lock.json").read_text())["skills"]
        self.assertFalse(set(renames.SKILLS) & set(lock))
        for name in ("checklist", "converge"):
            self.assertEqual(lock[name]["history"][0]["bump"], "initial")

    def test_activity_keys_follow_their_skill(self):
        self.assertEqual(renames.activity_key("build:TASK-1"), "implement:TASK-1")
        self.assertEqual(renames.activity_key("critique:prompts"), "analyze:prompts")
        self.assertEqual(renames.activity_key("design:design.md"), "plan:plan.md")
        self.assertEqual(renames.activity_key("test-design:design.md"), "test-design:plan.md")
        self.assertEqual(renames.activity_key("scaffold:design"), "scaffold:analysis")
        self.assertEqual(renames.activity_key("code-scan"), "code-scan")


class MigrationTest(unittest.TestCase):
    def repo(self) -> Path:
        root = Path(tempfile.mkdtemp())
        for name in ("spec", "build", "sdd-answer"):
            (root / ".claude" / "skills" / name).mkdir(parents=True)
            (root / ".claude" / "skills" / name / "SKILL.md").write_text(f"---\nname: {name}\n---\n")
        (root / ".orch").mkdir()
        (root / ".orch" / "skills.lock.json").write_text(json.dumps({"skills": {"spec": {"version": "2.0.0"}}}))
        (root / ".orch" / "config.json").write_text(
            json.dumps(
                {
                    "orchestrator": {
                        "agent": {
                            "models": {
                                "by_skill": {"spec": "opus", "review": "opus"},
                                "by_activity": {"build:fix-review": "sonnet"},
                            }
                        }
                    }
                }
            )
        )
        (root / ".claude" / "settings.json").write_text('{"permissions": {"allow": ["Skill(build)", "Skill(review)"]}}')
        card = root / "specs" / "7"
        (card / ".state").mkdir(parents=True)
        (card / "spec.md").write_text(
            "---\nid: 7\nartifact: feature\ndesign: skip\ndesign_skip_reason: um campo\n"
            "skill: spec\nskill_version: 2.0.0\n---\n# 7\n"
        )
        (card / "design.md").write_text(
            "---\nid: 7\ndesign_artifact: design\ndesign_status: approved\ndesign_skill: design\n"
            "test_design_status: approved\n---\n# Análise técnica\n"
        )
        (root / ".orch" / "templates").mkdir()
        (root / ".orch" / "templates" / "design.md").write_text("---\nartifact: design\n---\n")
        (card / "prompts").mkdir()
        (card / "prompts" / "PROMPT-01.md").write_text("---\nskill: prompt\ncritique_rounds: 2\n---\nx\n")
        (card / "events.jsonl").write_text(
            json.dumps({"type": "skill", "skill": "design", "artifact": "design"}) + "\n"
        )
        (card / ".state" / "workflow.jsonl").write_text(
            json.dumps({"type": "activity_completed", "key": "build:TASK-1", "skill": "build", "ok": True}) + "\n"
        )
        return root

    def test_update_files_rewrites_the_repository_once(self):
        root = self.repo()
        notes = migration.migrate(root)
        skills = {p.name for p in (root / ".claude" / "skills").iterdir()}
        self.assertEqual(skills, {"specify", "implement", "clarify"})
        self.assertEqual(
            json.loads((root / ".orch" / "skills.lock.json").read_text())["skills"], {"specify": {"version": "2.0.0"}}
        )
        card = root / "specs" / "7"
        spec = (card / "spec.md").read_text()
        self.assertIn("skill: specify\n", spec)
        self.assertIn("analysis: skip\nanalysis_skip_reason: um campo\n", spec)
        self.assertFalse((card / "design.md").exists())
        plan = (card / "plan.md").read_text()
        for line in (
            "analysis_artifact: analysis",
            "analysis_status: approved",
            "analysis_skill: plan",
            "test_design_status: approved",
        ):
            self.assertIn(line, plan)
        self.assertFalse((root / ".orch" / "templates" / "design.md").exists())
        self.assertIn("analyze_rounds: 2", (card / "prompts" / "PROMPT-01.md").read_text())
        event = json.loads((card / "events.jsonl").read_text())
        self.assertEqual((event["skill"], event["artifact"]), ("plan", "analysis"))
        done = json.loads((card / ".state" / "workflow.jsonl").read_text())
        self.assertEqual((done["key"], done["skill"]), ("implement:TASK-1", "implement"))
        models = json.loads((root / ".orch" / "config.json").read_text())["orchestrator"]["agent"]["models"]
        self.assertEqual(models["by_skill"], {"specify": "opus", "review": "opus"})
        self.assertEqual(models["by_activity"], {"implement:fix-review": "sonnet"})
        self.assertIn('"Skill(implement)"', (root / ".claude" / "settings.json").read_text())
        self.assertTrue(notes)
        self.assertEqual(migration.migrate(root), [])  # idempotent

    def test_a_history_written_before_the_rename_keeps_its_place_after_the_migration(self):
        root = self.repo()
        migration.migrate(root)
        lines = (root / "specs" / "7" / ".state" / "workflow.jsonl").read_text().splitlines()
        history = history_from([dict(json.loads(l), seq=i) for i, l in enumerate(lines)], [])
        self.assertTrue(history.done("implement:TASK-1"))


class OverridesTest(unittest.TestCase):
    def test_the_teams_version_survives_update_files(self):
        root = Path(tempfile.mkdtemp())
        packager = PackagedProjectFiles(STUDIO_ROOT)
        packager.install(root, update=False)
        mine = root / ".orch" / "overrides" / "templates" / "feature.md"
        mine.parent.mkdir(parents=True)
        mine.write_text("---\nid: {{card}}\n---\n# nosso template\n")
        skill = root / ".orch" / "overrides" / "skills" / "review" / "SKILL.md"
        skill.parent.mkdir(parents=True)
        skill.write_text("---\nname: review\n---\n# nossa revisão\n")
        lock = json.loads((root / ".orch" / "skills.lock.json").read_text())
        lock["skills"]["review"]["version"] = "9.0.0"
        (root / ".orch" / "skills.lock.json").write_text(json.dumps(lock))
        packager.install(root, update=True)
        self.assertEqual((root / ".orch" / "templates" / "feature.md").read_text(), mine.read_text())
        self.assertEqual((root / ".claude" / "skills" / "review" / "SKILL.md").read_text(), skill.read_text())
        self.assertEqual(
            json.loads((root / ".orch" / "skills.lock.json").read_text())["skills"]["review"]["version"], "9.0.0"
        )
        self.assertNotIn(".orch/templates/feature.md", outdated(root, STUDIO_ROOT))


class PrinciplesTest(unittest.TestCase):
    def test_only_developers_change_the_principles(self):
        self.assertIn("only by a developer", engine_file(".orch/context/principles.md") or "")
        text = (STUDIO_ROOT / ".orch" / "context" / "principles.md").read_text()
        self.assertIn("**PRINCIPLE-1**", text)
        self.assertTrue(list((STUDIO_ROOT / ".orch" / "context" / "checklists").glob("*.md")))


if __name__ == "__main__":
    unittest.main()
