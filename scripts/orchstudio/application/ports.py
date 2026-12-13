"""Ports: what the use cases need from the outside world. Infrastructure provides the adapters."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from ..domain.document import Document
from ..domain.task import Task
from ..domain.testing import ExecutedTest, SuiteRun


class Clock(Protocol):
    def now(self) -> str: ...


class TaskRepository(Protocol):
    def exists(self, card: str) -> bool: ...
    def load(self, card: str) -> Task: ...
    def cards(self) -> list[str]: ...
    def create(self, card: str) -> Path: ...
    def file_path(self, card: str, filename: str) -> Path: ...
    def target_path(self, card: str, target: str) -> Path: ...
    def write(self, card: str, filename: str, text: str) -> Path: ...
    def read(self, card: str, target: str) -> str: ...
    def text(self, card: str, filename: str) -> str | None: ...
    def has(self, card: str, filename: str) -> bool: ...
    def target_file(self, card: str, target: str) -> str: ...
    def update_frontmatter(self, card: str, target: str, updates: dict) -> None: ...
    def write_evidence(self, card: str, step: str, text: str) -> Path: ...
    def repo_root(self, card: str) -> Path: ...
    def record_rollout(self, card: str, record: dict) -> None: ...


class TemplateCatalog(Protocol):
    def render(self, name: str, values: dict) -> str: ...
    def headings(self) -> dict[str, list[str]]: ...
    def text(self, name: str) -> str: ...
    def exists(self, name: str) -> bool: ...


class DocumentParser(Protocol):
    def parse_file(self, path: Path) -> Document: ...
    def body_without_comments(self, path: Path) -> str: ...


class EventLog(Protocol):
    def append(self, card: str, event: dict) -> None: ...
    def read(self, card: str) -> list[dict]: ...


class SnapshotStore(Protocol):
    def save(self, card: str, target: str, text: str) -> None: ...
    def load(self, card: str, target: str) -> str | None: ...


@dataclass(frozen=True)
class Commit:
    sha: str
    date: str
    subject: str
    steps: tuple[str, ...]


class VersionControl(Protocol):
    def is_repository(self) -> bool: ...
    def user_name(self) -> str: ...
    def user_email(self) -> str: ...
    def set_user(self, name: str, email: str, everywhere: bool) -> None: ...  # git config [--global]
    def head(self) -> str: ...
    def branch(self) -> str: ...
    def commits(self, keys: list[str], cwd: Path) -> list[Commit]: ...
    def changed_files(self, since: str) -> list[str]: ...
    def uncommitted(self) -> list[str]: ...  # paths with changes not committed yet, untracked included
    def commit_all(self, message: str) -> str: ...  # stages everything and commits; the short sha, or "" if nothing


@dataclass(frozen=True)
class CommandResult:
    exit_code: int
    stdout: str
    stderr: str


class CommandRunner(Protocol):
    def run(self, command: list[str], cwd: Path) -> CommandResult: ...


class Workspace(Protocol):
    def prepare(self) -> list[str]: ...
    @property
    def root(self) -> Path: ...


class ProjectFilesInstaller(Protocol):
    def install(self, repo_root: Path, update: bool) -> tuple[list[str], list[str]]: ...
    def unreleased(self) -> list[str]: ...
    def original(self, target: str, repo_root: Path | None = None) -> str | None: ...


class ProjectScanner(Protocol):
    def scan(self): ...


class AgentsGuide(Protocol):
    def sync(self, flow_text: str, link_claude: bool) -> list[str]: ...
    def exists(self) -> bool: ...
    def empty_blocks(self) -> list[str]: ...
    def blocks_status(self) -> dict[str, bool]: ...
    def last_commit(self) -> str | None: ...
    def last_update(self) -> str: ...
    def set_block(self, name: str, content: str) -> None: ...
    def prefill_block(self, name: str, content: str) -> bool: ...


class MetricsStore(Protocol):
    def rebuild(self, snapshot: IndexSnapshot) -> None: ...
    def report(self, task_id: str | None) -> dict: ...


@dataclass
class IndexSnapshot:
    tasks: list[Task]
    events: dict[str, list[dict]]
    commits: dict[str, list[Commit]]
    evals: list[dict]
    workflows: dict[str, list[dict]] = field(default_factory=dict)
    skills: dict = field(default_factory=dict)
    sprints: list = field(default_factory=list)  # domain.sprints.Sprint
    team: dict = field(default_factory=dict)  # {"users": {...}, "clients": {...}} of .orch/team.json


class MergeRequestGateway(Protocol):
    def approvers(self) -> list[dict]: ...


class IssueTracker(Protocol):
    """The project management tool where the cards live (Redmine, GitLab Issues, Jira...)."""

    def update(self, issue_id: str, notes: str, status, attachments: list[Path]) -> None: ...

    def card(self, issue_id: str) -> dict:
        """{"subject": ..., "kind": ...} of the card; raises on network or permission errors."""
        ...


class EvalStore(Protocol):
    def append(self, result: dict) -> None: ...
    def all(self) -> list[dict]: ...


class ShellRunner(Protocol):
    """Runs a shell command line (used by test suites: docker compose, mvn, npx...)."""

    def run(self, command: str, cwd: Path, timeout: int, env: dict | None = None) -> CommandResult: ...


class HealthProbe(Protocol):
    def wait(self, url: str, timeout: int) -> bool: ...


class TestReportReader(Protocol):
    """Reads machine reports (JUnit XML) written by test runners."""

    __test__ = False

    def mark(self) -> float: ...
    def read(self, patterns: list[str], cwd: Path, newer_than: float) -> list[ExecutedTest]: ...


class TestRunStore(Protocol):
    __test__ = False

    def save(self, card: str, run: SuiteRun) -> Path: ...
    def upsert_results(self, card: str, rows: dict[str, list[str]]) -> bool: ...


@dataclass(frozen=True)
class AgentRequest:
    card: str
    skill: str
    prompt: str
    cwd: Path
    mode: str | None = None
    step: str | None = None
    artifact: str | None = None
    model: str = ""  # "" = the agent's default (see domain/models.py)
    resume: str | None = None  # an agent session to continue (a chat), when the agent supports it


@dataclass(frozen=True)
class AgentResult:
    exit_code: int
    output: str
    cost: float | None = None
    tokens_in: int | None = None
    tokens_out: int | None = None
    transient: bool = False  # timeout, rate limit, overload: worth retrying as is
    cache_read: int | None = None
    cache_write: int | None = None
    # What each model actually used, as the agent reported it: {model id: {cost, tokens_in, tokens_out,
    # cache_read, cache_write}}. Claude Code also calls small models on its own, so there can be more than one.
    models: dict = field(default_factory=dict)
    session_id: str = ""  # the agent's own session, to continue it in the next turn of a chat

    @property
    def ok(self) -> bool:
        return self.exit_code == 0


class AgentRunner(Protocol):
    """Runs a skill with a coding agent in a fresh, non-interactive session."""

    def run(self, request: AgentRequest) -> AgentResult: ...


class WorkflowJournal(Protocol):
    """Append-only log of the workflow of one task; replaying it rebuilds the state."""

    def append(self, card: str, event: dict) -> dict: ...
    def read(self, card: str) -> list[dict]: ...


class WorkflowLock(Protocol):
    def acquire(self, card: str, owner: str, lease_seconds: int) -> bool: ...
    def renew(self, card: str, owner: str, lease_seconds: int) -> None: ...
    def release(self, card: str, owner: str) -> None: ...
    def force_release(self, card: str) -> bool: ...
    def holder(self, card: str) -> dict | None: ...


class Notifier(Protocol):
    def notify(self, card: str, status: str, message: str, command: str | None = None) -> None: ...


class Sleeper(Protocol):
    def sleep(self, seconds: float) -> None: ...
