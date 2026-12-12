"""Orchestration: decides what must happen next for a task. Pure domain logic, no I/O.

The orchestrator works as a reconciliation loop: it observes the task (its artifacts) and its history
(the workflow journal and the human rejections), and the Planner answers one question every turn:
which activities bring the task closer to done, or which developer must act now.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum

from .enums import ArtifactKind as A
from .flows import DOCUMENTS, PRODUCER, SPECIFICATION
from .rollout import Environment
from .task import Task


class ActivityKind(str, Enum):
    SKILL = "skill"  # an agent runs a skill
    REPORT = "report"  # the engine writes an artifact from the evidence (small track: test report, signoff)
    SCAFFOLD = "scaffold"  # the engine creates an artifact from its template
    TEST_RUN = "test_run"  # the engine runs a test suite with the application up
    CODE_SCAN = "code_scan"  # the engine runs static analysis (SonarQube, SARIF tools) for the review


class WorkflowStatus(str, Enum):
    RUNNING = "running"
    WAITING = "waiting"  # a developer must act (approve, validate and deploy)
    BLOCKED = "blocked"  # retries and repairs exhausted, or no progress possible
    DONE = "done"
    CANCELLED = "cancelled"


@dataclass(frozen=True)
class Activity:
    key: str  # idempotency key: the same key is the same piece of work
    kind: ActivityKind
    skill: str | None = None
    mode: str | None = None  # fix-review, fix-defects, postmortem
    artifact: str | None = None
    step: str | None = None
    suite: str | None = None
    feedback: tuple[str, ...] = ()  # rejection reasons, findings or defects the agent must address
    parallel: bool = False  # safe to run side by side with other parallel activities
    handles_rejection: str | None = None

    def describe(self) -> str:
        parts = [self.kind.value, self.skill or self.suite or self.artifact or ""]
        if self.mode:
            parts.append(f"mode={self.mode}")
        if self.step:
            parts.append(self.step)
        return " ".join(p for p in parts if p)


@dataclass(frozen=True)
class HumanGate:
    gate: str  # feature, bug, spec, prompts, review, test-report, signoff, deploy, release, postmortem
    command: str  # what the developer runs to let the workflow go on
    reason: str
    choice: str = "approve"  # the decision asked in the chat: approve, deploy, verdict, failing-tests


@dataclass(frozen=True)
class Decision:
    stage: str
    activities: tuple[Activity, ...] = ()
    gate: HumanGate | None = None
    blocked: str | None = None
    done: bool = False


@dataclass(frozen=True)
class Completion:
    seq: int
    ts: str
    ok: bool
    handles_rejection: str | None = None


@dataclass
class History:
    """What already happened: last completion per activity key, consecutive failures, human rejections."""

    completions: dict[str, Completion] = field(default_factory=dict)
    failures: dict[str, int] = field(default_factory=dict)
    runs: dict[str, int] = field(default_factory=dict)
    rejections: dict[str, tuple[str, str]] = field(default_factory=dict)  # artifact -> (ts, reason)
    fix_requested: set[str] = field(
        default_factory=set
    )  # findings a developer sent to the build, whatever the severity
    pending_commit: str | None = None  # what an agent changed and a developer has not committed yet (TASK-1, fix...)

    def done(self, key: str) -> Completion | None:
        c = self.completions.get(key)
        return c if c and c.ok else None

    def seq(self, key: str) -> int:
        c = self.done(key)
        return c.seq if c else -1

    def last_seq(self, prefix: str) -> int:
        return max((c.seq for k, c in self.completions.items() if k.startswith(prefix) and c.ok), default=-1)

    def pending_rejection(self, key: str, artifact: str) -> tuple[str, str] | None:
        """The last rejection of the artifact, if the producing activity has not answered it yet."""
        rejection = self.rejections.get(artifact)
        if not rejection:
            return None
        done = self.done(key)
        if done and (done.handles_rejection == rejection[0] or done.ts > rejection[0]):
            return None
        return rejection

    def produced(self, key: str, artifact: str) -> bool:
        return bool(self.done(key)) and not self.pending_rejection(key, artifact)


@dataclass(frozen=True)
class OrchestrationPolicy:
    max_parallel: int = 3
    max_attempts: int = 3  # consecutive failures of one activity before the workflow blocks
    max_repairs: int = 2  # lint-driven repair rounds inside one activity
    max_fix_loops: int = 3  # review -> build -> review, or test -> build -> test
    max_iterations: int = 60
    budget_usd: float | None = None
    test_suites: tuple[str, ...] | None = None  # None: suites named after the automated levels of the plan
    code_scan: bool = False  # static analysis configured: scan before every review


COMMIT_STAGES = ("implement", "review", "test-report")


def activity_key(skill: str, kind: A) -> str:
    """How the journal names the run of a skill: the skill and the document it writes (plan:plan.md)."""
    return f"{skill}:{DOCUMENTS[kind]}"


class Planner:
    """Decides the next activities from the task state and its history. Same input, same decision."""

    def __init__(self, policy: OrchestrationPolicy, configured_suites: tuple[str, ...] = ()):
        self._policy, self._suites = policy, configured_suites

    def decide(self, task: Task, history: History) -> Decision:
        if history.pending_commit and task.stage() in COMMIT_STAGES:
            # Nothing an agent wrote enters the git history before a developer reads it: the flow waits here, and a
            # developer commits it or asks for an adjustment in a chat first.
            return Decision(
                task.stage(),
                gate=self._gate(
                    "commit",
                    f"orch commit {task.card}",
                    f"a developer reads what changed for {history.pending_commit} and approves the commit (or asks for an "
                    f"adjustment first)",
                    "commit",
                ),
            )
        decision = self._next(task, history)
        # Only what would run next can be exhausted: an activity that is no longer planned (its configuration
        # changed, or a developer did the work) does not keep the task blocked.
        planned = {a.key for a in decision.activities}
        exhausted = [k for k, n in history.failures.items() if n >= self._policy.max_attempts and k in planned]
        if exhausted:
            return Decision(
                decision.stage,
                blocked=f"{', '.join(sorted(exhausted))} failed {self._policy.max_attempts} "
                f"times; a developer must look at the evidence and the workflow journal",
            )
        return decision

    def _next(self, task: Task, history: History) -> Decision:
        stage = task.stage()
        handler = {
            "specify": self._entry,
            "triage": self._entry,
            "plan": self._specification,
            "test-design": self._specification,
            "tasks": self._specification,
            "test-report": self._test_report,
            "prompt": self._prompts,
            "implement": self._build,
            "review": self._review,
            "signoff": self._signoff,
            "release": self._release,
            "postmortem": self._postmortem,
        }.get(stage)
        if stage == "done":
            return Decision(stage, done=True)
        if handler is None:
            return Decision(stage, blocked=f"unknown stage '{stage}'")
        return handler(task, history, stage)

    # ------------------------------------------------------------------ helpers
    def _produce(
        self,
        history: History,
        skill: str,
        artifact: str,
        stage: str,
        card: str,
        gate: HumanGate,
        mode: str | None = None,
        parallel: bool = False,
    ) -> Decision | Activity:
        key = activity_key(skill, A(artifact))
        if history.produced(key, artifact):
            return Decision(stage, gate=gate)
        rejection = history.pending_rejection(key, artifact)
        feedback = (f"Devolvido pelo desenvolvedor: {rejection[1]}",) if rejection else ()
        return Activity(
            key,
            ActivityKind.SKILL,
            skill=skill,
            mode=mode,
            artifact=artifact,
            feedback=feedback,
            parallel=parallel,
            handles_rejection=rejection[0] if rejection else None,
        )

    @staticmethod
    def _gate(gate: str, command: str, reason: str, choice: str = "approve") -> HumanGate:
        return HumanGate(gate, command, reason, choice)

    def _single(self, result, stage: str) -> Decision:
        return result if isinstance(result, Decision) else Decision(stage, activities=(result,))

    # ------------------------------------------------------------------ stages
    def _entry(self, task: Task, history: History, stage: str) -> Decision:
        kind = task.entry_kind
        gate = self._gate(
            kind.value,
            f"orch approve {task.card} spec  (spec.md)",
            "gate 1: a developer validates the refined card (or the diagnosis of the bug)",
        )
        result = self._produce(history, stage, kind.value, stage, task.card, gate)
        if isinstance(result, Activity):
            return Decision(stage, activities=(result,))
        # The checklist reads the requirement written last (again after a rejection) before a developer sees it.
        if task.track.checklist and task.type.value != "hotfix":
            key = activity_key("checklist", kind)
            if history.seq(key) < history.seq(activity_key(stage, kind)):
                return Decision(
                    stage, activities=(Activity(key, ActivityKind.SKILL, skill="checklist", artifact=kind.value),)
                )
        return result

    def _specification(self, task: Task, history: History, stage: str) -> Decision:
        spec = [k for k in SPECIFICATION[task.type] if not task.skipped(k)]
        gate = self._gate(
            "plan",
            f"orch approve {task.card} plan  (análise, plano de testes e PAD)",
            "gate 2: a developer reads analysis, test plan and plan together",
        )
        # The analysis and the test plan share plan.md: one agent at a time, so neither loses the other's edit.
        # The test plan comes second and reads the analysis.
        for kind in spec:
            if kind is A.TASKS:
                continue
            result = self._produce(history, PRODUCER[kind], kind.value, stage, task.card, gate)
            if isinstance(result, Activity):
                return Decision(stage, activities=(result,))
        if A.TASKS in spec:
            result = self._produce(history, PRODUCER[A.TASKS], A.TASKS.value, stage, task.card, gate)
            return self._single(result, stage)
        return Decision(stage, gate=gate)

    def _prompts(self, task: Task, history: History, stage: str) -> Decision:
        steps = task.steps()
        missing = [s for s in steps.values() if not s.done and not task.prompt_for(s.id)]
        if missing:
            return Decision(
                stage,
                activities=tuple(
                    Activity(f"prompt:{s.id}", ActivityKind.SKILL, skill="prompt", step=s.id, parallel=True)
                    for s in missing
                ),
            )
        newest_prompt = history.last_seq("prompt:")
        if task.track.analyze and (
            history.seq("analyze:prompts") < newest_prompt or not history.done("analyze:prompts")
        ):
            return Decision(stage, activities=(Activity("analyze:prompts", ActivityKind.SKILL, skill="analyze"),))
        blocked = [str(b.get("id") or b.name) for b in task.prompts.values() if b.status == "blocked"]
        if blocked:
            return Decision(stage, blocked=f"prompt(s) {', '.join(blocked)} blocked; escalate to a developer")
        drafts = sorted(str(b.get("id") or b.name) for b in task.prompts.values() if b.status == "draft")
        return Decision(
            stage,
            gate=self._gate(
                "prompts",
                f"orch approve {task.card}  ({', '.join(drafts)})",
                "each prompt is read and approved by a developer before the build",
            ),
        )

    def _build(self, task: Task, history: History, stage: str) -> Decision:
        steps = task.steps()
        needs_prompt = task.needs_prompts
        for step in steps.values():
            if step.done or not all(steps.get(d) and steps[d].done for d in step.depends_on):
                continue
            prompt = task.prompt_for(step.id)
            if prompt is not None and prompt.status == "blocked":
                return Decision(stage, blocked=f"prompt of {step.id} is blocked after failed attempts; escalate")
            if needs_prompt and (prompt is None or not prompt.is_approved):
                continue
            # The build runs one step at a time: steps share the working tree and the git history.
            return Decision(
                stage,
                activities=(Activity(f"implement:{step.id}", ActivityKind.SKILL, skill="implement", step=step.id),),
            )
        pending = [s.id for s in steps.values() if not s.done]
        return Decision(stage, blocked=f"no step can start ({', '.join(pending)}): check dependencies and prompts")

    def _review(self, task: Task, history: History, stage: str) -> Decision:
        gate = self._gate(
            "review",
            f"orch approve {task.card}  (review)",
            "a developer confirms the review; open blocker and major findings go back to implement",
        )
        # Converge: every criterion is checked against the code and the tests after the last task. Gaps become new
        # tasks (the flow goes back to implement); a round with no gap lets the review start. Fix rounds of the
        # review do not call it again: the review itself checks them.
        last_change = history.last_seq("implement:TASK-")
        if (
            task.track.converge
            and last_change >= 0
            and history.seq("converge") < last_change
            and history.runs.get("converge", 0) < task.track.max_fix_loops
        ):
            return Decision(
                stage, activities=(Activity("converge", ActivityKind.SKILL, skill="converge", artifact="tasks"),)
            )
        key = activity_key("review", A.REVIEW)
        scan = history.done("code-scan")
        if self._policy.code_scan and (not scan or scan.seq < history.last_seq("implement:")):
            return Decision(stage, activities=(Activity("code-scan", ActivityKind.CODE_SCAN, artifact="review"),))
        if not history.produced(key, "review"):
            return self._single(self._produce(history, "review", "review", stage, task.card, gate), stage)
        findings = task.findings().values()
        open_findings = [
            f for f in findings if f.blocking_and_open or (f.status == "open" and f.id in history.fix_requested)
        ]
        if not open_findings:
            return Decision(stage, gate=gate)
        # Configuration or environment: no fix round can solve it, a developer decides (accept, or fix it and retry).
        if all(not f.needs_code for f in open_findings):
            return Decision(
                stage,
                gate=self._gate(
                    "review",
                    gate.command,
                    f"{', '.join(f.id for f in open_findings)} is about configuration or "
                    "environment, not code: a developer accepts it or fixes it and retries",
                ),
            )
        loops = min(self._policy.max_fix_loops, task.track.max_fix_loops)
        if history.runs.get(key, 0) > loops:
            return Decision(
                stage,
                blocked=f"review still has open findings after {loops} "
                f"fix rounds: {', '.join(f.id for f in open_findings)}",
            )
        # One fix round for everything code can fix: blocking findings bring the open minor and nit ones along.
        to_fix = [f for f in findings if f.status == "open" and f.needs_code]
        ids = ",".join(f.id for f in to_fix)
        fix_key = f"implement:fix-review:{ids}"
        from_scan = [f for f in to_fix if "(scan:" in f.line]
        needs_fix = history.seq(fix_key) < history.seq(key) or (
            bool(from_scan) and history.seq(fix_key) < history.seq("code-scan")
        )
        if needs_fix:
            return Decision(
                stage,
                activities=(
                    Activity(
                        fix_key,
                        ActivityKind.SKILL,
                        skill="implement",
                        mode="fix-review",
                        feedback=tuple(f.line.strip() for f in to_fix),
                    ),
                ),
            )
        return Decision(
            stage,
            activities=(
                Activity(
                    key,
                    ActivityKind.SKILL,
                    skill="review",
                    artifact="review",
                    mode="recheck",
                    feedback=(RECHECK_FEEDBACK.format(ids=ids),),
                ),
            ),
        )

    def _suites_for(self, task: Task) -> list[str]:
        if self._policy.test_suites is not None:
            return [s for s in self._policy.test_suites if s in self._suites]
        levels = {s.level for s in task.test_case_specs().values() if s.automated}
        return [s for s in self._suites if s in levels]

    def _test_report(self, task: Task, history: History, stage: str) -> Decision:
        card = task.card
        gate = self._gate(
            "test-report", f"orch approve {card}  (test-report)", "a developer checks results, manual cases and defects"
        )
        if task.doc(A.TEST_REPORT) is None:
            return Decision(
                stage, activities=(Activity("scaffold:test-report", ActivityKind.SCAFFOLD, artifact="test-report"),)
            )
        last_change = max(history.last_seq("implement:"), history.seq("scaffold:test-report"))
        for suite in self._suites_for(task):
            if history.seq(f"test-run:{suite}") < last_change:
                return Decision(stage, activities=(Activity(f"test-run:{suite}", ActivityKind.TEST_RUN, suite=suite),))
        last_run = history.last_seq("test-run:")
        engine = (
            task.track.engine_reports
            and all(s.automated for s in task.test_case_specs().values())
            and not history.pending_rejection("report:test-report", "test-report")
            and not history.done(activity_key("test-report", A.TEST_REPORT))
        )
        key = "report:test-report" if engine else activity_key("test-report", A.TEST_REPORT)
        if engine and history.seq(key) < max(last_run, last_change):
            return Decision(stage, activities=(Activity(key, ActivityKind.REPORT, artifact="test-report"),))
        if not engine and (
            history.seq(key) < max(last_run, last_change) or history.pending_rejection(key, "test-report")
        ):
            rejection = history.pending_rejection(key, "test-report")
            feedback = (f"Devolvido pelo desenvolvedor: {rejection[1]}",) if rejection else ()
            return Decision(
                stage,
                activities=(
                    Activity(
                        key,
                        ActivityKind.SKILL,
                        skill="test-report",
                        artifact="test-report",
                        feedback=feedback,
                        handles_rejection=rejection[0] if rejection else None,
                    ),
                ),
            )
        failed = sorted(c for c, (r, _, _) in task.latest_run_results().items() if r == "failed")
        if failed:
            fixes = history.runs.get("implement:fix-defects", 0)
            if fixes >= self._policy.max_fix_loops:
                return Decision(
                    stage,
                    gate=self._gate(
                        "test-report",
                        gate.command,
                        f"{', '.join(failed)} still fail after {fixes} fix rounds: a developer decides (another fix round, "
                        "go on to the signoff with reservations, or send the report back)",
                        "failing-tests",
                    ),
                )
            defects = tuple(d.line.strip() for d in task.defects().values()) or tuple(f"{c} falhou" for c in failed)
            return Decision(
                stage,
                activities=(
                    Activity(
                        "implement:fix-defects",
                        ActivityKind.SKILL,
                        skill="implement",
                        mode="fix-defects",
                        feedback=defects,
                    ),
                ),
            )
        return Decision(stage, gate=gate)

    def _signoff(self, task: Task, history: History, stage: str) -> Decision:
        gate = self._gate(
            "signoff",
            f"orch approve {task.card}  (signoff)",
            "gate 3: a developer chooses and signs the final verdict",
            "verdict",
        )
        key = "report:signoff"
        if (
            task.track.engine_reports
            and not history.pending_rejection(key, "signoff")
            and not history.done(activity_key("signoff", A.SIGNOFF))
        ):
            if history.produced(key, "signoff"):
                return Decision(stage, gate=gate)
            return Decision(stage, activities=(Activity(key, ActivityKind.REPORT, artifact="signoff"),))
        return self._single(self._produce(history, "signoff", "signoff", stage, task.card, gate), stage)

    def _release(self, task: Task, history: History, stage: str) -> Decision:
        """Homologação first (deploy and the developer's validation of every criterion), then production; the
        release skill records both once production has the version. Only developers deploy and validate."""
        if task.doc(A.RELEASE) is None:
            card, rollout = task.card, task.rollout
            homolog = rollout.latest(Environment.HOMOLOG)
            if homolog is None:
                return Decision(
                    stage,
                    gate=self._gate(
                        "homolog",
                        f"orch deploy {card} --env homolog --version <versão>",
                        "publish the change in homologação (pipeline or by hand) and record the deploy",
                        "deploy",
                    ),
                )
            failed = rollout.failed()
            if failed:
                items = ", ".join(v.item for v in failed)
                return Decision(
                    stage,
                    gate=self._gate(
                        "validation",
                        f"orch validate {card} {failed[0].item} --evidence <arquivo>",
                        f"{items} failed in homologação {homolog.version}: fix it, publish again and validate again",
                        "validate",
                    ),
                )
            missing = rollout.missing(task.validation_items())
            if missing:
                return Decision(
                    stage,
                    gate=self._gate(
                        "validation",
                        f"orch validate {card} {missing[0]} --evidence <arquivo>",
                        f"validate in homologação {homolog.version}: {', '.join(missing)}",
                        "validate",
                    ),
                )
            if rollout.released() is None:
                return Decision(
                    stage,
                    gate=self._gate(
                        "deploy",
                        f"orch deploy {card} --env production --version <versão>",
                        f"homologação {homolog.version} validated: publish in production and record the deploy",
                        "deploy",
                    ),
                )
        gate = self._gate(
            "release", f"orch approve {task.card}  (release)", "a developer confirms deploy and observation"
        )
        return self._single(self._produce(history, "release", "release", stage, task.card, gate), stage)

    def _postmortem(self, task: Task, history: History, stage: str) -> Decision:
        gate = self._gate(
            "postmortem", f"orch approve {task.card}  (postmortem)", "a developer approves the postmortem"
        )
        result = self._produce(history, "triage", "postmortem", stage, task.card, gate, mode="postmortem")
        return self._single(result, stage)


RECHECK_FEEDBACK = (
    "confira de novo só os achados {ids} e o diff da correção: se cada um foi resolvido sem quebrar o "
    "que estava certo. Não revise o resto da mudança outra vez nem abra achado novo fora desse diff, "
    "a não ser blocker"
)
ANSWERS_FEEDBACK = (
    "o desenvolvedor respondeu todas as dúvidas em aberto. Aplique as respostas no artefato (texto, "
    "critérios e frontmatter) e não abra de novo dúvida sobre o que já foi respondido"
)


def history_from(journal: list[dict], rejections: list[dict]) -> History:
    """Rebuilds the history by replaying the journal (event sourcing)."""
    history = History()
    for event in journal:
        key = event.get("key")
        if event.get("type") == "activity_completed" and key:
            ok = bool(event.get("ok"))
            history.completions[key] = Completion(
                int(event.get("seq", 0)), str(event.get("ts", "")), ok, event.get("handles_rejection")
            )
            history.runs[key] = history.runs.get(key, 0) + 1
            history.failures[key] = 0 if ok else history.failures.get(key, 0) + 1
        elif event.get("type") == "workflow_reset":
            history.failures.clear()  # a developer asked for another round: attempts and fix loops start over
            history.runs.clear()
    for event in rejections:
        if event.get("type") == "reject" and event.get("artifact"):
            history.rejections[str(event["artifact"])] = (str(event.get("ts", "")), str(event.get("note") or ""))
        elif event.get("type") == "answers_complete" and event.get("artifact"):
            # Like a send-back by the developer, with the answers as the reason: the skill applies them.
            history.rejections[str(event["artifact"])] = (str(event.get("ts", "")), ANSWERS_FEEDBACK)
        elif event.get("type") == "fix_requested":
            history.fix_requested.update(str(f).upper() for f in event.get("findings") or [])
        elif event.get("type") == "commit_pending":
            history.pending_commit = str(event.get("scope") or "changes")
        elif event.get("type") == "commit":
            history.pending_commit = None
    return history
