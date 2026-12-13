"""The orch-studio mod for Claude Code: the flow inside the terminal session, without spending tokens.

A Claude Code mod is a plugin whose JavaScript runs inside Claude Code itself (v2.1.287 or later). Ours lives in
marketplace/orch-studio and does what a skill or a settings hook cannot:
- /orch-next, /orch-lint, /orch-trace, /orch-report and /orch-doctor run the CLI at once and print its answer for the
  developer only: no turn of Claude, no tokens (they replaced the skills of the same names);
- /orch-new, /orch-reject, /orch-workflow, /orch-tracker, /orch-test-run, /orch-code-scan, /orch-verify and /orch-skills
  ask what is missing in Claude Code dialogs (from `orch ask`), confirm what changes the flow and run the command;
- /clarify asks the open questions of the card one by one and records exactly what the developer chose or typed;
- /orch-studio opens the Orch Studio pane (Board, Card, Runs, Commit, Usage; pane.py gives each tab's data) and a status
  line under the prompt; from it the developer decides gates, runs agents, stages, commits and pushes;
- /orch-commit-msg writes the commit message in the flow's pattern with a quick model and copies it;
- a band above the prompt shows the card of the branch, its stage, the next step and the lint, with a button to
  approve what is waiting (the developer confirms in a Claude Code dialog, which no agent can answer);
- each turn's tokens are added up per card (.orch/cache/terminal-usage.json, the developer's own) and a long turn ends
  with a notification of the terminal; a change made outside the session (an approval in Orch Studio) shows a toast.

The mod reaches the flow only through `orch mod ...` (this module): the CLI stays the single source of truth. Agents
never run `orch mod` (domain/guardrails.py refuses it in a shell command), so a mod approval is always the developer's.

`orch mod install` copies the marketplace to <config>/claude-mod and installs the plugin for the user with the
`claude` CLI; install.sh does it on every install and the studio's update does it again.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from ... import VERSION
from ...domain.enums import ArtifactKind as A
from ...domain.flows import artifact_kind

HERE = Path(__file__).resolve().parent
MARKETPLACE_DIR = HERE / "marketplace"
MARKETPLACE = "orch-studio"
PLUGIN = "orch-studio"
PLUGIN_ID = f"{PLUGIN}@{MARKETPLACE}"
MIN_CLAUDE = (2, 1, 287)
USAGE_FILE = "terminal-usage.json"
USAGE_FIELDS = ("tokens_in", "tokens_out", "cache_read", "cache_write", "ms")


class ModError(RuntimeError):
    pass


# --------------------------------------------------------------------------------------------- state for the band
def state(c) -> dict:
    """What the band shows: the card of the branch (or of the agent), its stage, next step, lint and what waits."""
    from ..questions import card_from_branch

    if not c.config.orch_dir.is_dir():
        return {"orch": False, "version": VERSION}
    card = c.env.get("ORCH_CARD") or card_from_branch(c, None)
    out: dict = {"orch": True, "version": VERSION, "branch": c.vcs.branch() or "", "card": card or None}
    blocked = c.health().blocked()
    if blocked is not None:
        out["stopped"] = {"reasons": blocked["reasons"], "pending": len(blocked["pending"])}
    if not card:
        return out
    if not c.config.cards_dir.joinpath(card).is_dir():
        return {**out, "missing": True}
    view = c.next_action().execute(card)
    gate = c.describe_gate().execute(card)
    out.update({"run": run_state(c, card), "gate": {"status": gate.status, "choice": gate.choice}})
    out.update(
        {
            "type": view.task_type,
            "stage": view.stage,
            "hint": view.hint,
            "unblocked": view.unblocked_step,
            "lint_errors": view.lint_errors,
            "waiting": [{"target": t, "what": w} for t, w in c.approve().pending(card)],
            "usage": usage_of(c, card),
        }
    )
    return out


def run_state(c, card: str) -> dict:
    """Whether a `orch run` holds the card now, and the activity it is on (the last one started and not finished)."""
    from ...infrastructure.orchestration import FileWorkflowLock

    running = FileWorkflowLock(c.repo).holder(card) is not None
    activity = None
    journal = c.config.cards_dir / str(card) / ".state" / "workflow.jsonl"
    if running and journal.is_file():
        open_ones: dict[str, str] = {}
        for line in journal.read_text(encoding="utf-8").splitlines():
            try:
                event = json.loads(line)
            except ValueError:
                continue
            key = str(event.get("key") or "")
            if event.get("type") == "activity_started":
                open_ones[key] = key
            elif event.get("type") == "activity_completed":
                open_ones.pop(key, None)
        activity = next(reversed(open_ones), None) if open_ones else None
    return {"running": running, "activity": activity}


def brief(c, card: str) -> dict:
    """Everything the dialogs of /orch-run show at a gate, so the developer decides without Claude reading files."""
    from ...infrastructure.git_panel import GitPanel

    gate = c.describe_gate().execute(card).to_dict()
    task = c.repo.load(card)
    entry = task.entry
    out: dict = {
        "gate": gate,
        "run": run_state(c, card),
        "size": (entry.get("size") if entry else None) or "medium",
        "size_reason": (entry.get("size_reason") if entry else None) or "",
    }
    choice = gate.get("choice")
    if choice == "approve":
        docs, budget = [], 6000
        for target, what in c.approve().pending(card):
            kind = artifact_kind(target)
            doc = task.documents.get(kind) if kind else task.prompts.get(target)
            body = (doc.body if doc else "")[: max(0, budget)]
            budget -= len(body)
            docs.append({"target": target, "what": what, "text": body})
        out["documents"] = docs
    elif choice == "commit":
        pending = c.commit_changes().pending(card)
        if pending is not None:
            out["commit"] = {"scope": pending.scope, "message": pending.message, "files": list(pending.files)[:40]}
        try:
            out["diff_stat"] = GitPanel(c.config.root).diff_for_message()[1][:4000]
        except Exception:
            out["diff_stat"] = ""
    elif choice == "verdict":
        signoff = task.doc(A.SIGNOFF)
        out["verdict"] = {"proposed": gate.get("proposed_verdict"), "text": (signoff.body if signoff else "")[:4000]}
    elif choice in ("validate", "deploy"):
        status = c.rollout().status(card)
        out["rollout"] = {
            "homolog": status.homolog,
            "production": status.production,
            "pending": [i["item"] for i in status.items if i["state"] != "ok"],
            "items": status.items,
        }
        try:
            done = subprocess.run(
                ["git", "describe", "--tags", "--always"], cwd=c.config.root, capture_output=True, text=True, timeout=10
            )
            out["version"] = done.stdout.strip()
        except (OSError, subprocess.TimeoutExpired):
            out["version"] = ""
    return out


def grant(c, card: str, action: str, targets: list[str] | None, value: str | None) -> None:
    """The developer chose it in a dialog of the mod (Claude Code shows it; no agent answers it): leave the grant the
    regular command spends, so every rule of that command still applies."""
    from ...domain.grants import Grant

    if c.env.get("ORCH_AGENT"):
        raise ModError("agents do not decide: the orchestrator (ORCH_AGENT) runs this process")
    if action not in ("approve", "commit", "verdict", "accept", "deploy", "validate"):
        raise ModError(f"unknown decision: {action}")
    c.grants.issue(Grant(card, action, "claude-code mod", tuple(targets) if targets else None, value))


# ------------------------------------------------------------------------------------------- the developer's decisions
def approve(c, card: str, target: str | None) -> list[str]:
    """The developer pressed Aprovar in the band and confirmed in the dialog: approve what waits (or one target)."""
    if c.env.get("ORCH_AGENT"):
        raise ModError("agents do not approve: the orchestrator (ORCH_AGENT) runs this process")
    use_case = c.approve()
    targets = [target] if target else [t for t, _ in use_case.pending(card)]
    if not targets:
        raise ModError(f"nothing of {card} is waiting for a developer")
    lines = []
    for item in targets:
        for result in use_case.execute(card, item, agent_session=False, via="claude-code"):
            lines.append(f"skipped: {result.target}" if result.skipped else f"approved: {result.target}")
    return lines


def answer(c, card: str, question: str, text: str) -> str:
    """The developer chose an option (or typed) in the Claude Code dialog of /clarify: record exactly that."""
    if c.env.get("ORCH_AGENT"):
        raise ModError("agents do not answer: the orchestrator (ORCH_AGENT) runs this process")
    if not (text or "").strip():
        raise ModError("empty answer")
    pending = c.answer_question().execute(card, question.upper(), text, False, None)
    return f"answered: {pending.question.id} in {pending.document}"


# ------------------------------------------------------------------------------------------------ terminal usage
def _usage_path(c) -> Path:
    return c.config.orch_dir / "cache" / USAGE_FILE


def _usage_all(c) -> dict:
    try:
        data = json.loads(_usage_path(c).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def usage_of(c, card: str) -> dict:
    return _usage_all(c).get(str(card).upper()) or {}


def record_usage(c, card: str, numbers: dict, model: str | None) -> dict:
    """One turn of the developer's Claude Code session on a card, added to the card's totals (local, not committed)."""
    data = _usage_all(c)
    total = data.setdefault(str(card).upper(), {"turns": 0, **{k: 0 for k in USAGE_FIELDS}, "models": {}})
    total["turns"] = int(total.get("turns") or 0) + 1
    for key in USAGE_FIELDS:
        total[key] = int(total.get(key) or 0) + max(0, int(numbers.get(key) or 0))
    if model:
        models = total.setdefault("models", {})
        models[model] = int(models.get(model) or 0) + 1
    day = c.clock.now()[:10]  # by day too, for the pane's Usage tab (today, 7 and 30 days, a sprint)
    days = total.setdefault("days", {})
    days[day] = int(days.get(day) or 0) + sum(
        max(0, int(numbers.get(k) or 0)) for k in ("tokens_in", "tokens_out", "cache_read", "cache_write")
    )
    path = _usage_path(c)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return total


# ------------------------------------------------------------------------------------------------ commit message
def commit_context(c, session: str | None) -> dict:
    """What the mod sends to the quick model for /orch-commit-msg: the prompt, the trace prefix and a fallback line."""
    from ...infrastructure import commit_message
    from ...infrastructure.git_panel import GitPanel

    panel = GitPanel(c.config.root)
    files, diff = panel.diff_for_message()
    if not files:
        return {"files": [], "prompt": "", "prefix": "", "fallback": ""}
    pending = []
    if not session:
        for card in c.repo.cards():
            found = c.commit_changes().pending(card)
            if found:
                pending.append(found.message)
    prefix = commit_message.prefix_for(session, pending, panel.status()["branch"])
    return {
        "files": files,
        "prefix": prefix,
        "fallback": commit_message.fallback(files),
        "prompt": commit_message.PROMPT.format(files=", ".join(files[:40]), diff=diff),
    }


# ----------------------------------------------------------------------------------------------------- install
@dataclass(frozen=True)
class Installed:
    marketplace: Path
    version: str


def home_dir(env: dict | None = None) -> Path:
    from ...infrastructure.workspace import config_home

    return config_home(env) / "claude-mod"


def claude_version(claude: str = "claude") -> tuple[int, ...] | None:
    try:
        out = subprocess.run([claude, "--version"], capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return None
    head = (out.stdout or "").strip().split(" ")[0]
    try:
        return tuple(int(p) for p in head.split("."))
    except ValueError:
        return None


def _claude(args: list[str], claude: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [claude, "plugin", *args], capture_output=True, text=True, timeout=180, stdin=subprocess.DEVNULL
    )


def installed_version(claude: str = "claude") -> str | None:
    """The version of orch-studio Claude Code has for the user, or None."""
    try:
        done = _claude(["list", "--json"], claude)
        plugins = json.loads(done.stdout or "[]")
    except (OSError, subprocess.TimeoutExpired, ValueError):
        return None
    items = plugins if isinstance(plugins, list) else plugins.get("plugins") or plugins.get("installed") or []
    for item in items:
        if isinstance(item, dict) and (item.get("id") == PLUGIN_ID or item.get("name") in (PLUGIN_ID, PLUGIN)):
            return str(item.get("version") or "?")
    return None


def install(env: dict | None = None, claude: str = "claude") -> Installed:
    """Copy the marketplace to a stable folder and install (or update) the plugin for the user."""
    if not shutil.which(claude):
        raise ModError("Claude Code is not on PATH (install it, then run: orch mod install)")
    version = claude_version(claude)
    if version is not None and version < MIN_CLAUDE:
        raise ModError(
            f"Claude Code {'.'.join(map(str, version))} has no mods; update it to "
            f"{'.'.join(map(str, MIN_CLAUDE))} or later (claude update), then run: orch mod install"
        )
    _claude(["uninstall", "sdd-studio@sdd-kit", "--scope", "user", "--yes"], claude)  # 2.0.0: the mod of sdd-kit
    _claude(["marketplace", "remove", "sdd-kit"], claude)
    target = home_dir(env)
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(MARKETPLACE_DIR, target, ignore=shutil.ignore_patterns("__pycache__", "types", "node_modules"))
    known = _claude(["marketplace", "list", "--json"], claude)
    if MARKETPLACE in (known.stdout or ""):
        step = _claude(["marketplace", "update", MARKETPLACE], claude)
    else:
        step = _claude(["marketplace", "add", str(target), "--scope", "user"], claude)
    if step.returncode != 0:
        raise ModError(f"claude plugin marketplace: {(step.stderr or step.stdout).strip()[-400:]}")
    if installed_version(claude):
        step = _claude(["update", PLUGIN_ID, "--scope", "user", "--yes"], claude)
    else:
        step = _claude(["install", PLUGIN_ID, "--scope", "user", "--yes"], claude)
    if step.returncode != 0:
        raise ModError(f"claude plugin install: {(step.stderr or step.stdout).strip()[-400:]}")
    return Installed(target, VERSION)


def uninstall(env: dict | None = None, claude: str = "claude") -> bool:
    if not shutil.which(claude):
        return False
    removed = _claude(["uninstall", PLUGIN_ID, "--scope", "user"], claude).returncode == 0
    _claude(["marketplace", "remove", MARKETPLACE], claude)
    target = home_dir(env)
    if target.exists():
        shutil.rmtree(target)
    return removed
