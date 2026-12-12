"""The orchestrator: a durable reconciliation loop that drives a task from its current state to the next human gate.

Each turn observes the task and the journal, asks the Planner for a decision, and runs the activities it returns
(agents with skills, scaffolds, test suites). Every step is journaled, so a run that stops for any reason
(crash, timeout, Ctrl+C, a developer to wait for) resumes where it left off with `orch run <card>` again.
"""

from __future__ import annotations

import os
import re
import socket
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from ...domain import vocabulary as voc
from ...domain.enums import ArtifactKind
from ...domain.flows import artifact_kind, location
from ...domain.models import ModelPolicy
from ...domain.orchestration import (
    Activity,
    ActivityKind,
    Decision,
    OrchestrationPolicy,
    Planner,
    WorkflowStatus,
    history_from,
)
from ..errors import FlowError
from ..ports import (
    AgentRequest,
    AgentRunner,
    Clock,
    EventLog,
    Notifier,
    Sleeper,
    TaskRepository,
    WorkflowJournal,
    WorkflowLock,
)
from .quality import TaskLinter
from .tasks import ScaffoldArtifact
from .telemetry import RecordSkillRun
from .testing import RunTestSuite

LEASE_SECONDS = 3600
_SHELL_NOT_FOUND = re.compile(
    r"^(/bin/)?(ba|z)?sh(: line \d+)?: .*(No such file or directory|command not found)|"
    r"is not recognized as an internal or external command"
)


def _missing_command(evidence) -> str:
    """The shell's own message that a configured command or folder does not exist (exit 127, 'cd: x: No such
    file...'), or ''. Test output that merely mentions a missing file does not count."""
    try:
        text = evidence.read_text(encoding="utf-8", errors="replace")
    except (OSError, AttributeError):
        return ""
    for line in text.splitlines():
        if _SHELL_NOT_FOUND.search(line.strip()):
            return line.strip()
    return ""


@dataclass
class ActivityOutcome:
    activity: Activity
    ok: bool
    error: str = ""
    cost: float = 0.0
    tokens_in: int = 0
    tokens_out: int = 0
    repairs: int = 0
    transient: bool = False
    fatal: bool = False  # retrying cannot help (a command or folder of the configuration does not exist)
    model: str = ""  # the model the engine asked for ("" = the agent's default)
    model_rule: str = ""  # the rule that chose it (domain/models.py)
    models: dict = field(default_factory=dict)  # what each model used, as the agent reported it
    cache_read: int = 0
    cache_write: int = 0


@dataclass
class RunOutcome:
    run_id: str
    status: WorkflowStatus
    stage: str
    message: str = ""
    command: str | None = None
    gate: str | None = None
    executed: list[ActivityOutcome] = field(default_factory=list)
    planned: list[Activity] = field(default_factory=list)
    cost: float = 0.0


@dataclass(frozen=True)
class RunOptions:
    until: str | None = None  # stop before this stage starts
    dry_run: bool = False
    trigger: str = "cli"
    model: str | None = None  # a developer's model for this run only (orch run --model); None: the settings


def work_changes(paths: list[str]) -> list[str]:
    """What a developer reviews before a commit: the project's files, not the engine's own (journals, cache)."""
    return [p for p in paths if "/.state/" not in f"/{p}" and not p.startswith(".orch/")]


def commit_scope(activity: Activity) -> str:
    """What a build round changed, as the commit names it: the task, or the findings and defects it fixed."""
    if activity.step:
        return activity.step
    fixed = activity.key.split(":", 2)[2] if activity.key.count(":") >= 2 else ""
    return fixed or (activity.mode or "changes")


class RunWorkflow:
    def __init__(
        self,
        repo: TaskRepository,
        journal: WorkflowJournal,
        lock: WorkflowLock,
        agent: AgentRunner,
        linter: TaskLinter,
        scaffold: ScaffoldArtifact,
        tests: RunTestSuite,
        skill_events: RecordSkillRun,
        events: EventLog,
        notifier: Notifier,
        clock: Clock,
        sleeper: Sleeper,
        policy: OrchestrationPolicy,
        suites: tuple[str, ...],
        backoff: tuple[float, ...] = (10, 60, 300),
        code_scanner=None,
        models: ModelPolicy = ModelPolicy(),
        reports=None,
        vcs=None,
    ):
        self._repo, self._journal, self._lock, self._agent = repo, journal, lock, agent
        self._linter, self._scaffold, self._tests, self._skill_events = linter, scaffold, tests, skill_events
        self._events, self._notifier, self._clock, self._sleeper = events, notifier, clock, sleeper
        self._policy, self._planner, self._backoff = policy, Planner(policy, suites), backoff
        self._code_scanner, self._models, self._reports = code_scanner, models, reports
        self._vcs = vcs

    # ------------------------------------------------------------------ entry point
    def execute(self, card: str, options: RunOptions = RunOptions(), progress=None) -> RunOutcome:
        self._progress = progress or (lambda message: None)
        self._repo.load(card)  # fails fast for an unknown card
        run_id = uuid.uuid4().hex[:12]
        if options.dry_run:
            return self._plan_only(card, run_id, options)
        owner = f"{socket.gethostname()}:{os.getpid()}:{run_id}"
        if not self._lock.acquire(card, owner, LEASE_SECONDS):
            holder = self._lock.holder(card) or {}
            raise FlowError(
                f"card {card} is already being orchestrated by {holder.get('owner', 'another run')}; "
                f"if that run is gone: orch workflow unlock {card}"
            )
        try:
            self._journal.append(
                card,
                {
                    "type": "workflow_started",
                    "run": run_id,
                    "trigger": options.trigger,
                    "until": options.until,
                    "model": options.model,
                },
            )
            if options.model and hasattr(self._models, "for_run"):
                self._models = self._models.for_run(options.model)
            return self._loop(card, run_id, options, owner)
        except KeyboardInterrupt:
            self._journal.append(card, {"type": "workflow_interrupted", "run": run_id})
            raise
        finally:
            self._lock.release(card, owner)

    def _plan_only(self, card: str, run_id: str, options: RunOptions) -> RunOutcome:
        decision = self._decide(card, options)
        return self._outcome_for(decision, run_id, planned=list(decision.activities))

    # ------------------------------------------------------------------ loop
    def _loop(self, card: str, run_id: str, options: RunOptions, owner: str) -> RunOutcome:
        executed: list[ActivityOutcome] = []
        for _ in range(self._policy.max_iterations):
            self._lock.renew(card, owner, LEASE_SECONDS)
            if self._cancel_requested(card, run_id):
                return self._finish(
                    card,
                    run_id,
                    RunOutcome(run_id, WorkflowStatus.CANCELLED, self._stage(card), "cancelled by a developer"),
                    executed,
                )
            spent = self._spent(card)
            if self._policy.budget_usd is not None and spent >= self._policy.budget_usd:
                return self._finish(
                    card,
                    run_id,
                    RunOutcome(
                        run_id,
                        WorkflowStatus.BLOCKED,
                        self._stage(card),
                        f"budget of {self._policy.budget_usd:.2f} USD reached ({spent:.2f} spent)",
                    ),
                    executed,
                )
            decision = self._decide(card, options)
            self._journal.append(
                card,
                {
                    "type": "decision",
                    "run": run_id,
                    "stage": decision.stage,
                    "activities": [a.key for a in decision.activities],
                    "gate": decision.gate.gate if decision.gate else None,
                    "blocked": decision.blocked,
                },
            )
            if options.until and decision.stage == options.until:
                return self._finish(
                    card,
                    run_id,
                    RunOutcome(
                        run_id,
                        WorkflowStatus.WAITING,
                        decision.stage,
                        f"stopped before stage '{options.until}' as asked",
                        gate="until",
                    ),
                    executed,
                )
            if not decision.activities:
                return self._finish(card, run_id, self._outcome_for(decision, run_id), executed)
            batch = self._batch(decision.activities)
            outcomes = self._run_batch(card, run_id, batch)
            executed.extend(outcomes)
            fatal = [o for o in outcomes if o.fatal]
            if fatal:
                return self._finish(
                    card,
                    run_id,
                    RunOutcome(
                        run_id,
                        WorkflowStatus.BLOCKED,
                        self._stage(card),
                        f"{fatal[0].activity.key} cannot run in this repository: {fatal[0].error}. Fix the configuration "
                        f"in .orch/config.json (or add 'requires' to skip what this stack does not have), then retry",
                    ),
                    executed,
                )
        return self._finish(
            card,
            run_id,
            RunOutcome(
                run_id,
                WorkflowStatus.BLOCKED,
                self._stage(card),
                f"no end reached after {self._policy.max_iterations} turns; check the journal for a loop",
            ),
            executed,
        )

    def decision(self, card: str) -> Decision:
        """What the planner decides now, without running anything."""
        return self._decide(card, RunOptions(dry_run=True))

    def _decide(self, card: str, options: RunOptions) -> Decision:
        task = self._repo.load(card)
        history = history_from(self._journal.read(card), self._events.read(card))
        return self._planner.decide(task, history)

    def _batch(self, activities: tuple[Activity, ...]) -> list[Activity]:
        parallel = [a for a in activities if a.parallel]
        if len(parallel) == len(activities):
            return parallel[: max(1, self._policy.max_parallel)]
        return [activities[0]]

    def _run_batch(self, card: str, run_id: str, batch: list[Activity]) -> list[ActivityOutcome]:
        if len(batch) == 1:
            return [self._run_activity(card, run_id, batch[0])]
        with ThreadPoolExecutor(max_workers=len(batch)) as pool:
            return list(pool.map(lambda a: self._run_activity(card, run_id, a), batch))

    # ------------------------------------------------------------------ one activity
    def _run_activity(self, card: str, run_id: str, activity: Activity) -> ActivityOutcome:
        history = history_from(self._journal.read(card), [])
        attempt = history.failures.get(activity.key, 0) + 1
        if attempt > 1:
            self._sleeper.sleep(self._backoff[min(attempt - 2, len(self._backoff) - 1)] if self._backoff else 0)
        span = uuid.uuid4().hex[:16]
        started = self._clock.now()
        choice = self._models.choose(activity.key, activity.skill) if activity.kind is ActivityKind.SKILL else None
        model = f" [{choice.model or 'agent default'}]" if choice else ""
        self._progress(f"-> {activity.describe()}{model}" + (f" (attempt {attempt})" if attempt > 1 else ""))
        self._journal.append(
            card,
            {
                "type": "activity_started",
                "run": run_id,
                "key": activity.key,
                "span": span,
                "kind": activity.kind.value,
                "skill": activity.skill,
                "mode": activity.mode,
                "step": activity.step,
                "suite": activity.suite,
                "attempt": attempt,
            },
        )
        try:
            outcome = {
                ActivityKind.SKILL: self._skill,
                ActivityKind.SCAFFOLD: self._scaffold_activity,
                ActivityKind.REPORT: self._report_activity,
                ActivityKind.TEST_RUN: self._test_run,
                ActivityKind.CODE_SCAN: self._code_scan,
            }[activity.kind](card, activity)
        except FlowError as error:
            outcome = ActivityOutcome(activity, ok=False, error=str(error))
        except Exception as error:  # an adapter crashed: journaled as a failure, the workflow survives
            outcome = ActivityOutcome(activity, ok=False, error=f"{type(error).__name__}: {error}", transient=True)
        self._journal.append(
            card,
            {
                "type": "activity_completed",
                "run": run_id,
                "key": activity.key,
                "span": span,
                "ok": outcome.ok,
                "started_at": started,
                "kind": activity.kind.value,
                "skill": activity.skill,
                "step": activity.step,
                "suite": activity.suite,
                "attempt": attempt,
                "error": outcome.error[:2000],
                "cost": outcome.cost,
                "tokens_in": outcome.tokens_in,
                "tokens_out": outcome.tokens_out,
                "repairs": outcome.repairs,
                "cache_read": outcome.cache_read,
                "cache_write": outcome.cache_write,
                "model": outcome.model if activity.kind is ActivityKind.SKILL else None,
                "model_rule": outcome.model_rule or None,
                "models": outcome.models or None,
                "transient": outcome.transient,
                "handles_rejection": activity.handles_rejection,
            },
        )
        if (
            outcome.ok
            and activity.skill == "implement"
            and self._vcs is not None
            and work_changes(self._vcs.uncommitted())
        ):
            # The build leaves its changes in the working tree: a developer reads them and commits (orch commit).
            self._events.append(
                card,
                {
                    "ts": self._clock.now(),
                    "type": "commit_pending",
                    "scope": commit_scope(activity),
                    "activity": activity.key,
                },
            )
        mark = "ok" if outcome.ok else "FAILED"
        extra = f", {outcome.repairs} repair round(s)" if outcome.repairs else ""
        cost = f", {outcome.cost:.2f} USD" if outcome.cost else ""
        self._progress(
            f"   {mark}: {activity.key}{extra}{cost}" + (f" - {outcome.error[:300]}" if not outcome.ok else "")
        )
        return outcome

    def _skill(self, card: str, activity: Activity) -> ActivityOutcome:
        choice = self._models.choose(activity.key, activity.skill)
        outcome = ActivityOutcome(activity, ok=False, model=choice.model, model_rule=choice.rule)
        artifact = activity.artifact if activity.artifact and artifact_kind(activity.artifact) else None
        self._skill_events.execute(
            card, activity.skill, "start", artifact=None, step=activity.step, note=f"orchestrator {activity.key}"
        )
        feedback = list(activity.feedback)
        seen = len(self._events.read(card))
        for round_number in range(self._policy.max_repairs + 1):
            result = self._agent.run(
                AgentRequest(
                    card=card,
                    skill=activity.skill,
                    prompt=self._prompt(activity, card, feedback),
                    cwd=self._repo.repo_root(card),
                    mode=activity.mode,
                    step=activity.step,
                    artifact=activity.artifact,
                    model=choice.model,
                )
            )
            outcome.cost += result.cost or 0.0
            outcome.tokens_in += result.tokens_in or 0
            outcome.tokens_out += result.tokens_out or 0
            outcome.cache_read += result.cache_read or 0
            outcome.cache_write += result.cache_write or 0
            for name, used in (result.models or {}).items():
                total = outcome.models.setdefault(
                    name, {"cost": 0.0, "tokens_in": 0, "tokens_out": 0, "cache_read": 0, "cache_write": 0}
                )
                for k in total:
                    total[k] += used.get(k) or 0
            if not result.ok:
                outcome.error, outcome.transient = (
                    f"agent exit {result.exit_code}: {result.output[-500:]}",
                    result.transient,
                )
                break
            needs_developer = self._needs_developer(card, activity, seen)
            if needs_developer:
                outcome.error, outcome.fatal = f"the skill needs a developer: {needs_developer}", True
                break
            errors = self._check(card, activity)
            if not errors:
                outcome.ok, outcome.error = True, ""
                break
            outcome.error, outcome.repairs = "; ".join(errors)[:2000], round_number + 1
            feedback = [voc.AGENT_REPAIR] + errors
        produced = artifact if artifact and self._repo.has(card, f"{artifact}.md") else None
        self._skill_events.execute(
            card,
            activity.skill,
            "end",
            artifact=produced if outcome.ok else None,
            step=activity.step,
            outcome="ok" if outcome.ok else ("blocked" if outcome.fatal else "failed"),
            tokens_in=outcome.tokens_in or None,
            tokens_out=outcome.tokens_out or None,
            cost=outcome.cost or None,
        )
        return outcome

    def _needs_developer(self, card: str, activity: Activity, since: int) -> str:
        """The note of a skill that ended with outcome "blocked" in this activity: something it cannot do (the flow's
        configuration, a decision, an environment problem). Retrying or another fix round would not change it."""
        for event in self._events.read(card)[since:]:
            if (
                event.get("type") == "skill"
                and event.get("skill") == activity.skill
                and event.get("phase") == "end"
                and event.get("outcome") == "blocked"
            ):
                return str(event.get("note") or "no reason given")
        return ""

    def _check(self, card: str, activity: Activity) -> list[str]:
        task = self._repo.load(card)
        errors = list(self._linter.lint(task).errors)
        # Activities that run side by side only answer for their own files.
        if activity.parallel:
            kind = artifact_kind(activity.artifact) if activity.artifact else None
            scope = (
                "prompts/" if activity.skill == "prompt" else (location(kind) if kind else f"{activity.artifact}.md")
            )
            errors = [e for e in errors if f" {scope}" in e]
        if activity.skill == "implement" and activity.step:
            step = task.steps().get(activity.step)
            if step is None or not step.done:
                errors.append(f"{activity.step} is not done: run orch verify until it exits 0, then mark it done")
        if (
            activity.artifact
            and artifact_kind(activity.artifact)
            and task.doc(artifact_kind(activity.artifact)) is None
        ):
            errors.append(f"{activity.artifact}.md was not created; use orch scaffold")
        return errors

    def _scaffold_activity(self, card: str, activity: Activity) -> ActivityOutcome:
        self._scaffold.execute(card, activity.artifact)
        return ActivityOutcome(activity, ok=True)

    def _report_activity(self, card: str, activity: Activity) -> ActivityOutcome:
        if self._reports is None:
            return ActivityOutcome(activity, ok=False, error="the engine report writer is not configured", fatal=True)
        self._reports.execute(card, activity.artifact)
        return ActivityOutcome(activity, ok=True)

    def _test_run(self, card: str, activity: Activity) -> ActivityOutcome:
        result = self._tests.execute(card, activity.suite)
        missing = _missing_command(result.evidence)
        if missing:
            return ActivityOutcome(activity, ok=False, error=f"suite {activity.suite}: {missing}", fatal=True)
        if not result.run.environment_ok:
            return ActivityOutcome(
                activity, ok=False, error=f"environment of suite {activity.suite} did not come up", transient=True
            )
        if not result.run.tests:
            return ActivityOutcome(activity, ok=False, error=f"suite {activity.suite} produced no JUnit report")
        # Failing tests are a result, not an activity failure: the planner sends them to build.
        return ActivityOutcome(activity, ok=True)

    def _code_scan(self, card: str, activity: Activity) -> ActivityOutcome:
        if self._code_scanner is None:
            return ActivityOutcome(activity, ok=False, error="code analysis is not configured")
        result = self._code_scanner.execute(card)
        broken = [f for f in result.failures if "no SARIF report" in f or "SonarQube API" in f]
        missing = _missing_command(result.evidence)
        if broken and missing:
            return ActivityOutcome(activity, ok=False, error=missing, fatal=True)
        if broken:
            return ActivityOutcome(activity, ok=False, error="; ".join(broken), transient=True)
        # Issues and a failing gate are a result: blocking issues are FINDING items the planner sends to build.
        return ActivityOutcome(activity, ok=True)

    @staticmethod
    def _prompt(activity: Activity, card: str, feedback: list[str]) -> str:
        details = "".join(
            voc.AGENT_DETAILS[name].format(value=getattr(activity, name))
            for name in ("mode", "step", "artifact")
            if getattr(activity, name)
        )
        prompt = voc.AGENT_PROMPT.format(skill=activity.skill, card=card, details=details)
        if feedback:
            prompt += voc.AGENT_FEEDBACK.format(items="\n".join(f"- {item}" for item in feedback))
        return prompt

    # ------------------------------------------------------------------ endings
    def _outcome_for(self, decision: Decision, run_id: str, planned: list[Activity] | None = None) -> RunOutcome:
        if decision.done:
            return RunOutcome(run_id, WorkflowStatus.DONE, decision.stage, "card complete", planned=planned or [])
        if decision.blocked:
            return RunOutcome(run_id, WorkflowStatus.BLOCKED, decision.stage, decision.blocked, planned=planned or [])
        if decision.gate:
            return RunOutcome(
                run_id,
                WorkflowStatus.WAITING,
                decision.stage,
                decision.gate.reason,
                decision.gate.command,
                decision.gate.gate,
                planned=planned or [],
            )
        return RunOutcome(
            run_id, WorkflowStatus.RUNNING, decision.stage, "next activities planned", planned=planned or []
        )

    def _finish(self, card: str, run_id: str, outcome: RunOutcome, executed: list[ActivityOutcome]) -> RunOutcome:
        outcome.executed = executed
        outcome.cost = sum(a.cost for a in executed)
        self._journal.append(
            card,
            {
                "type": "workflow_" + outcome.status.value,
                "run": run_id,
                "stage": outcome.stage,
                "message": outcome.message,
                "command": outcome.command,
                "gate": outcome.gate,
                "cost": outcome.cost,
            },
        )
        if outcome.status in (WorkflowStatus.WAITING, WorkflowStatus.BLOCKED, WorkflowStatus.DONE):
            self._notifier.notify(card, outcome.status.value, outcome.message, outcome.command)
        return outcome

    def _cancel_requested(self, card: str, run_id: str) -> bool:
        events = self._journal.read(card)
        started = next(
            (i for i, e in enumerate(events) if e.get("type") == "workflow_started" and e.get("run") == run_id), 0
        )
        return any(e.get("type") == "cancel_requested" for e in events[started:])

    def _spent(self, card: str) -> float:
        return sum(float(e.get("cost") or 0) for e in self._journal.read(card) if e.get("type") == "activity_completed")

    def _stage(self, card: str) -> str:
        return self._repo.load(card).stage()


@dataclass
class WorkflowView:
    card: str
    status: str
    stage: str
    message: str
    command: str | None
    running_by: str | None
    activities: list[dict]
    cost: float
    tokens_in: int
    tokens_out: int
    runs: int
    cache_read: int = 0
    cache_write: int = 0


class WorkflowStatusQuery:
    """Current status of the workflow of a task, rebuilt from the journal and the files."""

    def __init__(self, repo: TaskRepository, journal: WorkflowJournal, lock: WorkflowLock):
        self._repo, self._journal, self._lock = repo, journal, lock

    def execute(self, card: str) -> WorkflowView:
        task = self._repo.load(card)
        events = self._journal.read(card)
        last = next(
            (
                e
                for e in reversed(events)
                if str(e.get("type", "")).startswith("workflow_")
                and e.get("type") not in ("workflow_started", "workflow_reset")
            ),
            None,
        )
        holder = self._lock.holder(card)
        status = "running" if holder else (str(last["type"]).replace("workflow_", "") if last else "not started")
        completed = [e for e in events if e.get("type") == "activity_completed"]
        return WorkflowView(
            card=card,
            status=status,
            stage=task.stage(),
            message=str(last.get("message") or "") if last else "",
            command=last.get("command") if last else None,
            running_by=holder.get("owner") if holder else None,
            activities=completed,
            cost=sum(float(e.get("cost") or 0) for e in completed),
            tokens_in=sum(int(e.get("tokens_in") or 0) for e in completed),
            tokens_out=sum(int(e.get("tokens_out") or 0) for e in completed),
            runs=sum(1 for e in events if e.get("type") == "workflow_started"),
            cache_read=sum(int(e.get("cache_read") or 0) for e in completed),
            cache_write=sum(int(e.get("cache_write") or 0) for e in completed),
        )


class ControlWorkflow:
    """Human controls: cancel a running workflow, clear failures after fixing the cause, release a stale lock."""

    def __init__(self, repo: TaskRepository, journal: WorkflowJournal, lock: WorkflowLock, clock: Clock):
        self._repo, self._journal, self._lock, self._clock = repo, journal, lock, clock

    def cancel(self, card: str, actor: str) -> None:
        self._repo.load(card)
        self._journal.append(card, {"type": "cancel_requested", "actor": actor})

    def stopped(self, card: str, actor: str) -> None:
        """The run was killed in the middle of an activity: record it as cancelled and free the card at once,
        instead of leaving it 'running' until the lease expires."""
        self._repo.load(card)
        self._journal.append(
            card,
            {
                "type": "workflow_cancelled",
                "actor": actor,
                "message": "stopped by a developer in the middle of an activity",
            },
        )
        self._lock.force_release(card)

    def retry(self, card: str, actor: str) -> None:
        self._repo.load(card)
        self._journal.append(card, {"type": "workflow_reset", "actor": actor})

    def unlock(self, card: str) -> bool:
        self._repo.load(card)
        return self._lock.force_release(card)


@dataclass
class GateView:
    """What a task waits for and which decision a developer makes there; what /orch-run asks in the chat."""

    card: str
    stage: str
    status: str  # gate, blocked, ready (agents still have work), done
    gate: str | None = None
    choice: str | None = None  # approve, deploy, verdict, failing-tests, blocked
    reason: str = ""
    command: str | None = None
    waiting: list[tuple[str, str]] = field(default_factory=list)
    open_questions: list[str] = field(default_factory=list)
    open_findings: list[dict] = field(default_factory=list)
    failed_cases: list[str] = field(default_factory=list)
    proposed_verdict: str | None = None

    def to_dict(self) -> dict:
        return {
            "card": self.card,
            "stage": self.stage,
            "status": self.status,
            "gate": self.gate,
            "choice": self.choice,
            "reason": self.reason,
            "command": self.command,
            "waiting": [{"target": t, "what": w} for t, w in self.waiting],
            "open_questions": self.open_questions,
            "open_findings": self.open_findings,
            "failed_cases": self.failed_cases,
            "proposed_verdict": self.proposed_verdict,
        }


class DescribeGate:
    def __init__(self, workflow: RunWorkflow, repo: TaskRepository, approvals, questions):
        self._workflow, self._repo, self._approvals, self._questions = workflow, repo, approvals, questions

    def execute(self, card: str) -> GateView:
        decision = self._workflow.decision(card)
        task = self._repo.load(card)
        view = GateView(card, decision.stage, "ready")
        view.open_questions = [p.question.id for p in self._questions.execute(card)]
        view.open_findings = [
            {"id": f.id, "severity": f.severity, "blocking": f.blocking_and_open, "line": f.line.strip()}
            for f in task.findings().values()
            if f.status == "open"
        ]
        view.failed_cases = sorted(c for c, (r, _, _) in task.latest_run_results().items() if r == "failed")
        signoff = task.doc(ArtifactKind.SIGNOFF)
        view.proposed_verdict = signoff.get("verdict") if signoff else None
        if decision.done:
            view.status = "done"
        elif decision.blocked:
            view.status, view.choice, view.reason = "blocked", "blocked", decision.blocked
        elif decision.gate:
            g = decision.gate
            view.status, view.gate, view.choice, view.reason, view.command = (
                "gate",
                g.gate,
                g.choice,
                g.reason,
                g.command,
            )
            if g.choice not in ("deploy", "validate"):
                view.waiting = self._approvals.pending(card)
        return view
