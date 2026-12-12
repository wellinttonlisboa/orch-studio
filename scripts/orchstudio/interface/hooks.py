"""Claude Code hooks: `orch hook <event>` reads the hook JSON on stdin and answers in the hook protocol.

Wired in .claude/settings.json (and in the frontmatter of the review subagents):
- pre-tool-use: blocks approvals, skill releases, edits that approve artifacts, writes to files only the engine
  writes and, with --allow-write, any write outside the given paths.
- post-tool-use: after an edit in specs/<card>/, lints the task and hands the errors back to Claude.
- session-start: puts the current task (card from the branch) and its next step into the session context.
- user-prompt-submit: keeps what the developer typed; /orch-approve <card> also records a one-time approval grant.
- post-tool-use (AskUserQuestion): keeps what the developer chose and turns decisions into one-time grants
  (approve, deploy, verdict, accept findings; see domain/grants.py).
- stop: in agent sessions (ORCH_AGENT and ORCH_CARD), does not let the agent finish while the lint fails.

A hook never breaks a session: on any unexpected error it prints nothing and exits 0.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

from ..domain import grants as grant_rules
from ..domain import guardrails
from ..domain.questions import answers_added

WRITE_TOOLS = ("Edit", "Write", "MultiEdit", "NotebookEdit")
TASK_FILE = re.compile(r"^specs/([^/]+)/")


def _deny(reason: str) -> dict:
    return {
        "hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": f"orch: {reason}",
        }
    }


def _context(event: str, text: str) -> dict:
    return {"hookSpecificOutput": {"hookEventName": event, "additionalContext": text}}


def _relative(root: Path, file_path: str) -> str | None:
    if not file_path:
        return None
    path = Path(file_path)
    if not path.is_absolute():
        return path.as_posix()
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return None


def _new_and_old_text(root: Path, tool: str, tool_input: dict, relative: str) -> tuple[str, str]:
    if tool == "Edit":
        return tool_input.get("old_string", ""), tool_input.get("new_string", "")
    if tool == "MultiEdit":
        edits = tool_input.get("edits") or []
        return ("\n".join(e.get("old_string", "") for e in edits), "\n".join(e.get("new_string", "") for e in edits))
    current = root / relative
    before = current.read_text(encoding="utf-8", errors="replace") if current.is_file() else ""
    return before, tool_input.get("content", "") or tool_input.get("new_source", "")


def pre_tool_use(root: Path, data: dict, allow_write: list[str], permits=None) -> dict | None:
    tool, tool_input = data.get("tool_name", ""), data.get("tool_input") or {}
    if tool == "Bash":
        reason = guardrails.forbidden_command(
            tool_input.get("command", ""), permits, agent=bool(os.environ.get("ORCH_AGENT"))
        )
        return _deny(reason) if reason else None
    if tool not in WRITE_TOOLS:
        return None
    relative = _relative(root, tool_input.get("file_path") or tool_input.get("notebook_path") or "")
    if relative is None:
        return None
    reason = guardrails.engine_file(relative)
    if reason:
        return _deny(f"{relative} is written only by the engine: {reason}")
    if guardrails.outside_allowed(relative, allow_write):
        return _deny(f"this agent writes only to {', '.join(allow_write)}; {relative} is outside")
    if TASK_FILE.match(relative):
        before, after = _new_and_old_text(root, tool, tool_input, relative)
        if guardrails.adds_approval(before, after):
            return _deny(
                "agents never approve: status approved, approved_by and approved_at are written only by "
                "orch approve, after the developer chooses Aprovar in the chat"
            )
        if answers_added(before, after):
            return _deny(
                "only a developer answers open questions: ask the developer (one question at a time) and "
                'record the answer with orch answer <card> QUESTION-n --text "..."'
            )
        if guardrails.accepts_findings(before, after):
            return _deny(
                "only a developer accepts findings: ask 'Aceitar quais achados de <card>?' and then run "
                'orch accept <card> FINDING-n --reason "..."'
            )
        if guardrails.changes_verdict(before, after):
            return _deny(
                "only a developer changes the verdict: ask 'Veredito de <card>?' and then run "
                'orch verdict <card> <value> --reason "..."'
            )
    return None


def _permits(container):
    """What the developer decided in the chat a moment ago, as the check the guard rails take."""
    grants = container.grants

    def permits(action: str, card: str, targets: list[str], value: str | None) -> bool:
        if action == "answer":
            return grants.heard(value or "")
        return grants.allows(card, action, targets, value)

    return permits


def user_prompt_submit(container, data: dict) -> dict | None:
    from .questions import card_from_branch

    prompt = data.get("prompt", "")
    container.grants.said(prompt)
    granted = grant_rules.from_prompt(prompt, card_from_branch(container, None))
    for grant in granted:
        container.grants.issue(grant, data.get("session_id", ""))
    if not granted:
        return None
    g = granted[0]
    what = ", ".join(g.targets) if g.targets else "what is waiting"
    return _context(
        "UserPromptSubmit",
        f"The developer typed /orch-approve: approving {what} of {g.card} is granted for "
        f"{grant_rules.GRANT_MINUTES} minutes. Run orch approve {g.card} --yes.",
    )


NEXT_COMMAND = {
    "approve": "orch approve {card} --yes",
    "deploy": "orch deploy {card} --env {value} --version <a versão publicada, pergunte se não souber>",
    "validate": "orch validate {card} {targets} --evidence <arquivo ou link que o desenvolvedor der>",
    "verdict": 'orch verdict {card} {value} --reason "<the developer\'s reason>"',
    "accept": "orch accept {card} {targets}",
}


def _chat_decisions(container, data: dict) -> dict | None:
    tool_input, tool_response = data.get("tool_input") or {}, data.get("tool_response")
    for text in grant_rules.said_in_choice(tool_input, tool_response):
        container.grants.said(text)
    grants = grant_rules.from_choice(tool_input, tool_response)
    for grant in grants:
        container.grants.issue(grant, data.get("session_id", ""))
    if not grants:
        return None
    lines = [
        f"The developer decided ({g.by}); now run: "
        + NEXT_COMMAND[g.action].format(card=g.card, value=g.value or "", targets=" ".join(g.targets or ()))
        for g in grants
    ]
    return _context("PostToolUse", "\n".join(lines) + f"\n(valid for {grant_rules.GRANT_MINUTES} minutes, once)")


def _card_of(relative: str | None) -> str | None:
    match = TASK_FILE.match(relative or "")
    return match.group(1) if match else None


def _lint_errors(container, card: str) -> list[str]:
    outcome = container.lint().execute(card, False)
    report = outcome.reports.get(card)
    return list(report.errors) if report else []


def post_tool_use(container, root: Path, data: dict) -> dict | None:
    if data.get("tool_name") == "AskUserQuestion":
        return _chat_decisions(container, data)
    if data.get("tool_name") not in WRITE_TOOLS:
        return None
    tool_input = data.get("tool_input") or {}
    relative = _relative(root, tool_input.get("file_path") or "")
    card = _card_of(relative)
    if not card or not relative.endswith(".md") or not container.config.cards_dir.joinpath(card).is_dir():
        return None
    errors = _lint_errors(container, card)
    if not errors:
        return None
    lines = "\n".join(f"- {e}" for e in errors[:15])
    return _context("PostToolUse", f"orch lint {card} after this edit:\n{lines}")


def session_start(container, root: Path) -> dict | None:
    from .questions import card_from_branch

    card = container.env.get("ORCH_CARD") or card_from_branch(container, None)
    lines = [
        "This repository follows the orch flow (AGENTS.md). Developers drive it with /orch and the /orch-* skills; "
        "agents never approve."
    ]
    if card and container.config.cards_dir.joinpath(card).is_dir():
        view = container.next_action().execute(card)
        lines.append(f"Current task {card} ({view.task_type}), stage {view.stage}. Next: {view.hint}")
        if view.unblocked_step:
            lines.append(f"Unblocked step: {view.unblocked_step}")
        if view.lint_errors:
            lines.append(f"Lint errors: {view.lint_errors} (orch lint {card})")
    elif card:
        lines.append(f"The branch points to card {card}, which has no task yet: /orch-new {card}")
    return _context("SessionStart", "\n".join(lines))


def stop(container, data: dict) -> dict | None:
    card = container.env.get("ORCH_CARD")
    if not container.env.get("ORCH_AGENT") or not card or data.get("stop_hook_active"):
        return None
    if not container.config.cards_dir.joinpath(card).is_dir():
        return None
    errors = _lint_errors(container, card)
    if not errors:
        return None
    lines = "\n".join(f"- {e}" for e in errors[:15])
    return {"decision": "block", "reason": f"orch lint {card} still fails. Fix these errors before finishing:\n{lines}"}


def run(container, event: str, allow_write: list[str], stdin=None, use_grants: bool = True) -> int:
    try:
        raw = (stdin or sys.stdin).read()
        data = json.loads(raw) if raw.strip() else {}
        root = Path(data.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or container.config.root)
        root = container.config.root if (container.config.root / ".orch").is_dir() else root
        if event == "pre-tool-use":
            permits = _permits(container) if use_grants and not container.env.get("ORCH_AGENT") else None
            answer = pre_tool_use(root, data, allow_write, permits)
        elif event == "post-tool-use":
            answer = post_tool_use(container, root, data)
        elif event == "user-prompt-submit":
            answer = user_prompt_submit(container, data)
        elif event == "session-start":
            answer = session_start(container, root)
        else:
            answer = stop(container, data)
    except Exception:  # a broken hook must never break the session
        return 0
    if answer:
        print(json.dumps(answer, ensure_ascii=False))
    return 0
