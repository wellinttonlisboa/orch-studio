"""Composition root: the only place that knows every concrete adapter."""

from __future__ import annotations

import os
from functools import cached_property
from pathlib import Path

from .. import VERSION
from ..application.use_cases.approvals import ApproveArtifact, RejectArtifact
from ..application.use_cases.code_quality import RunCodeScan
from ..application.use_cases.decisions import Decide
from ..application.use_cases.evaluation import CompareWithReference, SummarizeEvals
from ..application.use_cases.integrations import CheckMergeRequestApprovals, DescribeCard, SyncIssue
from ..application.use_cases.orchestration import ControlWorkflow, DescribeGate, RunWorkflow, WorkflowStatusQuery
from ..application.use_cases.quality import LintTasks, TaskLinter, VerifyStep
from ..application.use_cases.questions import AnswerQuestion, ListQuestions, ReopenQuestion
from ..application.use_cases.reports import WriteEngineReport
from ..application.use_cases.repository_setup import AgentsStatus, InitRepository, SetAgentsBlock
from ..application.use_cases.skills import ReleaseSkill, SkillVersions
from ..application.use_cases.tasks import BuildTrace, CreateTask, NextAction, ScaffoldArtifact
from ..application.use_cases.telemetry import BuildReport, RebuildIndex, RecordSkillRun
from ..application.use_cases.testing import RunTestSuite
from ..infrastructure.agents_file import MarkdownAgentsGuide
from ..infrastructure.code_quality import FileCodeScanStore, SarifFileReader, SonarQubeGateway
from ..infrastructure.config import AppConfig, load_config
from ..infrastructure.filesystem import (
    FileSnapshotStore,
    FileTaskRepository,
    FileTemplateCatalog,
    FileWorkspace,
    JsonlEvalStore,
    JsonlEventLog,
)
from ..infrastructure.http import GitLabMergeRequestGateway
from ..infrastructure.markdown import MarkdownParser
from ..infrastructure.orchestration import (
    CommandAgentRunner,
    ConsoleNotifier,
    FileWorkflowLock,
    JsonlWorkflowJournal,
    TimeSleeper,
    WebhookNotifier,
)
from ..infrastructure.project_files import PackagedProjectFiles
from ..infrastructure.skills import FileSkillCatalog, JsonSkillRegistry
from ..infrastructure.sqlite_store import SqliteMetricsStore
from ..infrastructure.system import GitCli, SubprocessRunner, SystemClock
from ..infrastructure.testing import FileTestRunStore, HttpHealthProbe, JUnitXmlReader, SubprocessShellRunner
from ..infrastructure.trackers import build_tracker


class Container:
    def __init__(self, start: Path | None = None, env: dict | None = None):
        self.config: AppConfig = load_config(start or Path.cwd())
        self.env = env if env is not None else dict(os.environ)

    # ---------------------------------------------------------- adapters
    @cached_property
    def clock(self):
        return SystemClock()

    @cached_property
    def vcs(self):
        return GitCli(self.config.root)

    @cached_property
    def repo(self):
        return FileTaskRepository(self.config, self.config.flow_policy, self.stamp)

    @cached_property
    def skill_catalog(self):
        return FileSkillCatalog(self.config.root / self.config.raw["skills_dir"])

    @cached_property
    def skill_registry(self):
        return JsonSkillRegistry(self.config.orch_dir / "skills.lock.json")

    @cached_property
    def skill_versions(self):
        return SkillVersions(self.skill_catalog, self.skill_registry)

    def release_skill(self):
        return ReleaseSkill(
            self.skill_catalog, self.skill_registry, self.vcs, self.clock, self.config.flow_policy.approval
        )

    # ---------------------------------------------------------- the developer, the team, the sprints
    def resolve_identity(self):
        from ..application.use_cases.developers import ResolveIdentity
        from ..infrastructure.developers import FileIdentityStore, JsonTeamFile, SystemFacts
        from ..infrastructure.workspace import config_home

        return ResolveIdentity(
            FileIdentityStore(config_home(self.env)),
            self.vcs,
            SystemFacts(),
            self.clock,
            JsonTeamFile(self.config.orch_dir),
        )

    @cached_property
    def identity(self):
        return self.resolve_identity().current()

    def stamp(self) -> dict:
        """The developer and the client every record carries (read once per process, when the first record is written)."""
        return self.identity.stamp()

    @cached_property
    def local_db(self):
        """This terminal's own database (~/.config/orch/orch.db): doctor runs and the profile."""
        from ..infrastructure.local_db import LocalDatabase
        from ..infrastructure.workspace import config_home

        return LocalDatabase(config_home(self.env) / "orch.db")

    def health(self):
        from .. import VERSION
        from ..application.use_cases.health import Health

        return Health(self, self.local_db, VERSION)

    def profile(self):
        from ..application.use_cases.profile import Profile

        return Profile(self.resolve_identity(), self.vcs, self.local_db, self.clock)

    @cached_property
    def model_settings(self):
        from ..infrastructure.developers import JsonModelSettings
        from ..infrastructure.workspace import config_home

        return JsonModelSettings(config_home(self.env))

    @property
    def model_policy(self):
        """Who chooses the model of each piece of work: this run, the developer (this machine), then the team."""
        from ..domain.models import Choice, ModelLayers

        agent = self.config.orchestrator["agent"]
        raw = agent.get("models") or {}
        return ModelLayers(
            self.config.model_policy,
            Choice.from_dict({"mode": raw.get("mode"), "fixed": raw.get("fixed")}),
            self.model_settings.choice(),
            "",
            dict(agent.get("model_ids") or {}),
        )

    def model_choices(self):
        from ..application.use_cases.models import ModelSettings

        return ModelSettings(self, self.model_settings)

    def sprint_store(self):
        from ..infrastructure.global_sprints import GlobalSprintStore

        return GlobalSprintStore(self.local_db, self.config.orch_dir)

    def sprints(self):
        from ..application.use_cases.developers import ManageSprints

        return ManageSprints(self.sprint_store(), self.clock, lambda: self.identity.user)

    def move_to_sprint(self):
        from ..application.use_cases.developers import MoveCardToSprint

        return MoveCardToSprint(self.repo, self.events, self.sprints(), self.clock, self.vcs)

    @cached_property
    def templates(self):
        return FileTemplateCatalog(
            self.config.orch_dir / "templates", VERSION, self.clock, self.skill_versions.released
        )

    @cached_property
    def events(self):
        return JsonlEventLog(self.repo, self.stamp)

    @cached_property
    def snapshots(self):
        return FileSnapshotStore(self.config.orch_dir / "cache")

    @cached_property
    def eval_store(self):
        return JsonlEvalStore(self.config.orch_dir / "evals" / "results.jsonl")

    @cached_property
    def agents(self):
        return MarkdownAgentsGuide(self.config.root, self.templates, self.vcs, self.clock)

    @cached_property
    def metrics(self):
        return SqliteMetricsStore(self.config.orch_dir / "orch.db", self.run_code_scan().policy, self.stamp)

    @cached_property
    def linter(self):
        scan = self.run_code_scan()
        return TaskLinter(
            self.templates,
            self.clock,
            released_skills=self.skill_versions.released_versions,
            code_scan_required=scan.configured(),
            gate_policy=scan.policy,
        )

    def run_code_scan(self):
        return RunCodeScan(
            self.repo,
            SubprocessShellRunner(),
            SarifFileReader(),
            SonarQubeGateway,
            FileCodeScanStore(self.repo),
            self.scaffold(),
            self.config.redactor,
            self.events,
            self.clock,
            self.config.code_analysis,
            self.env,
        )

    # ---------------------------------------------------------- use cases
    def init_repository(self):
        from ..infrastructure.project_scanner import FileProjectScanner

        return InitRepository(
            FileWorkspace(self.config),
            self.agents,
            self.templates,
            PackagedProjectFiles(),
            FileProjectScanner(self.config.root),
            self.clock.now()[:10],
        )

    def agents_status(self):
        return AgentsStatus(self.agents, self.vcs)

    def set_agents_block(self):
        return SetAgentsBlock(self.agents)

    def create_task(self):
        return CreateTask(
            self.repo, self.templates, self.events, self.vcs, self.clock, self.config.flow_policy, self.sprints()
        )

    def scaffold(self):
        return ScaffoldArtifact(self.repo, self.templates)

    def lint(self):
        return LintTasks(self.repo, self.linter, self.agents)

    def approve(self):
        return ApproveArtifact(
            self.repo, self.linter, self.vcs, self.snapshots, self.events, self.clock, self.config.flow_policy.approval
        )

    def decide(self):
        return Decide(self.repo, self.vcs, self.events, self.clock)

    @cached_property
    def studio_projection(self):
        from ..infrastructure.studio_projection import StudioProjectionStore

        return StudioProjectionStore(self.config.orch_dir / "orch.db", self.env)

    def studio_queries(self):
        from ..application.use_cases.studio import StudioQueries

        return StudioQueries(
            self.repo,
            self.describe_gate(),
            self.workflow_status(),
            self.list_questions(),
            self.rollout(),
            self.events,
            self.journal,
            None,
            None,
        )

    def sync_studio_projection(self):
        from ..application.use_cases.projection import SyncStudioProjection

        return SyncStudioProjection(self)

    def rebuild_studio_projection(self):
        from ..application.use_cases.projection import RebuildStudioProjection

        return RebuildStudioProjection(self)

    def studio(self):
        from ..application.use_cases.studio import StudioQueries

        sync = lambda: self.sync_studio_projection().execute()
        return StudioQueries(
            self.repo,
            self.describe_gate(),
            self.workflow_status(),
            self.list_questions(),
            self.rollout(),
            self.events,
            self.journal,
            self.studio_projection,
            sync,
        )

    def rollout(self):
        from ..application.use_cases.rollout import RecordRollout

        return RecordRollout(self.repo, self.vcs, self.events, self.clock)

    def describe_gate(self):
        return DescribeGate(self.run_workflow(), self.repo, self.approve(), self.list_questions())

    def list_questions(self):
        return ListQuestions(self.repo)

    def answer_question(self):
        return AnswerQuestion(self.repo, self.vcs, self.events, self.clock)

    def reopen_question(self):
        return ReopenQuestion(self.repo, self.events, self.vcs, self.clock)

    def reject(self):
        return RejectArtifact(self.repo, self.vcs, self.events, self.clock)

    def record_skill_run(self):
        return RecordSkillRun(self.repo, self.events, self.snapshots, self.clock, self.skill_versions.released)

    def verify(self):
        return VerifyStep(self.repo, SubprocessRunner(), self.config.redactor, self.events, self.clock)

    def run_test_suite(self):
        return RunTestSuite(
            self.repo,
            SubprocessShellRunner(),
            HttpHealthProbe(),
            JUnitXmlReader(),
            FileTestRunStore(self.repo),
            self.config.redactor,
            self.events,
            self.clock,
            self.config.test_suites,
        )

    @cached_property
    def journal(self):
        return JsonlWorkflowJournal(self.repo, self.clock, self.stamp)

    @cached_property
    def workflow_lock(self):
        return FileWorkflowLock(self.repo)

    def knowledge(self):
        from ..infrastructure.knowledge import FileKnowledgeBase

        return FileKnowledgeBase(self.config.root, self.clock)

    def rag(self):
        from ..infrastructure.rag import RagService

        return RagService(self.config.root)

    def secrets(self):
        from ..infrastructure.secrets import SecretStore
        from ..infrastructure.workspace import config_home

        return SecretStore(config_home(dict(self.env)), self.env)

    def mcp(self):
        from ..infrastructure.mcp import McpRegistry
        from ..infrastructure.workspace import config_home

        shared = config_home(dict(self.env)) / ".orch" / "cache" / "mcp"
        return McpRegistry(self.config.root, dict(self.env), self.clock, self.secrets(), shared=shared,
                           oauth=self.oauth())  # fmt: skip

    def oauth(self):
        from ..infrastructure.mcp_oauth import OAuthClient, OAuthStore
        from ..infrastructure.workspace import config_home

        return OAuthClient(OAuthStore(config_home(dict(self.env)), self.env), self.env)

    def agent_runner(self):
        agent = self.config.orchestrator["agent"]
        self.secrets().load_into(self.env)  # the MCP servers' ${ORCH_MCP_...} come from the keychain
        mcp_allowed, mcp_denied = self.mcp().agent_permissions()
        return CommandAgentRunner(
            list(agent["command"]),
            int(agent["timeout"]),
            dict(agent.get("env") or {}),
            agent.get("max_turns"),
            [*(agent.get("allowed_tools") or []), *mcp_allowed],
            self.config.root / ".orch" / "cache" / "live",
            dict(agent.get("model_ids") or {}),
            mcp_denied,
        )

    def notifier(self):
        url = self.env.get(self.config.orchestrator.get("notify_webhook_env") or "")
        return WebhookNotifier(url) if url else ConsoleNotifier()

    def run_workflow(self):
        o = self.config.orchestrator
        return RunWorkflow(
            self.repo,
            self.journal,
            self.workflow_lock,
            self.agent_runner(),
            self.linter,
            self.scaffold(),
            self.run_test_suite(),
            self.record_skill_run(),
            self.events,
            self.notifier(),
            self.clock,
            TimeSleeper(),
            self.config.orchestration_policy,
            tuple(self.config.test_suites),
            tuple(float(x) for x in o.get("backoff_seconds") or ()),
            self.run_code_scan(),
            self.model_policy,
            WriteEngineReport(self.repo, self.scaffold(), self.trace(), self.clock, self.journal, self.events),
            self.vcs,
        )

    def sessions(self):
        from ..application.use_cases.sessions import SessionChat
        from ..infrastructure.live_feed import history as live_history
        from ..infrastructure.sessions import FileSessionStore

        root = self.config.root
        turn = lambda session: [i for i in live_history(root, session, 2000) if i.get("event") not in ("start",)]
        return SessionChat(
            FileSessionStore(root),
            self.agent_runner(),
            self.repo,
            self.vcs,
            self.events,
            self.clock,
            root,
            turn,
            self.model_policy.agent_id(self.model_policy.choose("session", "session").model),
        )

    def commit_changes(self):
        from ..application.use_cases.commits import CommitChanges

        return CommitChanges(self.repo, self.vcs, self.events, self.clock)

    def workflow_status(self):
        return WorkflowStatusQuery(self.repo, self.journal, self.workflow_lock)

    def control_workflow(self):
        return ControlWorkflow(self.repo, self.journal, self.workflow_lock, self.clock)

    def next_action(self):
        return NextAction(self.repo, self.linter)

    def trace(self):
        return BuildTrace(self.repo, self.vcs, self.clock)

    def rebuild_index(self):
        from ..infrastructure.developers import JsonTeamFile

        return RebuildIndex(
            self.repo,
            self.events,
            self.vcs,
            self.eval_store,
            self.metrics,
            self.journal,
            self.skill_versions,
            self.sprint_store(),
            JsonTeamFile(self.config.orch_dir),
        )

    def report(self):
        return BuildReport(self.rebuild_index(), self.metrics)

    def merge_request_check(self, token_env: str):
        gateway = GitLabMergeRequestGateway(self.env, token_env)
        return CheckMergeRequestApprovals(gateway, self.config.flow_policy.approval)

    @property
    def grants(self):
        cache = self.__dict__
        if "_grants" not in cache:
            from ..infrastructure.grants import FileGrantStore

            cache["_grants"] = FileGrantStore(self.config.root)
        return cache["_grants"]

    @property
    def agent_session(self) -> bool:
        """An agent drives this process: the orchestrator (ORCH_AGENT) or a Claude Code session (CLAUDECODE)."""
        return bool(self.env.get("ORCH_AGENT") or self.env.get("CLAUDECODE"))

    def issue_tracker(self):
        return build_tracker(self.config.tracker, self.env)

    def sync_issue(self):
        cfg = self.config.tracker
        return SyncIssue(
            self.repo,
            self.issue_tracker(),
            cfg.get("status_by_stage", {}),
            self.events,
            self.clock,
            cfg["card_pattern"],
            self.journal,
        )

    def card_info(self, card: str) -> dict:
        cache = self.__dict__.setdefault("_card_info", {})
        if card not in cache:
            cfg = self.config.tracker
            try:
                tracker = self.issue_tracker()
            except Exception:
                tracker = None
            cache[card] = DescribeCard(tracker, cfg.get("type_by_kind", {}), cfg["card_pattern"]).execute(card)
        return cache[card]

    def compare_eval(self):
        return CompareWithReference(MarkdownParser(), self.templates, self.eval_store, self.clock)

    def summarize_evals(self):
        return SummarizeEvals(self.eval_store)
