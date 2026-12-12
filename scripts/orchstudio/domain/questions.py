"""Open questions of an artifact: what a developer must answer before approving it.

A skill writes each question in the "Dúvidas em aberto" section, with suggested options when it has them:

    - **QUESTION-1** [open] A rejeição deve ser um erro ou idempotente?
      - opção: Erro (WalletAlreadyExistsException)
      - opção: Idempotente, devolve a carteira existente

Only a developer answers, through `orch answer` (or /orch-run in Claude Code), which records the answer in place:

    - **QUESTION-1** [answered] A rejeição deve ser um erro ou idempotente?
      - opção: Erro (WalletAlreadyExistsException)
      - opção: Idempotente, devolve a carteira existente
      - resposta: Erro (WalletAlreadyExistsException) (Ana Souza, 2026-11-30)

An artifact with an open question is not approved. The answers are part of the artifact: the next skills follow
them, and they win over any other text of the artifact that says otherwise.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

OPEN, ANSWERED = "open", "answered"
NONE_WORDS = ("nenhuma", "nenhum", "none", "-")

_QUESTION = re.compile(
    r"^(?P<indent>\s*)-\s*\*\*(?P<id>QUESTION-\d+)\*\*\s*\[(?P<status>open|answered)\]\s*(?P<text>.*)$"
)
_DETAIL = re.compile(r"^\s+-\s*(?P<key>opção|opcao|option|resposta|answer):\s*(?P<value>.*)$", re.IGNORECASE)
ANSWER_MARKER = re.compile(r"^\s+-\s*resposta:\s*\S", re.IGNORECASE | re.MULTILINE)


@dataclass
class Question:
    id: str
    status: str
    text: str
    options: list[str] = field(default_factory=list)
    answer: str = ""

    @property
    def open(self) -> bool:
        return self.status == OPEN


def parse(section_lines: list[str]) -> tuple[list[Question], list[str]]:
    """The questions of a section, and the lines that are neither a question, its details, nor "Nenhuma"."""
    questions, stray = [], []
    for line in section_lines:
        if not line.strip() or line.strip().startswith("<!--"):
            continue
        head = _QUESTION.match(line)
        if head:
            questions.append(Question(head["id"], head["status"], head["text"].strip()))
            continue
        detail = _DETAIL.match(line)
        if detail and questions:
            key, value = detail["key"].lower(), detail["value"].strip()
            if key in ("resposta", "answer"):
                questions[-1].answer = value
            else:
                questions[-1].options.append(value)
            continue
        if line.strip().strip("-* ").lower() not in NONE_WORDS:
            stray.append(line.strip())
    return questions, stray


def answer(text: str, question_id: str, reply: str, developer: str, day: str) -> str:
    """The artifact text with the question marked answered and the developer's reply under it."""
    reply = " ".join(reply.split())
    if not reply:
        raise ValueError("the answer is empty")
    lines = text.splitlines(keepends=True)
    for i, line in enumerate(lines):
        head = _QUESTION.match(line.rstrip("\n"))
        if not head or head["id"] != question_id:
            continue
        if head["status"] == ANSWERED:
            raise ValueError(f"{question_id} is already answered")
        lines[i] = line.replace("[open]", "[answered]", 1)
        end = i + 1
        while end < len(lines) and _DETAIL.match(lines[end].rstrip("\n")):
            end += 1
        indent = head["indent"] + "  "
        lines.insert(end, f"{indent}- resposta: {reply} ({developer}, {day})\n")
        return "".join(lines)
    raise ValueError(f"{question_id} not found")


def reopen(text: str, question_id: str) -> str:
    """The artifact text with an answered question open again and its answer removed, so the developer answers anew."""
    lines = text.splitlines(keepends=True)
    for i, line in enumerate(lines):
        head = _QUESTION.match(line.rstrip("\n"))
        if not head or head["id"] != question_id:
            continue
        if head["status"] == OPEN:
            raise ValueError(f"{question_id} is already open")
        lines[i] = line.replace("[answered]", "[open]", 1)
        end = i + 1
        while end < len(lines) and _DETAIL.match(lines[end].rstrip("\n")):
            end += 1
        kept = [
            l for l in lines[i + 1 : end] if _DETAIL.match(l.rstrip("\n"))["key"].lower() not in ("resposta", "answer")
        ]
        return "".join(lines[: i + 1] + kept + lines[end:])
    raise ValueError(f"{question_id} not found")


def answers_added(before: str, after: str) -> bool:
    """True when the new text answers a question the old text did not (only `orch answer` may do that)."""
    count = lambda t: len(ANSWER_MARKER.findall(t or "")) + (t or "").count("[answered]")
    return count(after) > count(before)
