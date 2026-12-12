"""Questions the CLI asks when a command arrives without some of its values.

A developer at a terminal is asked only for what is missing, with choices and a suggested default; the CLI then
prints the equivalent full command. Without a terminal (CI, agents, Claude Code, --no-input) nothing is asked:
the command fails listing what is missing. "orch ask" prints the same questions as JSON, so an assistant can
ask them in its own interface and run the full command.
"""

from __future__ import annotations

import re
import shlex
import sys
from collections.abc import Callable
from dataclasses import dataclass

from ..application.errors import FlowError

Resolver = Callable[["object", "object"], object]

TASK_TYPES = ["feature", "bug", "hotfix"]
SEVERITIES = ["S1", "S2", "S3", "S4"]
YES = ("y", "yes", "s", "sim")


class MissingInput(FlowError):
    exit_code = 2


@dataclass(frozen=True)
class Field:
    """One value a command needs. flag is None for a positional argument."""

    dest: str
    question: str
    flag: str | None = None
    choices: Resolver | None = None
    default: Resolver | None = None
    when: Callable[[object], bool | None] | None = None  # None: depends on an answer not given yet
    condition: str = ""  # human text for "when", used by orch ask
    kind: str = "text"  # text, bool or argv
    optional: bool = False  # without a terminal, keep the default silently
    confirm: bool = False  # optional, but an assistant still asks it when there is a choice

    def label(self) -> str:
        return self.flag or f"<{self.dest.replace('_', '-')}>"

    def is_missing(self, args) -> bool:
        value = getattr(args, self.dest, None)
        return value is None or value == "" or value == []

    def applies(self, args) -> bool | None:
        return True if self.when is None else self.when(args)


def _safe(fn: Resolver | None, c, args):
    if fn is None:
        return None
    try:
        return fn(c, args)
    except Exception:  # a suggestion must never break the command
        return None


# ---------------------------------------------------------------- suggestions


def card_from_branch(c, args) -> str | None:
    pattern = c.config.tracker.get("card_pattern") or r"(\d{2,})"
    match = re.search(pattern, c.vcs.branch() or "")
    return match.group(1) if match else None


def _card_info(c, args) -> dict:
    return c.card_info(args.card) if getattr(args, "card", None) else {}


def type_from_card(c, args) -> str | None:
    return _card_info(c, args).get("type")


def title_from_card(c, args) -> str | None:
    return _card_info(c, args).get("title")


def default_severity(c, args) -> str:
    return "S1" if args.type == "hotfix" else "S3"


def task_cards(c, args) -> list[str]:
    tasks = c.config.cards_dir
    return sorted(p.name for p in tasks.iterdir() if p.is_dir()) if tasks.is_dir() else []


def approved_targets(c, args) -> list[str]:
    task = c.repo.load(args.card)
    done = [k.value for k in task.flow if k in task.documents and task.approved(k)]
    prompts = [b for b, doc in sorted(task.prompts.items()) if doc.status == "approved"]
    return done + prompts


def pending_steps(c, args) -> list[str]:
    return [s.id for s in c.repo.load(args.card).steps().values() if not s.done]


def suites(c, args) -> list[str]:
    return sorted(c.config.test_suites)


def skill_names(c, args) -> list[str]:
    folder = c.config.root / ".claude" / "skills"
    return sorted(p.name for p in folder.iterdir() if (p / "SKILL.md").is_file()) if folder.is_dir() else []


def open_sprints(c, args) -> list[str]:
    """Sprints a card can be created in: the current one and those still to come."""
    from ..application.use_cases.developers import today

    day = today(c.clock)
    return [s.id for s in c.sprints().calendar().sprints if s.last >= day]


def current_sprint(c, args) -> str | None:
    sprint = c.sprints().current()
    return sprint.id if sprint else None


def _fixed(values):
    return lambda c, args: list(values)


def _card(question="Card (its id in the tracker)") -> Field:
    return Field("card", question, choices=task_cards, default=card_from_branch)


def _new_card() -> Field:
    return Field("card", "Card (its id in the tracker)", default=card_from_branch)


def _severity_applies(args):
    return None if not args.type else args.type in ("bug", "hotfix")


def _needs_card(action_values):
    return lambda args: None if not args.action else args.action in action_values


FIELDS: dict[str, list[Field]] = {
    "init": [
        Field(
            "claude",
            "Also create CLAUDE.md pointing to AGENTS.md (for Claude Code)?",
            flag="--claude",
            kind="bool",
            default=lambda c, a: True,
            optional=True,
        )
    ],
    "new": [
        _new_card(),
        Field("type", "Task type", flag="--type", choices=_fixed(TASK_TYPES), default=type_from_card),
        Field("title", "Title", flag="--title", default=title_from_card),
        Field(
            "severity",
            "Severity",
            flag="--severity",
            choices=_fixed(SEVERITIES),
            default=default_severity,
            when=_severity_applies,
            condition="only for bug and hotfix",
            optional=True,
        ),
        Field(
            "sprint",
            "Sprint",
            flag="--sprint",
            choices=open_sprints,
            default=current_sprint,
            optional=True,
            confirm=True,
        ),
    ],
    "approve": [_card()],
    "questions": [_card()],
    "gate": [_card()],
    "answer": [_card()],
    "reject": [
        _card(),
        Field("target", "What goes back to draft", choices=approved_targets),
        Field("reason", "Why (the skill reads it on the next run)", flag="--reason"),
    ],
    "run": [_card()],
    "next": [_card()],
    "trace": [_card()],
    "code-scan": [_card()],
    "verify": [
        _card(),
        Field("step", "Step to verify", choices=pending_steps),
        Field("command", "Verification command (it must exit 0)", kind="argv"),
    ],
    "test-run": [
        Field("card", "Card number", choices=task_cards, default=card_from_branch, when=lambda a: not a.list),
        Field("suite", "Test suite", choices=suites, when=lambda a: not a.list),
    ],
    "workflow": [
        Field(
            "action",
            "Action",
            choices=_fixed(["status", "history", "cancel", "retry", "unlock", "list"]),
            default=lambda c, a: "status",
        ),
        Field(
            "card",
            "Card number",
            choices=task_cards,
            default=card_from_branch,
            when=_needs_card(["status", "history", "cancel", "retry", "unlock"]),
            condition="not for list",
        ),
    ],
    "skills": [
        Field("action", "Action", choices=_fixed(["list", "check", "history", "release"]), default=lambda c, a: "list"),
        # release without a name takes every changed skill (one decision): only history asks for one
        Field("name", "Skill", choices=skill_names, when=_needs_card(["history"]), condition="only for history"),
        Field(
            "note", "What changed and why", flag="--note", when=_needs_card(["release"]), condition="only for release"
        ),
    ],
    "tracker": [Field("action", "Action", choices=_fixed(["show", "sync"]), default=lambda c, a: "sync"), _card()],
}


# ---------------------------------------------------------------- the questionnaire


def interactive_session(env: dict, no_input: bool, stdin=None) -> bool:
    """Ask only a developer at a terminal: never in CI, in an agent or inside Claude Code."""
    stdin = stdin or sys.stdin
    if no_input or env.get("ORCH_AGENT") or env.get("CLAUDECODE") or env.get("CI"):
        return False
    try:
        return stdin.isatty()
    except (AttributeError, ValueError):
        return False


class Questionnaire:
    def __init__(self, interactive: bool, ask: Callable[[str], str] = input, write: Callable[[str], None] = print):
        self._interactive, self._ask, self._write = interactive, ask, write

    def fill(self, c, command: str, args) -> list[tuple[Field, object]]:
        """Fill the missing values of args. Returns the answers given, in field order."""
        answers, missing = [], []
        for field in FIELDS.get(command, []):
            if not field.applies(args) or not field.is_missing(args):
                continue
            if not self._interactive:
                if field.optional:
                    setattr(args, field.dest, False if field.kind == "bool" else None)
                else:
                    missing.append(field)
                continue
            try:
                value = self._question(field, _safe(field.choices, c, args), _safe(field.default, c, args))
            except (EOFError, KeyboardInterrupt):
                raise FlowError("cancelled: nothing was changed") from None
            setattr(args, field.dest, value)
            answers.append((field, value))
        if missing:
            raise MissingInput(
                f"missing {', '.join(f.label() for f in missing)} for orch {command}. "
                f"Pass them, run it in a terminal to be asked, or see: orch ask {command}"
            )
        return answers

    def _question(self, field: Field, choices, default):
        if field.kind == "bool":
            hint = "Y/n" if default else "y/N"
            answer = self._ask(f"{field.question} [{hint}] ").strip().lower()
            return bool(default) if not answer else answer in YES
        if choices:
            self._write(f"{field.question}:")
            for i, choice in enumerate(choices, 1):
                self._write(f"  {i}) {choice}{'  (suggested)' if choice == default else ''}")
        while True:
            suffix = f" [{default}]" if default else ""
            answer = self._ask(f"{'Choose' if choices else field.question}{suffix}: ").strip()
            if not answer and default:
                answer = str(default)
            if not answer:
                continue
            if choices:
                if answer.isdigit() and 1 <= int(answer) <= len(choices):
                    answer = choices[int(answer) - 1]
                elif answer not in choices and field.dest not in ("card", "target"):
                    self._write(f"  choose one of: {', '.join(choices)}")
                    continue
            return shlex.split(answer) if field.kind == "argv" else answer


def equivalent(argv: list[str], answers: list[tuple[Field, object]]) -> str:
    """The full command the developer could have typed: the original words plus the answers."""
    words, tail = ["orch", *argv], []
    for field, value in answers:
        if field.kind == "bool":
            words += [field.flag] if value else []
        elif field.kind == "argv":
            tail = ["--", *value]
        elif field.flag:
            words += [field.flag, str(value)]
        else:
            words.append(str(value))
    return shlex.join(words + tail)


def pending_questions(c, command: str, args) -> list[dict]:
    """What a command would still ask, for "orch ask": an assistant asks these in its own interface."""
    out = []
    for field in FIELDS.get(command, []):
        applies = field.applies(args)
        if applies is False or not field.is_missing(args):
            continue
        entry = {
            "name": field.dest,
            "argument": field.label(),
            "question": field.question,
            "kind": field.kind,
            "required": not field.optional,
        }
        choices, default = _safe(field.choices, c, args), _safe(field.default, c, args)
        if choices:
            entry["choices"] = choices
        if default not in (None, ""):
            entry["default"] = default
        if field.confirm and choices and len(choices) > 1:
            entry["confirm"] = True
        if applies is None:
            entry["only_if"] = field.condition
        out.append(entry)
    return out
