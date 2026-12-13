"""The orchestrator end to end: `orch run` drives a real repository with an agent that writes real artifacts,
stopping at every human gate, repairing lint failures, sending review findings back to build, running the test
suites and resuming after approvals and rejections."""

import json
import shutil
import sqlite3
import subprocess
import sys
import time
import unittest
from pathlib import Path

from tests.test_cli import FAKE_SUITE, STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain.orchestration import Completion, History, history_from

FIXTURES = Path(__file__).parent / "fixtures"


class HistoryTest(unittest.TestCase):
    def test_rejection_is_pending_until_the_producer_answers_it(self):
        history = history_from(
            [{"type": "activity_completed", "key": "spec:spec.md", "ok": True, "seq": 3, "ts": "2026-11-28T10:00:00"}],
            [{"type": "reject", "artifact": "feature", "ts": "2026-11-28T11:00:00", "note": "faltou o limite"}],
        )
        self.assertEqual(
            history.pending_rejection("spec:spec.md", "feature"), ("2026-11-28T11:00:00", "faltou o limite")
        )
        history.completions["spec:spec.md"] = Completion(9, "2026-11-28T11:00:00", True, "2026-11-28T11:00:00")
        self.assertIsNone(history.pending_rejection("spec:spec.md", "feature"))

    def test_failures_count_until_a_success_or_a_reset(self):
        failed = {"type": "activity_completed", "key": "implement:TASK-1", "ok": False}
        history = history_from([failed, failed], [])
        self.assertEqual(history.failures["implement:TASK-1"], 2)
        self.assertEqual(history_from([failed, failed, {"type": "workflow_reset"}], []).failures, {})
        fixed = {"type": "activity_completed", "key": "implement:fix-defects", "ok": True}
        self.assertEqual(history_from([fixed, fixed], []).runs["implement:fix-defects"], 2)
        self.assertEqual(history_from([fixed, fixed, {"type": "workflow_reset"}], []).runs, {})  # another round
        self.assertIsInstance(History(), History)


class FakeAgentCase(CliTestCase):
    """A repository whose agent is the fake one (tests/fixtures/fake_agent.py) and whose suites always pass."""

    def setUp(self):
        super().setUp()
        r = self.repo
        shutil.copy(FIXTURES / "fake_agent.py", r.path / "fake_agent.py")
        shutil.copy(FIXTURES / "fake_sarif_tool.py", r.path / "fake_sarif_tool.py")
        (r.path / "unit_suite.py").write_text(FAKE_SUITE.format(cases=["TEST-1"], failing=[]), encoding="utf-8")
        (r.path / "it_suite.py").write_text(
            FAKE_SUITE.format(cases=["TEST-2"], failing=[]).replace("reports/junit.xml", "reports/it.xml"),
            encoding="utf-8",
        )
        (r.path / ".gitignore").write_text(
            "agent.log\nreports/\ntarget/\n.orch/orch.db\n.orch/cache/\n", encoding="utf-8"
        )
        self.configure()
        r.commit("orch-files")

    def configure(self, **orchestrator):
        cfg = self.repo.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text(encoding="utf-8"))
        py = f'"{sys.executable}"'
        data["test_suites"] = {
            "unit": {"run": f"{py} unit_suite.py", "reports": ["reports/junit.xml"]},
            "integration": {"run": f"{py} it_suite.py", "reports": ["reports/it.xml"]},
        }
        data["code_analysis"] = {
            "tools": {"pmd": {"run": f"{py} fake_sarif_tool.py", "sarif": ["target/pmd.sarif.json"]}}
        }
        data["orchestrator"] = {
            "agent": {"command": [sys.executable, "fake_agent.py"], "timeout": 60},
            "backoff_seconds": [0],
            **orchestrator,
        }
        cfg.write_text(json.dumps(data), encoding="utf-8")

    def gate(self, card):
        return json.loads(self.repo.orch("gate", card, "--json"))

    def prompts(self):
        log = self.repo.path / "agent.log"
        return [json.loads(l) for l in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []


class OrchestratorTest(FakeAgentCase):
    def test_feature_from_card_to_done_stopping_only_at_human_gates(self):
        r = self.repo
        r.orch("new", "500", "--type", "feature", "--title", "Limite")
        self.assertIn("would run: skill specify", r.orch("run", "500", "--dry-run"))

        out = r.orch("run", "500")
        self.assertIn("Workflow waiting at stage specify", out)
        self.assertLess(out.index("ok: specify:spec.md"), out.index("ok: checklist:spec.md"))  # medium: checklist
        self.assertIn("Next, by the developer: orch approve 500 spec  (spec.md)", out)
        gate = self.gate("500")
        self.assertEqual((gate["status"], gate["choice"], gate["waiting"][0]["target"]), ("gate", "approve", "feature"))
        self.assertIn("agents do not approve", r.orch("approve", "500", "feature", env={"ORCH_AGENT": "1"}, expect=1))

        # A developer sends the card back: the next run answers the rejection with the reason in the prompt.
        r.orch("reject", "500", "feature", "--reason", "deixe claro o valor do limite")
        r.orch("run", "500")
        self.assertIn(
            "deixe claro o valor do limite",
            next(p["prompt"] for p in reversed(self.prompts()) if p["skill"] == "specify"),
        )
        r.orch("approve", "500", "feature")

        # Analysis and test plan run side by side; the invalid analysis is repaired from the lint errors.
        self.configure(max_parallel=2)
        out = r.orch("run", "500", env={"FAKE_BAD_ANALYSIS": "1"})
        self.assertIn("ok: plan:plan.md, 1 repair round(s)", out)
        self.assertIn("Next, by the developer: orch approve 500 plan  (", out)
        skills = [p["skill"] for p in self.prompts()][-4:]
        self.assertEqual(sorted(skills[:3]), ["plan", "plan", "test-design"])
        self.assertEqual(skills[-1], "tasks")
        self.assertIn("lint reprovou", next(p["prompt"] for p in reversed(self.prompts()) if p["skill"] == "plan"))
        r.orch("approve", "500", "plan")

        out = r.orch("run", "500")
        self.assertIn("ok: prompt:TASK-1", out)
        self.assertNotIn("analyze:prompts", out)  # medium: prompts, no analyze
        self.assertIn("Next, by the developer: orch approve 500  (PROMPT-1)", out)
        r.orch("approve", "500", "PROMPT-1")

        # Build: the task stays in the working tree until a developer commits it; agents cannot commit.
        out = r.orch("run", "500", env={"FAKE_REVIEW_BLOCKER": "1"})
        self.assertIn("ok: implement:TASK-1", out)
        self.assertIn("Next, by the developer: orch commit 500", out)
        self.assertEqual((self.gate("500")["gate"], self.gate("500")["choice"]), ("commit", "commit"))
        self.assertIn("agents do not commit", r.orch("commit", "500", "--yes", env={"ORCH_AGENT": "1"}, expect=1))
        self.assertIn("committed", r.orch("commit", "500", "--yes"))
        log = subprocess.run(["git", "log", "-1", "--format=%s"], cwd=r.path, capture_output=True, text=True).stdout
        self.assertEqual(log.strip(), "#500 TASK-1: Validar")
        # Review with a blocker sent back to build; the fix is committed by the developer too, then the re-review.
        out = r.orch("run", "500", env={"FAKE_REVIEW_BLOCKER": "1"})
        for key in ("converge", "review:review.md", "implement:fix-review:FINDING-1"):
            self.assertIn(f"ok: {key}", out)
        self.assertLess(out.index("ok: converge"), out.index("ok: review:review.md"))  # converge before the review
        self.assertIn("Next, by the developer: orch commit 500", out)
        r.orch("commit", "500", "--yes")
        out = out + r.orch("run", "500", env={"FAKE_REVIEW_BLOCKER": "1"})
        self.assertEqual(out.count("ok: review:review"), 2)
        self.assertEqual(out.count("ok: converge"), 1)  # the fix round of the review does not converge again
        self.assertEqual(out.count("ok: code-scan"), 2)  # before the review and again after the fix
        self.assertIn("Next, by the developer: orch approve 500  (review)", out)
        r.orch("approve", "500", "review")
        out = r.orch("run", "500")
        for key in ("scaffold:test-report", "test-run:unit", "test-run:integration", "test-report:review.md"):
            self.assertIn(f"ok: {key}", out)
        self.assertIn("Next, by the developer: orch approve 500  (test-report)", out)
        report = (r.task("500") / "test-report.md").read_text(encoding="utf-8")
        self.assertRegex(report, r"\| TEST-2 \| passed \| - \| \.state/test-runs/integration-")
        r.orch("approve", "500", "test-report")

        out = r.orch("run", "500")
        self.assertIn("ok: signoff:review.md", out)
        self.assertEqual(self.gate("500")["choice"], "verdict")
        r.orch("verdict", "500", "approved_with_reservations", "--reason", "falta o alerta de limite")
        signoff = (r.task("500") / "signoff.md").read_text(encoding="utf-8")
        self.assertIn("verdict: approved_with_reservations", signoff)
        self.assertIn("**Decisão do desenvolvedor:** approved_with_reservations (Ana Dev,", signoff)
        r.orch("approve", "500", "signoff")
        # Homologação: deploy, the developer's validation of every criterion, then production.
        out = r.orch("run", "500")
        self.assertIn("Next, by the developer: orch deploy 500 --env homolog", out)
        self.assertEqual((self.gate("500")["gate"], self.gate("500")["choice"]), ("homolog", "deploy"))
        r.orch("deploy", "500", "--env", "homolog", "--version", "v1.3.0-rc.1")
        r.orch("run", "500")
        self.assertEqual(self.gate("500")["gate"], "validation")
        items = [line.split()[0] for line in r.orch("rollout", "500").splitlines() if line.startswith("  ")]
        r.orch("validate", "500", items[0], "--failed", "--note", "saldo final errado")
        self.assertIn("failed in homologação", r.orch("run", "500"))
        r.orch("validate", "500", *items, "--note", "conferido depois da correção")
        out = r.orch("run", "500")
        self.assertIn("Next, by the developer: orch deploy 500 --env production", out)
        self.assertEqual(self.gate("500")["gate"], "deploy")
        r.orch("deploy", "500", "--env", "production", "--version", "v1.3.0")
        out = r.orch("run", "500")
        self.assertIn("ok: release:release.md", out)
        r.orch("approve", "500", "release")
        self.assertIn("Workflow done", r.orch("run", "500"))

        status = r.orch("workflow", "status", "500")
        self.assertIn("Task 500: done at stage done", status)
        r.orch("index")
        db = sqlite3.connect(r.path / ".orch" / "orch.db")
        try:
            rows = dict(db.execute("SELECT status, COUNT(*) FROM workflow_activities GROUP BY status").fetchall())
            self.assertGreaterEqual(rows["ok"], 15)
            gates = [g for (g,) in db.execute("SELECT gate FROM workflow_waits ORDER BY waiting_since")]
            self.assertEqual(gates[:3], ["feature", "feature", "plan"])
            self.assertEqual(
                db.execute("SELECT COUNT(*) FROM workflow_waits WHERE resolved_at IS NULL").fetchone()[0], 0
            )
        finally:
            db.close()
        report = r.orch("report", "--no-index")
        self.assertIn("## Orchestrator", report)

    def test_a_small_task_skips_prompts_and_gets_its_reports_from_the_engine(self):
        r = self.repo
        r.orch("new", "520", "--type", "feature", "--title", "Pequena")
        r.orch("run", "520", env={"FAKE_SIZE": "small"})
        r.orch("approve", "520", "feature")
        out = r.orch("run", "520")
        self.assertNotIn("skill plan ", out)  # small feature: no technical analysis
        r.orch("approve", "520", "plan")
        out = r.orch("run", "520")
        self.assertNotIn("prompt:", out)  # the plan step is built directly
        self.assertIn("ok: implement:TASK-1", out)
        r.orch("commit", "520", "--yes")
        r.orch("run", "520")
        r.orch("approve", "520", "review")
        out = r.orch("run", "520")
        self.assertIn("ok: report:test-report", out)
        self.assertNotIn("test-report:review.md", out)
        r.orch("approve", "520", "test-report")
        out = r.orch("run", "520")
        self.assertIn("ok: report:signoff", out)
        gate = self.gate("520")
        self.assertEqual((gate["choice"], gate["proposed_verdict"]), ("verdict", "approved"))
        signoff = (r.task("520") / "signoff.md").read_text(encoding="utf-8")
        self.assertIn("Escrito pelo motor", signoff)
        skills = {p["skill"] for p in self.prompts()}
        self.assertFalse({"prompt", "analyze", "plan", "signoff", "checklist", "converge"} & skills)

    def test_a_configuration_finding_goes_to_a_developer_not_to_a_fix_round(self):
        r = self.repo
        r.orch("new", "530", "--type", "feature", "--title", "Config")
        r.orch("run", "530", env={"FAKE_SIZE": "small"})
        r.orch("approve", "530", "feature")
        r.orch("run", "530")
        r.orch("approve", "530", "plan")
        r.orch("run", "530")
        r.orch("commit", "530", "--yes")
        out = r.orch("run", "530", env={"FAKE_REVIEW_CONFIG": "1"})
        self.assertNotIn("fix-review", out)
        self.assertIn("configuration or environment", out)

    def test_each_skill_runs_on_the_model_of_its_phase_and_the_cost_is_kept_per_model(self):
        r = self.repo
        self.configure(
            agent={
                "command": [sys.executable, "fake_agent.py"],
                "timeout": 60,
                "models": {"by_skill": {"specify": "fable"}, "by_phase": {"planning": "opus"}},
            }
        )
        r.orch("new", "510", "--type", "feature", "--title", "Modelos")
        out = r.orch("run", "510")
        self.assertIn("[fable]", out)
        self.assertEqual(self.prompts()[0]["model"], "fable")
        journal = [
            json.loads(l)
            for l in (r.task("510") / ".state" / "workflow.jsonl").read_text(encoding="utf-8").splitlines()
        ]
        done = [e for e in journal if e["type"] == "activity_completed"][0]
        self.assertEqual((done["model"], done["model_rule"], done["cache_read"]), ("fable", "skill:specify", 5000))
        self.assertEqual(sorted(done["models"]), ["claude-fable-test", "claude-haiku-test"])
        self.assertAlmostEqual(done["models"]["claude-fable-test"]["cost"], 0.009)
        self.assertIn("specify", r.orch("models"))

    def test_budget_blocks_and_retry_after_a_developer_steps_in(self):
        r = self.repo
        r.orch("new", "501", "--type", "feature", "--title", "Limite")
        self.configure(budget_usd=0.5)
        out = r.orch("run", "501", env={"FAKE_COST": "0.6"}, expect=1)
        self.assertIn("ok: specify:spec.md", out)
        self.assertIn("budget of 0.50 USD reached (0.60 spent)", out)
        self.assertIn("budget of 0.50 USD reached", r.orch("run", "501", expect=1))
        self.configure(budget_usd=2)  # a developer raises the budget of the card
        self.assertIn("Next, by the developer: orch approve 501 spec  (spec.md)", r.orch("run", "501"))

    def test_a_detached_run_works_in_the_background_and_logs_what_it_printed(self):
        r = self.repo
        r.orch("new", "504", "--type", "feature", "--title", "Limite")
        self.configure()
        self.assertIn("started 504 in the background", r.orch("run", "504", "--detach"))
        log = r.path / ".orch" / "cache" / "runs" / "504.log"
        for _ in range(120):
            if log.exists() and "Workflow" in log.read_text(encoding="utf-8"):
                break
            time.sleep(0.5)
        text = log.read_text(encoding="utf-8")
        self.assertIn("ok: specify:spec.md", text)
        self.assertIn("Workflow waiting at stage specify", text)

    def test_failing_agent_blocks_after_max_attempts_and_lock_prevents_two_runs(self):
        r = self.repo
        r.orch("new", "502", "--type", "feature", "--title", "Limite")
        self.configure(
            max_attempts=2, agent={"command": [sys.executable, "-c", "import sys; sys.exit(3)"], "timeout": 30}
        )
        out = r.orch("run", "502", expect=1)
        self.assertEqual(out.count("FAILED: specify:spec.md"), 2)
        self.assertIn("specify:spec.md failed 2 times", out)
        self.assertIn("specify:spec.md failed 2 times", r.orch("run", "502", expect=1))
        r.orch("workflow", "retry", "502")
        self.assertIn("-> skill specify", r.orch("run", "502", expect=1))

        lock = r.task("502") / ".state" / "workflow.lock"
        lock.write_text(json.dumps({"owner": "other-host:1:abc", "expires": 9e12}), encoding="utf-8")
        self.assertIn("already being orchestrated by other-host", r.orch("run", "502", expect=1))
        r.orch("workflow", "unlock", "502")
        self.assertFalse(lock.exists())

    def test_a_skill_that_needs_a_developer_stops_the_run_at_once(self):
        r = self.repo
        r.orch("new", "503", "--type", "feature", "--title", "Limite")
        out = r.orch("run", "503", env={"FAKE_NEEDS_DEVELOPER": "specify"}, expect=1)
        self.assertEqual(out.count("-> skill specify"), 1)  # no retry and no repair round
        self.assertIn("specify:spec.md cannot run in this repository: the skill needs a developer: FINDING-1", out)
        gate = self.gate("503")
        self.assertEqual(gate["status"], "ready")  # one failure: after the fix the developer runs it again

    def test_an_exhausted_activity_no_longer_planned_does_not_block(self):
        r = self.repo
        r.orch("new", "504", "--type", "feature", "--title", "Limite")
        journal = r.task("504") / ".state" / "workflow.jsonl"
        failed = {"type": "activity_completed", "key": "code-scan", "ok": False}
        journal.write_text("\n".join(json.dumps({**failed, "seq": i}) for i in range(1, 4)) + "\n", encoding="utf-8")
        self.assertEqual(self.gate("504")["status"], "ready")  # spec is next; code-scan is not planned now

    def test_a_developer_sends_a_minor_finding_to_the_build(self):
        from orchstudio.domain.orchestration import history_from

        h = history_from([], [{"type": "fix_requested", "findings": ["finding-2"]}])
        self.assertEqual(h.fix_requested, {"FINDING-2"})

    def test_answering_every_question_runs_the_skill_again_to_apply_them(self):
        from orchstudio.domain.orchestration import history_from

        done = {
            "type": "activity_completed",
            "key": "release:release",
            "ok": True,
            "ts": "2026-12-01T12:00:00",
            "seq": 1,
        }
        answered = {"type": "answers_complete", "artifact": "release", "ts": "2026-12-01T12:10:00"}
        h = history_from([done], [answered])
        self.assertFalse(h.produced("release:release", "release"))
        self.assertIn("respondeu todas as dúvidas", h.pending_rejection("release:release", "release")[1])

    def test_run_needs_a_git_repository(self):
        import shutil

        r = self.repo
        r.orch("new", "505", "--type", "feature", "--title", "Limite")
        shutil.rmtree(r.path / ".git")
        self.assertIn("not a git repository", r.orch("run", "505", expect=1))
        self.assertIn("git repository", r.orch("doctor", expect=None))


if __name__ == "__main__":
    unittest.main()


class SessionTest(FakeAgentCase):
    """Chats outside the flow: an adjustment of a task before its commit, and a change without a card."""

    def test_an_adjustment_session_keeps_the_card_waiting_at_its_commit_gate(self):
        r = self.repo
        r.orch("new", "540", "--type", "feature", "--title", "Ajuste")
        r.orch("run", "540", env={"FAKE_SIZE": "small"})
        r.orch("approve", "540", "feature")
        r.orch("run", "540")
        r.orch("approve", "540", "plan")
        r.orch("run", "540")
        self.assertEqual(self.gate("540")["gate"], "commit")
        session = r.orch("session", "new", "--card", "540", "--task", "TASK-1", "--title", "Extrair o método").strip()
        self.assertEqual(session, "SESSION-1")
        self.assertIn(
            "agents do not talk", r.orch("session", "say", session, "--text", "x", env={"ORCH_AGENT": "1"}, expect=1)
        )
        r.orch("session", "say", session, "--text", "Extraia a validação para um método")
        chat = [json.loads(l) for l in (r.path / ".orch/sessions/SESSION-1/chat.jsonl").read_text().splitlines()]
        self.assertEqual(chat[0]["text"], "Extraia a validação para um método")
        self.assertIn("Ajustei session-change.txt.", [i.get("text") for i in chat])
        self.assertEqual(chat[-1]["event"], "turn_end")
        meta = (r.path / ".orch/sessions/SESSION-1/session.md").read_text()
        self.assertIn("agent_session: fake-SESSION-1", meta)
        self.assertIn("card: 540", meta)
        prompt = self.prompts()[-1]["prompt"]
        self.assertIn("card 540, TASK-1", prompt)
        self.assertIn("Nunca rode git commit", prompt)
        # The card still waits for the developer to commit the task, now with the adjustment in it.
        self.assertEqual(self.gate("540")["gate"], "commit")
        self.assertIn("commit it at the card's commit gate", r.orch("session", "commit", session, expect=1))
        r.orch("commit", "540", "--yes")
        files = subprocess.run(
            ["git", "show", "--name-only", "--format=%s", "HEAD"], cwd=r.path, capture_output=True, text=True
        ).stdout
        self.assertIn("#540 TASK-1", files)
        self.assertIn("session-change.txt", files)
        events = [json.loads(l) for l in (r.task("540") / ".state" / "events.jsonl").read_text().splitlines()]
        self.assertEqual(
            [e["type"] for e in events if e["type"].startswith("session")], ["session_opened", "session_turn"]
        )

    def test_a_session_without_a_card_is_committed_with_its_own_id(self):
        r = self.repo
        session = r.orch("session", "new", "--title", "Renomear variáveis").strip()
        r.orch("session", "say", session, "--text", "Renomeie x para saldo")
        self.assertIn("committed", r.orch("session", "commit", session, "-m", "renomeia variáveis"))
        log = subprocess.run(["git", "log", "-1", "--format=%s"], cwd=r.path, capture_output=True, text=True).stdout
        self.assertEqual(log.strip(), f"#{session}: renomeia variáveis")
        self.assertIn(f"{session}  open", r.orch("session", "list"))
        self.assertIn("nothing changed to commit", r.orch("session", "commit", session, expect=1))

    def test_the_studio_shows_what_is_not_committed_with_its_diff(self):
        from orchstudio.interface.server import Studio

        r = self.repo
        (r.path / "Saldo.java").write_text("class Saldo {}\n")
        r.commit("base")
        (r.path / "Saldo.java").write_text("class Balance {}\n")
        (r.path / "Novo.java").write_text("class Novo {}\n")
        files = {f["path"]: f for f in Studio.worktree(r.path)["files"]}
        self.assertEqual(set(files), {"Saldo.java", "Novo.java"})
        self.assertEqual(
            (files["Saldo.java"]["status"], files["Saldo.java"]["added"], files["Saldo.java"]["removed"]),
            ("modified", 1, 1),
        )
        self.assertEqual((files["Novo.java"]["status"], files["Novo.java"]["code"]), ("added", "??"))
