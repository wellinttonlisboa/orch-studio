"""Automatic gates: lint and step verification with evidence."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from ...domain.enums import ArtifactKind
from ...domain.identifiers import TraceId
from ...domain.lint import LintContext, Linter, LintReport
from ...domain.security import Redactor
from ...domain.task import Task
from ..errors import FlowError
from ..ports import AgentsGuide, Clock, CommandRunner, EventLog, TaskRepository, TemplateCatalog


class TaskLinter:
    """Runs the domain linter with the template headings and the current time."""

    def __init__(
        self,
        templates: TemplateCatalog,
        clock: Clock,
        linter: Linter | None = None,
        released_skills=None,
        code_scan_required: bool = False,
        gate_policy=None,
    ):
        self._templates, self._clock, self._linter = templates, clock, linter or Linter()
        self._released = released_skills or (lambda: {})
        self._scan_required, self._gate_policy = code_scan_required, gate_policy

    def lint(self, task: Task, strict_for: set[ArtifactKind] | None = None, strict_all: bool = False) -> LintReport:
        ctx = LintContext(
            task=task,
            headings=self._templates.headings(),
            now=self._clock.now(),
            strict_for=frozenset(strict_for or ()),
            strict_all=strict_all,
            released_skills=self._released(),
            code_scan_required=self._scan_required,
            gate_policy=self._gate_policy,
        )
        return self._linter.run(ctx)


@dataclass
class LintOutcome:
    repository_warnings: list[str]
    reports: dict[str, LintReport]

    @property
    def ok(self) -> bool:
        return all(r.ok for r in self.reports.values())


class LintTasks:
    def __init__(self, repo: TaskRepository, linter: TaskLinter, agents: AgentsGuide):
        self._repo, self._linter, self._agents = repo, linter, agents

    def execute(self, card: str | None, strict: bool) -> LintOutcome:
        cards = [card] if card else self._repo.cards()
        return LintOutcome(
            repository_warnings=self._repository_warnings(),
            reports={c: self._linter.lint(self._repo.load(c), strict_all=strict) for c in cards},
        )

    def _repository_warnings(self) -> list[str]:
        if not self._agents.exists():
            return ["WARN   AGENTS.md: missing; run the init skill"]
        empty = self._agents.empty_blocks()
        return [f"WARN   AGENTS.md: empty blocks ({', '.join(empty)}); run the init skill"] if empty else []


@dataclass
class VerifyOutcome:
    exit_code: int
    evidence: Path
    redactions: int
    attempts: int | None
    blocked: bool


class VerifyStep:
    """Runs the verification command of a step and stores sanitized evidence."""

    def __init__(self, repo: TaskRepository, runner: CommandRunner, redactor: Redactor, events: EventLog, clock: Clock):
        self._repo, self._runner, self._redactor = repo, runner, redactor
        self._events, self._clock = events, clock

    def execute(self, card: str, step_ref: str, command: list[str]) -> VerifyOutcome:
        task = self._repo.load(card)
        step = str(TraceId.parse(step_ref))
        if step not in task.steps():
            raise FlowError(f"{step} does not exist in tasks.md")
        if not command:
            raise FlowError("provide the command after --")
        started = self._clock.now()
        result = self._runner.run(command, self._repo.repo_root(card))
        stdout, n_out = self._redactor.sanitize(result.stdout)
        stderr, n_err = self._redactor.sanitize(result.stderr)
        shown_command, n_cmd = self._redactor.redact(" ".join(command))
        redactions = n_out + n_err + n_cmd
        evidence = self._repo.write_evidence(
            card,
            step,
            (
                f"step: {step}\ncommand: {shown_command}\nstarted_at: {started}\nended_at: {self._clock.now()}\n"
                f"exit_code: {result.exit_code}\nredactions: {redactions}\n--- stdout\n{stdout}\n--- stderr\n{stderr}"
            ),
        )
        attempts, blocked = self._count_attempt(task, step, result.exit_code)
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "verify",
                "step": step,
                "outcome": "ok" if result.exit_code == 0 else "failed",
                "attempts": attempts,
                "redactions": redactions,
            },
        )
        return VerifyOutcome(result.exit_code, evidence, redactions, attempts, blocked)

    def _count_attempt(self, task: Task, step: str, exit_code: int) -> tuple[int | None, bool]:
        prompt = task.prompt_for(step)
        if not prompt:
            return None, False
        attempts = int(prompt.get("attempts") or 0) + 1
        updates = {"attempts": attempts}
        blocked = exit_code != 0 and attempts >= task.policy.max_build_attempts
        if blocked:
            updates["status"] = "blocked"
        self._repo.update_frontmatter(task.card, str(TraceId.parse(prompt.get("id") or prompt.name)), updates)
        return attempts, blocked
