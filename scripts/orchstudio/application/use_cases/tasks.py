"""Task lifecycle: create, scaffold artifacts, show the next action and build the trace matrix."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from ...domain import card_layout as layout
from ...domain import vocabulary as voc
from ...domain.enums import BugSeverity, TaskType
from ...domain.flows import ARTIFACT_FILES, ENTRY, artifact_kind
from ...domain.identifiers import TraceId
from ...domain.policies import FlowPolicy
from ...domain.task import Task
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, TemplateCatalog, VersionControl
from .developers import today


class CreateTask:
    def __init__(
        self,
        repo: TaskRepository,
        templates: TemplateCatalog,
        events: EventLog,
        vcs: VersionControl,
        clock: Clock,
        policy: FlowPolicy,
        sprints,
    ):
        self._repo, self._templates, self._events = repo, templates, events
        self._vcs, self._clock, self._policy, self._sprints = vcs, clock, policy, sprints

    def execute(
        self,
        card: str,
        title: str,
        task_type: str,
        severity: str | None = None,
        description: str = "",
        attachments: list[tuple[str, bytes]] | None = None,
        size: str | None = None,
        sprint: str | None = None,
    ) -> Path:
        """severity "auto" (bug, hotfix) and size None (feature) leave the choice to the agent: triage sets the
        severity, refinement suggests the size. A value given here is the developer's and the agent keeps it.
        Every card belongs to a sprint: the one given, or the one that covers today."""
        if not TaskType.has(task_type):
            raise FlowError(f"type must be one of: {', '.join(TaskType.values())}")
        if self._repo.exists(card):
            raise FlowError(f"card {card} already exists")
        kind = TaskType(task_type)
        values = {"card": card, "title": title, "type": kind.value}
        if kind is not TaskType.FEATURE:
            if severity == "auto":
                values["severity"] = ""
            else:
                values["severity"] = severity or ("S1" if kind is TaskType.HOTFIX else "S3")
                if not BugSeverity.has(values["severity"]):
                    raise FlowError("severity must be S1, S2, S3, S4 or auto")
        if size and size not in ("small", "medium", "large"):
            raise FlowError("size must be small, medium or large (or empty: the refinement suggests it)")
        try:
            chosen = self._sprints.calendar().resolve(sprint, today(self._clock))
        except ValueError as error:
            raise FlowError(str(error)) from error
        directory = self._repo.create(card)
        entry = ARTIFACT_FILES[ENTRY[kind]]
        text = self._templates.render(entry, values)
        if size:
            text = re.sub(r"^size:[ \t]*$", f"size: {size}", text, count=1, flags=re.MULTILINE)
            text = re.sub(
                r"^size_reason:[ \t]*$",
                "size_reason: escolhido pelo desenvolvedor ao criar o card",
                text,
                count=1,
                flags=re.MULTILINE,
            )
        self._repo.write(card, entry, text)
        from ...domain.identity import developer_id
        from ...infrastructure.card_owner import backfill_sprint_ref

        owner_email = developer_id(self._vcs.user_email())
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "create",
                "artifact": ENTRY[kind].value,
                "task_type": kind.value,
                "sprint": chosen.id,
                "actor": self._vcs.user_name(),
                "user": owner_email,
            },
        )
        if owner_email:
            self._repo.update_frontmatter(
                card,
                ENTRY[kind].value,
                {
                    "owner": owner_email,
                    "sprint_id": chosen.id,
                    "sprint_name": chosen.name,
                    "sprint_start": chosen.start,
                    "sprint_end": chosen.end,
                },
            )
        else:
            backfill_sprint_ref(self._repo, card, chosen)
        saved = self._inputs(directory, description, attachments or [])
        if saved:
            self._events.append(
                card, {"ts": self._clock.now(), "type": "source_added", "files": saved, "actor": self._vcs.user_name()}
            )
        return directory

    MAX_INPUT_BYTES = 20 * 1024 * 1024

    def _inputs(self, directory: Path, description: str, attachments: list[tuple[str, bytes]]) -> list[str]:
        """What the developer gave when creating the card goes to specs/<card>/source/, where the refinement reads it:
        the text in source/card.md and the files in source/attachments/. Names are reduced to a safe file name;
        nothing is written outside that folder."""
        if not description.strip() and not attachments:
            return []
        if sum(len(data) for _, data in attachments) > self.MAX_INPUT_BYTES:
            raise FlowError("attachments are limited to 20 MB per card")
        saved = []
        if description.strip():
            text = directory / layout.SOURCE_TEXT
            text.parent.mkdir(parents=True, exist_ok=True)
            text.write_text(description.strip() + "\n", encoding="utf-8")
            saved.append(layout.SOURCE_TEXT)
        folder = directory / layout.ATTACHMENTS
        for name, data in attachments:
            folder.mkdir(parents=True, exist_ok=True)
            safe = re.sub(r"[^A-Za-z0-9._-]+", "-", Path(name).name).strip(".-") or "attachment"
            target, n = folder / safe, 1
            while target.exists():
                target = folder / f"{Path(safe).stem}-{n}{Path(safe).suffix}"
                n += 1
            target.write_bytes(data)
            saved.append(f"{layout.ATTACHMENTS}/{target.name}")
        return saved


class ScaffoldArtifact:
    def __init__(self, repo: TaskRepository, templates: TemplateCatalog):
        self._repo, self._templates = repo, templates

    def execute(
        self, card: str, artifact: str, step: str | None = None, slug: str | None = None, force: bool = False
    ) -> Path:
        task = self._repo.load(card)
        if artifact == "prompt":
            return self._prompt(task, step, slug)
        kind = artifact_kind(artifact)
        if kind is None or kind is task.entry_kind or kind not in task.flow:
            allowed = [k.value for k in task.flow if k is not task.entry_kind] + ["prompt"]
            raise FlowError(f"for a {task.type.value} card, artifact must be one of: {', '.join(allowed)}")
        filename = ARTIFACT_FILES[kind]
        if self._repo.has(card, filename) and not force:
            raise FlowError(f"{filename} already exists (use --force to recreate)")
        return self._repo.write(
            card, filename, self._templates.render(filename, {"card": card, "type": task.type.value})
        )

    def _prompt(self, task: Task, step: str | None, slug: str | None) -> Path:
        if not step:
            raise FlowError("a prompt needs --task TASK-n")
        step_id = str(TraceId.parse(step))
        number = max([TraceId.parse(b).number for b in task.prompts] or [0]) + 1
        name = re.sub(r"[^a-z0-9]+", "-", (slug or step_id).lower()).strip("-")
        filename = f"prompts/PROMPT-{number:02d}-{name}.md"
        return self._repo.write(
            task.card,
            filename,
            self._templates.render("prompt.md", {"card": task.card, "prompt": f"PROMPT-{number}", "step": step_id}),
        )


HINTS = {
    "specify": "run the specify skill (or orch run {c}); answer the questions (/clarify); then: orch approve {c} spec",
    "triage": "run the triage skill (reproduce, find the root cause, write the failing test); then: orch approve {c}",
    "plan": "run the plan skill (orch scaffold {c} analysis)",
    "test-design": "run the test-design skill (orch scaffold {c} test-design)",
    "tasks": "run the tasks skill; then review the plan: orch approve {c} plan",
    "test-report": (
        "run the test-report skill: orch scaffold {c} test-report, then orch test-run {c} <suite> for each "
        "automated suite (orch test-run --list)"
    ),
    "prompt": "run the prompt and analyze skills; approve each prompt: orch approve {c} PROMPT-n",
    "implement": "run the implement skill on the next unblocked step",
    "review": "run the review skill in a fresh session (orch scaffold {c} review); blocker and major findings go back to implement",
    "signoff": "run the signoff skill in a fresh session; then: orch approve {c} signoff",
    "release": "publish in homologação (orch deploy {c} --env homolog), validate each criterion (orch validate), publish in production (orch deploy {c} --env production), then: orch approve {c} release",
    "postmortem": "run the triage skill in postmortem mode (orch scaffold {c} postmortem)",
    "done": "card complete",
}


@dataclass
class NextActionView:
    task_type: str
    stage: str
    hint: str
    unblocked_step: str | None = None
    lint_errors: int = 0


class NextAction:
    def __init__(self, repo: TaskRepository, linter):
        self._repo, self._linter = repo, linter

    def execute(self, card: str) -> NextActionView:
        task = self._repo.load(card)
        stage = task.stage()
        hint = HINTS.get(stage, "")
        view = NextActionView(task.type.value, stage, hint.format(c=card))
        if stage == "implement":
            step = task.next_unblocked_step()
            if step:
                prompt = task.prompt_for(step.id)
                view.unblocked_step = f"{step.id} ({step.title}), prompt {prompt.get('id') if prompt else 'none'}"
        view.lint_errors = len(self._linter.lint(task).errors)
        return view


@dataclass
class TraceRow:
    criterion: str
    decisions: list[str]
    steps: list[str]
    prompts: list[str]
    commits: list[str]
    tests: list[str]
    results: list[str]


@dataclass
class TraceMatrix:
    card: str
    generated_at: str
    rows: list[TraceRow]
    gaps: list[str]
    extra_steps: list[str]

    def to_markdown(self) -> str:
        t = voc.TRACE
        j = lambda xs: ", ".join(xs) or "—"
        lines = [
            f"# {t['title']}: {self.card}",
            "",
            f"{t['generated']} {self.generated_at}.",
            "",
            t["header"],
            "| --- | --- | --- | --- | --- | --- | --- |",
        ]
        lines += [
            f"| {r.criterion} | {j(r.decisions)} | {j(r.steps)} | {j(r.prompts)} | {j(r.commits)} | "
            f"{j(r.tests)} | {j(r.results)} |"
            for r in self.rows
        ]
        lines += ["", f"## {t['gaps']}", ""] + (self.gaps or [t["none"]])
        if self.extra_steps:
            lines += ["", f"## {t['extra']}", ""] + [f"- {p}" for p in self.extra_steps]
        return "\n".join(lines) + "\n"


class BuildTrace:
    def __init__(self, repo: TaskRepository, vcs: VersionControl, clock: Clock):
        self._repo, self._vcs, self._clock = repo, vcs, clock

    def execute(self, card: str) -> tuple[TraceMatrix, Path]:
        task = self._repo.load(card)
        commits = self._vcs.commits([card], self._repo.repo_root(card))
        steps, cases, results, decisions = task.steps(), task.test_cases(), task.results(), task.decisions()
        rows, gaps = [], []
        for ac in task.acceptance_criteria():
            step_ids = [s for s, st in steps.items() if ac in st.criteria]
            tests = [t for t, c in cases.items() if ac in c.refs]
            row = TraceRow(
                criterion=ac,
                decisions=[d for d, item in decisions.items() if ac in item.refs],
                steps=step_ids,
                prompts=[b for b, doc in task.prompts.items() if doc.get("step") in step_ids],
                commits=[c.sha for c in commits if set(c.steps) & set(step_ids)],
                tests=tests,
                results=[
                    f"{t}:{results[t].result if t in results and results[t].result else voc.TRACE['pending']}"
                    for t in tests
                ],
            )
            rows.append(row)
            for attr, label in (
                ("steps", voc.TRACE["no_step"]),
                ("tests", voc.TRACE["no_test"]),
                ("commits", voc.TRACE["no_commit"]),
            ):
                if not getattr(row, attr):
                    gaps.append(f"- {ac} {label}")
            if row.tests and not any(r.endswith(":passed") for r in row.results):
                gaps.append(f"- {ac} {voc.TRACE['no_passing_test']}")
        matrix = TraceMatrix(
            card=card,
            generated_at=self._clock.now(),
            rows=rows,
            gaps=gaps,
            extra_steps=[s for s, st in steps.items() if not st.criteria],
        )
        path = self._repo.write(card, layout.TRACE, matrix.to_markdown())
        return matrix, path
