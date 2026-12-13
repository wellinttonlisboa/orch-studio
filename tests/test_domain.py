"""Unit tests of the domain and application layers, using in-memory documents and fakes (no disk, no git)."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.application.errors import FlowError
from orchstudio.application.use_cases.integrations import CheckMergeRequestApprovals
from orchstudio.domain.document import Document
from orchstudio.domain.enums import ArtifactKind as A
from orchstudio.domain.enums import TaskType
from orchstudio.domain.evaluation import score
from orchstudio.domain.identifiers import TraceId, ids_in
from orchstudio.domain.lint import LintContext, Linter
from orchstudio.domain.policies import ApprovalPolicy, FlowPolicy
from orchstudio.domain.security import Redactor
from orchstudio.domain.task import Task
from orchstudio.infrastructure.http import GitLabMergeRequestGateway
from orchstudio.infrastructure.markdown import parse, parse_frontmatter
from orchstudio.infrastructure.trackers import GitLabIssuesTracker, JiraTracker, RedmineTracker, build_tracker

NOW = "2026-11-28T12:00:00-03:00"


def doc(name, frontmatter, sections):
    return Document(
        name=name,
        frontmatter={
            "id": "1",
            "card_id": "1",
            "artifact": name.split(".")[0],
            "template_version": "1.0.0",
            **frontmatter,
        },
        sections=sections,
    )


def lint(task, strict_for=()):
    return Linter().run(LintContext(task=task, headings={}, now=NOW, strict_for=frozenset(strict_for)))


class TraceIdTest(unittest.TestCase):
    def test_parse_and_normalize(self):
        self.assertEqual(str(TraceId.parse("see TASK-01 and CRITERION-2")), "TASK-1")
        self.assertEqual(
            ids_in("| TASK-2 | x | TASK-1 | CRITERION-3 | TEST-4 |"), ["TASK-2", "TASK-1", "CRITERION-3", "TEST-4"]
        )

    def test_def_is_not_d(self):
        self.assertEqual(ids_in("DEFECT-1 DECISION-2"), ["DEFECT-1", "DECISION-2"])


class TaskStateTest(unittest.TestCase):
    def feature(self, **extra):
        documents = {
            A.FEATURE: doc(
                "feature.md",
                {"status": "approved", "approved_by": "Ana", "approved_at": NOW},
                {"Critérios de aceite": ["- **CRITERION-1** Dado x, quando y, então z."]},
            ),
        }
        documents.update(extra)
        return Task(card="1", documents=documents)

    def test_stage_moves_with_approvals(self):
        self.assertEqual(self.feature().stage(), "plan")

    def test_explicit_skip_jumps_the_analysis(self):
        task = self.feature()
        task.documents[A.FEATURE].frontmatter.update(analysis="skip", analysis_skip_reason="1 módulo, sem dado")
        self.assertEqual(task.stage(), "test-design")
        self.assertEqual(task.predecessors(A.TEST_DESIGN), [A.FEATURE])
        self.assertFalse(lint(task).errors)

    def test_skip_without_reason_is_an_error(self):
        task = self.feature()
        task.documents[A.FEATURE].frontmatter["analysis"] = "skip"
        self.assertTrue(any("analysis_skip_reason" in e for e in lint(task).errors))

    def test_unknown_analysis_value_is_an_error(self):
        task = self.feature()
        task.documents[A.FEATURE].frontmatter["analysis"] = "maybe"
        self.assertTrue(any("analysis must be" in e for e in lint(task).errors))

    def test_long_plan_suggests_splitting_the_card(self):
        rows = [f"| TASK-{i} | passo {i} | - | x | CRITERION-1 | - | pending |" for i in range(1, 10)]
        task = self.feature(**{A.TASKS: doc("tasks.md", {"status": "draft"}, {"Tasks": rows})})
        self.assertTrue(any("max_plan_steps" in w for w in lint(task).warnings))

    def test_type_detection(self):
        bug = Task(card="2", documents={A.BUG: doc("bug.md", {"type": "hotfix", "status": "draft"}, {})})
        self.assertIs(bug.type, TaskType.HOTFIX)
        self.assertIn(A.POSTMORTEM, bug.flow)
        self.assertEqual(bug.stage(), "triage")

    def test_hotfix_builds_without_prompts(self):
        plan = doc(
            "tasks.md",
            {"status": "approved", "approved_by": "Ana", "approved_at": NOW},
            {"Tasks": ["| TASK-1 | fix | - | x | CRITERION-1 | TEST-1 | pending |"]},
        )
        bug = doc("bug.md", {"type": "hotfix", "status": "approved", "approved_by": "Ana", "approved_at": NOW}, {})
        self.assertEqual(Task(card="3", documents={A.BUG: bug, A.TASKS: plan}).stage(), "implement")


class LintRulesTest(unittest.TestCase):
    def test_gate_order(self):
        task = Task(
            card="1",
            documents={
                A.FEATURE: doc("feature.md", {"status": "draft"}, {"Critérios de aceite": ["- **CRITERION-1** x"]}),
                A.ANALYSIS: doc(
                    "analysis.md",
                    {"status": "approved", "approved_by": "Ana", "approved_at": NOW},
                    {"Decisões": ["- **DECISION-1** (CRITERION-1) x"]},
                ),
            },
        )
        self.assertTrue(any("must be approved first" in e for e in lint(task).errors))

    def test_bot_approval_is_an_error(self):
        task = Task(
            card="1",
            documents={
                A.FEATURE: doc(
                    "feature.md", {"status": "approved", "approved_by": "claude-agent", "approved_at": NOW}, {}
                )
            },
        )
        self.assertTrue(any("bot" in e for e in lint(task).errors))

    def test_step_done_needs_evidence(self):
        plan = doc("tasks.md", {"status": "draft"}, {"Tasks": ["| TASK-1 | x | - | f | CRITERION-1 | TEST-1 | done |"]})
        task = Task(card="1", documents={A.TASKS: plan})
        self.assertTrue(any("evidence" in e for e in lint(task).errors))
        task.passing_evidence.add("TASK-1")
        self.assertFalse(any("evidence" in e for e in lint(task).errors))

    def test_open_blocker_finding_blocks_review(self):
        review = doc("review.md", {"status": "draft"}, {"Achados": ["- **FINDING-1** [blocker] [open] (TASK-1) x"]})
        plan = doc("tasks.md", {"status": "draft"}, {"Tasks": ["| TASK-1 | x | - | f | CRITERION-1 | TEST-1 | done |"]})
        task = Task(card="1", documents={A.TASKS: plan, A.REVIEW: review}, passing_evidence={"TASK-1"})
        self.assertTrue(any("FINDING-1" in e for e in lint(task, {A.REVIEW}).errors))

    def test_postmortem_deadline(self):
        release = doc(
            "release.md",
            {"status": "approved", "approved_by": "Ana", "approved_at": "2026-11-10T12:00:00-03:00", "rollback": "no"},
            {},
        )
        bug = doc(
            "bug.md",
            {"type": "hotfix", "status": "approved", "approved_by": "Ana", "approved_at": NOW, "severity": "S1"},
            {},
        )
        task = Task(card="9", documents={A.BUG: bug, A.RELEASE: release}, policy=FlowPolicy(postmortem_days=5))
        self.assertTrue(any("postmortem pending" in e for e in lint(task).errors))


class SecurityTest(unittest.TestCase):
    def test_redacts_secrets_and_personal_data(self):
        text = (
            "Authorization: Bearer abc.def.ghi password=hunter2 cpf 123.456.789-09 "
            "mail ana@hospital.org token: s3cr3t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlX3h4"
        )
        clean, count = Redactor().redact(text)
        for secret in ("abc.def.ghi", "hunter2", "123.456.789-09", "ana@hospital.org", "s3cr3t", "eyJhbGci"):
            self.assertNotIn(secret, clean)
        self.assertGreaterEqual(count, 6)

    def test_clip_keeps_head_and_tail(self):
        clipped = Redactor(max_chars=10).clip("a" * 50 + "b" * 50)
        self.assertTrue(clipped.startswith("aaaaa") and clipped.endswith("bbbbb"))

    def test_policy(self):
        policy = ApprovalPolicy(approvers=("Ana",), bot_users=("bot",))
        self.assertTrue(policy.can_approve("Ana"))
        self.assertFalse(policy.can_approve("Bruno"))
        self.assertFalse(policy.can_approve("ana-bot"))


class IntegrationAdaptersTest(unittest.TestCase):
    ENV = {"CI_API_V4_URL": "https://git/api/v4", "CI_PROJECT_ID": "7", "CI_MERGE_REQUEST_IID": "3", "TOKEN": "t"}

    def test_merge_request_needs_a_human(self):
        fake = lambda url, headers, data, method: {"approved_by": [{"user": {"username": "gitlab-ci", "name": "CI"}}]}
        gateway = GitLabMergeRequestGateway(self.ENV, "TOKEN", fake)
        with self.assertRaises(FlowError):
            CheckMergeRequestApprovals(gateway, ApprovalPolicy()).execute()
        human = lambda url, headers, data, method: {"approved_by": [{"user": {"username": "ana", "name": "Ana"}}]}
        names = CheckMergeRequestApprovals(
            GitLabMergeRequestGateway(self.ENV, "TOKEN", human), ApprovalPolicy()
        ).execute()
        self.assertEqual(names, ["ana"])

    @staticmethod
    def recorder(answer=None):
        calls = []

        def fake(url, headers, data, method):
            calls.append((url, method, data, headers))
            return answer(url) if answer else {}

        return calls, fake

    def test_redmine_update_payload(self):
        calls, fake = self.recorder(lambda url: {"upload": {"token": "tok"}} if "uploads" in url else {})
        RedmineTracker("https://tracker", "key", fake).update("1234", "nota", 5, [])
        url, method, data, _ = calls[0]
        self.assertEqual((url, method), ("https://tracker/issues/1234.json", "PUT"))
        self.assertIn(b'"status_id": 5', data)

    def test_gitlab_issues_note_label_and_card(self):
        calls, fake = self.recorder(lambda url: {"title": "Painel", "labels": ["team-a", "Bug"]})
        tracker = GitLabIssuesTracker("https://gitlab.example", "tok", "grupo/app", fake)
        self.assertEqual({"subject": "Painel", "kind": "team-a,Bug"}, tracker.card("7"))
        tracker.update("7", "nota", "orch::review", [])
        self.assertEqual("https://gitlab.example/api/v4/projects/grupo%2Fapp/issues/7/notes", calls[1][0])
        self.assertEqual(("PUT", b'{"add_labels": "orch::review"}'), (calls[2][1], calls[2][2]))
        self.assertEqual("tok", calls[1][3]["PRIVATE-TOKEN"])

    def test_jira_comment_transition_and_auth(self):
        calls, fake = self.recorder(lambda url: {"fields": {"summary": "Agenda", "issuetype": {"name": "Story"}}})
        tracker = JiraTracker("https://jira.example", "tok", "ana@example.com", fake)
        self.assertEqual({"subject": "Agenda", "kind": "Story"}, tracker.card("APP-12"))
        tracker.update("APP-12", "nota", "31", [])
        self.assertEqual("https://jira.example/rest/api/2/issue/APP-12/comment", calls[1][0])
        self.assertIn(b'"id": "31"', calls[2][2])
        self.assertTrue(calls[1][3]["Authorization"].startswith("Basic "))

    def test_tracker_is_chosen_by_config_and_needs_credentials(self):
        cfg = {"kind": "jira", "url_env": "U", "token_env": "T", "user_env": "X"}
        self.assertIsNone(build_tracker(cfg, {}))
        self.assertIsInstance(build_tracker(cfg, {"U": "https://j", "T": "t"}), JiraTracker)
        self.assertIsNone(build_tracker({"kind": "none"}, {"U": "x", "T": "y"}))
        with self.assertRaises(Exception):
            build_tracker({"kind": "trello"}, {})


class EvaluationTest(unittest.TestCase):
    def test_identical_documents_score_one(self):
        d = parse("---\nartifact: feature\n---\n## Critérios de aceite\n- **CRITERION-1** x\n")
        result = score(d, d, ["Critérios de aceite"], d.body, d.body)
        self.assertEqual(result.score, 1.0)


class TraceIdNamesTest(unittest.TestCase):
    def test_ids_are_whole_words(self):
        from orchstudio.domain.identifiers import KINDS, ids_in

        self.assertEqual(
            {"CRITERION", "RULE", "DECISION", "TEST", "TASK", "PROMPT", "DEVIATION", "FINDING", "DEFECT", "ACTION"},
            set(KINDS),
        )
        self.assertEqual(
            ["CRITERION-1", "DECISION-2", "PROMPT-3", "DEVIATION-4", "FINDING-5", "TASK-6"],
            ids_in("CRITERION-1 DECISION-2 PROMPT-3 DEVIATION-4 FINDING-5 TASK-06"),
        )
        self.assertEqual([], ids_in("REQ-1 DEC-2 STEP-3 DEV-4 FIND-5"))
        self.assertEqual(["DEFECT-1", "DEVIATION-2", "DECISION-3"], ids_in("DEFECT-1 DEVIATION-2 DECISION-3"))


class MarkdownFrontmatterTest(unittest.TestCase):
    def test_numeric_looking_commit_shas_stay_strings(self):
        self.assertEqual(parse_frontmatter("commits: 0531686\n")["commits"], "0531686")


if __name__ == "__main__":
    unittest.main()


class QuestionReopenTest(unittest.TestCase):
    def test_an_answer_can_be_taken_back_and_the_text_returns_to_what_it_was(self):
        from orchstudio.domain.questions import answer, reopen

        text = "- **QUESTION-1** [open] A ou B?\n  - opção: A\n  - opção: B\n- **QUESTION-2** [open] C?\n"
        answered = answer(text, "QUESTION-1", "A", "Ana", "2026-12-03")
        self.assertIn("- resposta: A (Ana, 2026-12-03)", answered)
        self.assertEqual(reopen(answered, "QUESTION-1"), text)
        with self.assertRaises(ValueError):
            reopen(text, "QUESTION-2")
