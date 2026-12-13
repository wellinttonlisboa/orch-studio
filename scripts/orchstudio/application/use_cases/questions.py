"""Open questions: list what a developer still has to answer, and record a developer's answer in the artifact."""

from __future__ import annotations

import re
from dataclasses import dataclass

from ...domain import vocabulary as voc
from ...domain.questions import Question, answer, parse, reopen
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl


@dataclass(frozen=True)
class PendingQuestion:
    target: str  # the artifact that holds it, as an orch approve target (feature, analysis, PROMPT-2...)
    document: str  # its file name
    question: Question

    def to_dict(self) -> dict:
        q = self.question
        return {
            "id": q.id,
            "target": self.target,
            "document": self.document,
            "status": q.status,
            "question": q.text,
            "options": q.options,
            "answer": q.answer,
        }


class ListQuestions:
    def __init__(self, repo: TaskRepository):
        self._repo = repo

    def execute(self, card: str, include_answered: bool = False) -> list[PendingQuestion]:
        task = self._repo.load(card)
        sources = [(kind.value, doc) for kind, doc in task.documents.items()]
        sources += [(str(doc.get("id") or name), doc) for name, doc in task.prompts.items()]
        out = []
        for target, doc in sources:
            if not doc.has_section(voc.OPEN_QUESTIONS):
                continue
            questions, _ = parse(doc.section(voc.OPEN_QUESTIONS))
            out += [PendingQuestion(target, doc.name, q) for q in questions if include_answered or q.open]
        return out


class AnswerQuestion:
    """Only a developer answers: refused under the orchestrator (ORCH_AGENT); in Claude Code the developer types it."""

    def __init__(self, repo: TaskRepository, vcs: VersionControl, events: EventLog, clock: Clock):
        self._repo, self._vcs, self._events, self._clock = repo, vcs, events, clock

    def execute(
        self, card: str, question_id: str, reply: str, orchestrator: bool, artifact: str | None = None
    ) -> PendingQuestion:
        """Ids are per artifact (bug.md and release.md may both have a QUESTION-1): the open one with that id is
        answered; `artifact` (feature, plan, release, PROMPT-2...) picks one when several are open."""
        if orchestrator:
            raise FlowError(
                "agents do not answer open questions: a developer answers with orch answer "
                f"{card} (or /orch-run in Claude Code)"
            )
        question_id = question_id.strip().upper()
        found = [
            p
            for p in ListQuestions(self._repo).execute(card, include_answered=True)
            if p.question.id == question_id
            and (artifact is None or artifact.lower() in (p.target.lower(), p.document.lower()))
        ]
        if not found:
            raise FlowError(
                f"{question_id} not found in {card}"
                + (f" ({artifact})" if artifact else "")
                + f"; list them with: orch questions {card}"
            )
        open_ones = [p for p in found if p.question.open]
        if len(open_ones) > 1:
            raise FlowError(
                f"{question_id} is open in more than one artifact: "
                + ", ".join(p.target for p in open_ones)
                + "; pass --artifact <one of them>"
            )
        pending = open_ones[0] if open_ones else found[0]
        if not pending.question.open:
            raise FlowError(f"{question_id} is already answered: {pending.question.answer}")
        developer = self._vcs.user_name() or "unknown"
        now = self._clock.now()
        try:
            text = answer(self._repo.read(card, pending.target), question_id, reply, developer, now[:10])
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._repo.write(card, self._repo.target_file(card, pending.target), text)
        self._events.append(
            card,
            {
                "ts": now,
                "type": "question_answered",
                "artifact": pending.target,
                "question": question_id,
                "by": developer,
            },
        )
        left = [p for p in ListQuestions(self._repo).execute(card) if p.target == pending.target]
        if not left and not pending.target.upper().startswith("PROMPT-"):
            # Every question of this artifact is answered: its skill runs once more to apply the answers.
            self._events.append(
                card, {"ts": now, "type": "answers_complete", "artifact": pending.target, "by": developer}
            )
        return pending


class ReopenQuestion:
    """A developer changes their mind: the answer goes away and the question is open again. Only while the artifact
    is not approved; after approval the change goes through sending the artifact back."""

    def __init__(self, repo: TaskRepository, events: EventLog, vcs: VersionControl, clock: Clock):
        self._repo, self._events, self._vcs, self._clock = repo, events, vcs, clock

    def execute(self, card: str, question_id: str, artifact: str | None = None) -> PendingQuestion:
        question_id = question_id.strip().upper()
        found = [
            p
            for p in ListQuestions(self._repo).execute(card, include_answered=True)
            if p.question.id == question_id
            and not p.question.open
            and (artifact is None or artifact.lower() in (p.target.lower(), p.document.lower()))
        ]
        if not found:
            raise FlowError(f"{question_id} is not an answered question of {card}")
        pending = found[0]
        text = self._repo.read(card, pending.target)
        if re.search(r"^status:\s*approved\s*$", text, re.MULTILINE):
            raise FlowError(f"{pending.document} is approved: send it back to change an answer")
        try:
            self._repo.write(card, self._repo.target_file(card, pending.target), reopen(text, question_id))
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "question_reopened",
                "artifact": pending.target,
                "question": question_id,
                "by": self._vcs.user_name() or "unknown",
            },
        )
        return pending
