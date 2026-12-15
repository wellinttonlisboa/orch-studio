"""Which model runs each step: the team's rules and choice (in git), the developer's own (this machine), one run's,
which models this Claude Code may use, and how each model did per step."""

import json
import stat
import sys
import unittest
from pathlib import Path

from tests.test_cli import STUDIO_ROOT
from tests.test_orchestrator import FakeAgentCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.application.ports import AgentRequest
from orchstudio.domain.models import Choice, ModelLayers, ModelPolicy
from orchstudio.infrastructure.orchestration import CommandAgentRunner


def pair(choice):
    return choice.model, choice.rule


RULES = ModelPolicy(default="sonnet", by_phase={"planning": "opus"}, by_skill={"release": "haiku"})


class LayersTest(unittest.TestCase):
    def test_the_most_specific_layer_wins(self):
        team = Choice.from_dict({"mode": "custom", "by_skill": {"implement": "opus"}})
        mine = Choice.from_dict({"mode": "custom", "by_skill": {"review": "fable"}})
        layers = ModelLayers(RULES, team, mine)
        self.assertEqual(pair(layers.choose("review:x", "review")), ("fable", "mine:skill:review"))
        self.assertEqual(pair(layers.choose("implement:TASK-1", "implement")), ("opus", "team:skill:implement"))
        self.assertEqual(layers.choose("release", "release").model, "haiku")
        self.assertEqual(pair(layers.for_run("haiku").choose("review:x", "review")), ("haiku", "run"))
        self.assertEqual(layers.for_run("auto").choose("review:x", "review").model, "fable")

    def test_fixed_uses_one_model_for_everything_but_the_persons_steps_still_win(self):
        layers = ModelLayers(
            RULES,
            Choice.from_dict({"mode": "fixed", "fixed": "sonnet"}),
            Choice.from_dict({"mode": "custom", "by_skill": {"review": "opus"}}),
        )
        self.assertEqual(pair(layers.choose("release", "release")), ("sonnet", "team:fixed"))
        self.assertEqual(layers.choose("review", "review").model, "opus")
        self.assertEqual(Choice.from_dict({"mode": "fixed"}).mode, "auto")  # fixed without a model is auto
        self.assertEqual(Choice.from_dict({"by_skill": {"plan": "auto"}}).by_skill, {})

    def test_automatic_picks_by_the_rules_at_run_time_and_keeps_the_steps_for_custom(self):
        kept = Choice.from_dict({"mode": "auto", "by_skill": {"review": "haiku"}})
        self.assertEqual(kept.by_skill, {"review": "haiku"})  # kept for when the developer goes back to custom
        layers = ModelLayers(RULES, Choice(), kept)
        self.assertEqual(pair(layers.choose("plan", "plan")), ("opus", "phase:planning"))
        self.assertEqual(layers.choose("review", "review").model, "sonnet")  # auto: the steps do not count
        self.assertEqual(
            Choice.from_dict({"mode": "custom", "by_skill": {"review": "haiku"}}).pick("review"),
            ("haiku", "skill:review"),
        )

    def test_a_name_the_agent_does_not_know_goes_to_claude_code_as_its_id(self):
        runner = CommandAgentRunner(["claude", "-p", "{prompt}"], 60, model_ids={"fable": "claude-fable-5-2"})
        argv = runner.argv(AgentRequest(card="1", skill="review", prompt="go", cwd=Path("."), model="fable"))
        self.assertEqual(argv[argv.index("--model") + 1], "claude-fable-5-2")
        argv = runner.argv(AgentRequest(card="1", skill="review", prompt="go", cwd=Path("."), model="opus"))
        self.assertEqual(argv[argv.index("--model") + 1], "opus")
        self.assertEqual(ModelLayers(ids={"fable": "x"}).agent_id("fable"), "x")


class ModelsCommandTest(FakeAgentCase):
    def view(self):
        return json.loads(self.repo.orch("models", "--json"))

    def step(self, view, skill):
        return next(s for s in view["steps"] if s["skill"] == skill)

    def test_mine_fixed_applies_to_every_step_even_after_custom_per_step_choices(self):
        r = self.repo
        r.orch("models", "set", "--skill", "review", "--model", "fable")
        self.assertEqual(self.view()["mine"]["mode"], "custom")
        r.orch("models", "set", "--fixed", "sonnet")
        view = self.view()
        self.assertEqual((view["mine"]["mode"], view["mine"]["fixed"]), ("fixed", "sonnet"))
        for skill in ("review", "plan", "specify"):
            row = self.step(view, skill)
            self.assertEqual((row["effective"], row["rule"]), ("sonnet", "mine:fixed"), skill)

    def test_mine_stays_on_this_machine_and_the_team_goes_to_git(self):
        r = self.repo
        r.orch("models", "set", "--skill", "review", "--model", "fable")  # choosing a step is choosing step by step
        self.assertEqual(self.view()["mine"]["mode"], "custom")
        r.orch("models", "set", "--scope", "team", "--fixed", "sonnet")
        view = self.view()
        self.assertEqual(
            (self.step(view, "review")["effective"], self.step(view, "review")["rule"]), ("fable", "mine:skill:review")
        )
        self.assertEqual(self.step(view, "plan")["effective"], "sonnet")
        self.assertEqual(view["team"], {"mode": "fixed", "fixed": "sonnet"})
        self.assertNotIn("askEachRun", view)  # the mode in Settings decides every run: nothing asks before
        from orchstudio.infrastructure.local_db import LocalDatabase

        personal = LocalDatabase(Path(r.env["ORCH_HOME"]) / "orch.db").get_setting("models") or {}
        self.assertEqual(personal["by_skill"], {"review": "fable"})
        team = json.loads((r.path / ".orch" / "config.json").read_text(encoding="utf-8"))["orchestrator"]["agent"][
            "models"
        ]
        self.assertEqual((team["mode"], team["fixed"]), ("fixed", "sonnet"))
        self.assertIn(".orch/config.json", r.git("status", "--porcelain"))  # a change for the developer to commit

        self.assertIn("unknown model gpt", r.orch("models", "set", "--skill", "plan", "--model", "gpt", expect=None))
        self.assertIn("agents", r.orch("models", "set", "--fixed", "opus", env={"ORCH_AGENT": "1"}, expect=None))

        r.orch("models", "reset", "--scope", "team")
        r.orch("models", "set", "--skill", "review", "--model", "auto")
        view = self.view()
        self.assertEqual(view["team"]["mode"], "auto")
        self.assertEqual(self.step(view, "review")["mine"], "")

    def test_check_records_which_models_answer(self):
        r = self.repo
        fake = r.path / "fake_claude.py"
        fake.write_text(
            f"#!{sys.executable}\nimport sys, json\n"
            "model = sys.argv[sys.argv.index('--model') + 1]\n"
            "if 'fable' in model:\n    print('model not available', file=sys.stderr); sys.exit(1)\n"
            "print(json.dumps({'result': 'ok', 'is_error': False}))\n",
            encoding="utf-8",
        )
        fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
        self.configure(agent={"command": [str(fake)], "timeout": 60})
        data = json.loads(r.orch("models", "check", "--json"))
        self.assertEqual(
            {k: v["ok"] for k, v in data["models"].items()},
            {"haiku": True, "sonnet": True, "opus": True, "fable": False},
        )
        self.assertIn("model not available", data["models"]["fable"]["error"])
        self.assertFalse(self.view()["available"]["models"]["fable"]["ok"])

    def test_a_run_with_one_model_is_recorded_and_the_stats_count_first_time_approvals(self):
        r = self.repo
        r.orch("new", "540", "--type", "feature", "--title", "Modelo da execução")
        out = r.orch("run", "540", "--model", "haiku")
        self.assertIn("[haiku]", out)
        self.assertEqual(self.prompts()[0]["model"], "haiku")
        journal = [
            json.loads(l)
            for l in (r.task("540") / ".state" / "workflow.jsonl").read_text(encoding="utf-8").splitlines()
        ]
        self.assertEqual(next(e for e in journal if e["type"] == "workflow_started")["model"], "haiku")
        done = next(e for e in journal if e["type"] == "activity_completed")
        self.assertEqual((done["model"], done["model_rule"]), ("haiku", "run"))
        notes = json.loads(r.orch("tracker", "sync", "540", "--dry-run"))["notes"]
        self.assertIn(f"Modelos usados: {done['skill']} haiku", notes)  # the tracker records which model ran
        self.assertIn(
            "--model is haiku, sonnet, opus, fable or auto", r.orch("run", "540", "--model", "gpt", expect=None)
        )

        r.orch("approve", "540", "feature")
        stats = self.step(json.loads(r.orch("models", "--json")), "specify")["stats"]
        self.assertEqual((stats["haiku"]["runs"], stats["haiku"]["first"], stats["haiku"]["decided"]), (1, 1, 1))


if __name__ == "__main__":
    unittest.main()
