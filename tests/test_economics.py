import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.domain import economics


def done(key, start, end, cost, ok=True, attempt=1, skill=None):
    return {
        "type": "activity_completed",
        "key": key,
        "skill": skill or key.split(":")[0],
        "started_at": start,
        "ts": end,
        "ok": ok,
        "attempt": attempt,
        "cost": cost,
        "tokens_in": 10,
        "tokens_out": 100,
    }


T = "2026-12-01T10:{:02d}:00-03:00"


class EconomicsTest(unittest.TestCase):
    def setUp(self):
        self.journal = [
            {"type": "workflow_waiting", "ts": T.format(1), "gate": "bug"},
            {"type": "activity_started", "ts": T.format(5)},
            done("triage:spec.md", T.format(0), T.format(1), 0.4),
            done("triage:spec.md", T.format(5), T.format(6), 0.2),
            done("implement:TASK-1", T.format(6), T.format(8), 1.0),
            done("code-scan", T.format(8), T.format(8), 0.0, ok=False),
            done("code-scan", T.format(9), T.format(9), 0.0, attempt=2),
            done("review:review.md", T.format(10), T.format(12), 1.0),
            done("implement:fix-review:FINDING-1", T.format(12), T.format(13), 0.5),
            done("review:review.md", T.format(13), T.format(14), 0.5),
            done("release:release", T.format(20), T.format(21), 0.3),
            {"type": "workflow_done", "ts": T.format(22)},
        ]
        self.events = [{"type": "reject", "ts": T.format(3), "artifact": "bug"}, {"type": "approve", "ts": T.format(4)}]

    def test_every_run_gets_a_phase_and_the_reason_it_was_rework(self):
        acts = economics.activities(self.journal, self.events)
        got = [(a["key"], a["phase"], a["cause"]) for a in acts]
        self.assertEqual(
            got,
            [
                ("triage:spec.md", "planning", ""),
                ("triage:spec.md", "planning", "rejected"),
                ("implement:TASK-1", "implementation", ""),
                ("code-scan", "quality", "failure"),
                ("code-scan", "quality", "retry"),
                ("review:review.md", "quality", ""),
                ("implement:fix-review:FINDING-1", "implementation", "review"),
                ("review:review.md", "quality", "review"),
                ("release:release", "release", ""),
            ],
        )

    def test_summary_splits_first_pass_from_rework(self):
        acts = economics.activities(self.journal, self.events)
        s = economics.summary(acts, economics.waits(self.journal), self.events, T.format(0), T.format(22))
        self.assertAlmostEqual(s["cost"], 3.9)
        self.assertAlmostEqual(s["rework_cost"], 1.2)
        self.assertAlmostEqual(s["phases"]["quality"]["rework"], 0.5)
        self.assertEqual(list(s["causes"])[0], "review")
        self.assertEqual(s["decisions"]["reject"], 1)
        self.assertEqual(s["lead_seconds"], 22 * 60)
        self.assertEqual(s["waiting_seconds"], 4 * 60)
        self.assertEqual(s["agent_seconds"], 9 * 60)  # union of the runs

    def test_cost_is_split_by_the_model_each_run_used(self):
        journal = [
            dict(
                done("tasks:tasks.md", T.format(0), T.format(1), 1.0),
                model="opus",
                models={"claude-opus-x": {"cost": 0.9, "tokens_out": 90}, "claude-haiku-x": {"cost": 0.1}},
            ),
            dict(done("implement:TASK-1", T.format(1), T.format(2), 0.4), model="sonnet"),
            done("triage:spec.md", T.format(2), T.format(3), 0.2),
        ]
        acts = economics.activities(journal, [])
        s = economics.summary(acts, [], [], T.format(0), T.format(3))
        self.assertEqual(list(s["models"]), ["claude-opus-x", "sonnet", "unrecorded", "claude-haiku-x"])
        self.assertAlmostEqual(s["models"]["claude-opus-x"]["phases"]["planning"], 0.9)
        self.assertAlmostEqual(sum(m["cost"] for m in s["models"].values()), s["cost"])

    def test_without_runs_nothing_breaks(self):
        s = economics.summary([], [], [], "", "")
        self.assertEqual((s["cost"], s["rework_share"], s["first_pass_yield"]), (0, 0.0, 1.0))


if __name__ == "__main__":
    unittest.main()
