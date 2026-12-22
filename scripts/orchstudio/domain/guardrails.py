"""What an agent may never do in a repository that follows the flow, as pure rules.

Claude Code hooks (orch hook ...) apply them before a tool runs, so the rule holds inside every session, not only
when the engine is called. The engine keeps its own checks too: a hook can be disabled, the engine cannot.
"""

from __future__ import annotations

import fnmatch
import re
import shlex

# In a shared document the keys of each part carry its prefix (design_status, test_design_approved_by...).
APPROVAL_LINE = re.compile(r"^\s*(?:[a-z_]+_)?(status:\s*approved|approved_by:\s*\S|approved_at:\s*\S)", re.MULTILINE)

# Files only the engine writes. Pattern -> why.
ENGINE_FILES = {
    ".orch/skills.lock.json": "skill versions change only with orch skills release, run by a developer",
    ".orch/orch.db": "the SQLite index is rebuilt by orch index",
    "specs/*/.state/*": "the card's control files (journals, lock, test runs, code scans, trace) are written by the engine",
    "specs/*/evidence/*": "evidence is written by orch verify and orch test-run",
    ".orch/grants/*": "approval grants come only from the developer's own action in the chat",
    "docs/adr/*": "ADRs are accepted by a developer in Orch Studio; agents propose them with orch knowledge propose",
    ".claude/rules/*": "project rules and memories are accepted by a developer in Orch Studio; agents propose them with "
    "orch knowledge propose",
    ".orch/mcp.json": "which MCP servers and tools the agents use is chosen by a developer in Orch Studio (MCP) or with "
    "orch mcp",
    ".mcp.json": "MCP servers of the project are added by a developer in Orch Studio (MCP) or with orch mcp",
    ".orch/context/principles.md": "the project's principles change only by a developer: edit, raise the version and say "
    "why in the commit; an agent records the question instead",
}

# git commands that put work into the history: an agent never runs them, a developer commits with orch commit.
GIT_WRITE = re.compile(r"(?:^|[;&|(]\s*|\s)git\s+(?:-C\s+\S+\s+)?(?:commit|push|merge|rebase|cherry-pick|revert)\b")

# orch subcommands a session driven by an agent must not run.
DEVELOPERS_ONLY = {
    "approve": "only a developer approves: ask with the question 'Aprovar <card> (...)?' and wait for the choice, "
    "or the developer types /orch-approve <card>",
    "deploy": "only a developer records a deploy: ask 'Deploy de <card>?' and wait for the choice",
    "commit": "only a developer commits what an agent wrote: ask 'Commitar <card> (...)?' and wait for the choice; "
    "agents never run git commit",
    "validate": "only the developer validates in homologação: ask 'Validação de <card>?' and wait for the choice",
    "verdict": "only a developer chooses the verdict: ask 'Veredito de <card>?' and wait for the choice",
    "accept": "only a developer accepts findings: ask 'Aceitar quais achados de <card>?' and wait for the choice",
    "answer": "the answer must be exactly the option label the developer chose or the text they typed (not a "
    "description or a rewrite); put any detail in the artifact itself",
    "skills release": "only a developer releases a skill version, in their own terminal",
    "serve": "Orch Studio is the developer's app: they start orch serve in their own terminal",
    "mcp": "MCP servers and the tools agents may call are a developer's choice, in Orch Studio or their own terminal",
    "mod": "orch mod is the door of the developer's Claude Code mod (orch-studio), not a command for agents: "
    "use orch next, orch lint and the other orch commands",
}


def _norm(path: str) -> str:
    path = path.replace("\\", "/")
    while path.startswith("./"):
        path = path[2:]
    return path


def approval_markers(text: str) -> int:
    return len(APPROVAL_LINE.findall(text or ""))


def adds_approval(before: str, after: str) -> bool:
    """True when the new text approves something the old text did not."""
    return approval_markers(after) > approval_markers(before)


ACCEPTED_FINDING = re.compile(r"\[accepted\]", re.IGNORECASE)
VERDICT_LINE = re.compile(r"^\s*verdict:[ \t]*(\S*)[ \t]*$", re.MULTILINE)


def accepts_findings(before: str, after: str) -> bool:
    """True when the new text accepts a finding the old text did not (only orch accept may do that)."""
    return len(ACCEPTED_FINDING.findall(after or "")) > len(ACCEPTED_FINDING.findall(before or ""))


def changes_verdict(before: str, after: str) -> bool:
    """True when a verdict already written is replaced (the skill proposes it once; only orch verdict changes it)."""
    old = [v for v in VERDICT_LINE.findall(before or "") if v]
    new = [v for v in VERDICT_LINE.findall(after or "") if v]
    return bool(old) and bool(new) and old[0] != new[0]


def engine_file(relative_path: str) -> str | None:
    path = _norm(relative_path)
    for pattern, reason in ENGINE_FILES.items():
        if fnmatch.fnmatch(path, pattern) or fnmatch.fnmatch(path, pattern + "/*"):
            return reason
    return None


def _orch_invocations(command: str) -> list[list[str]]:
    """Every `orch ...` call in a shell line, split on ; && || and pipes."""
    calls = []
    for part in re.split(r"&&|\|\||;|\||\n", command or ""):
        try:
            words = shlex.split(part)
        except ValueError:
            words = part.split()
        while words and "=" in words[0] and not words[0].startswith("-"):
            words = words[1:]  # VAR=value prefixes
        if words and words[0].rsplit("/", 1)[-1] in ("orch", "orch.py"):
            calls.append(words[1:])
        elif len(words) > 1 and words[0].rsplit("/", 1)[-1].split(".")[0] in ("python", "python3", "py"):
            script = next((i for i, w in enumerate(words[1:], 1) if w.endswith("orch.py")), None)
            if script is not None:
                calls.append(words[script + 1 :])
    return calls


GRANTS_DIR = re.compile(r"\.orch[/\\]+grants", re.IGNORECASE)


VALUE_OPTIONS = {
    "--reason",
    "--text",
    "--artifact",
    "--until",
    "--note",
    "--bump",
    "--skill",
    "--phase",
    "--version",
    "--task",
    "--env",
    "--evidence",
    "--flag",
    "--rollout",
    "--pipeline",
    "--outcome",
    "--mode",
    "--budget",
    "--max-activities",
    "--title",
    "--type",
    "--severity",
    "--size",
}


def positionals(args: list[str]) -> list[str]:
    """Positional words of an orch subcommand (after its name), skipping options and their values."""
    out, skip = [], False
    for word in args[1:]:
        if skip:
            skip = False
            continue
        if word.startswith("--"):
            skip = "=" not in word and word in VALUE_OPTIONS
            continue
        out.append(word)
    return out


def _option(args: list[str], name: str) -> str | None:
    for i, word in enumerate(args):
        if word == name and i + 1 < len(args):
            return args[i + 1]
        if word.startswith(name + "="):
            return word.split("=", 1)[1]
    return None


def developer_decision(args: list[str]) -> tuple[str, str | None, list[str], str | None] | None:
    """(action, card, targets, value) when the orch call needs a developer's decision; None otherwise."""
    name, pos = (args[0] if args else ""), positionals(args)
    card = pos[0].upper() if pos else None
    if name == "approve" and "--dry-run" not in args:
        return "approve", card, pos[1:2], None
    if name == "commit":
        return "commit", card, [], None
    if name == "deploy":
        env = (_option(args, "--env") or "").lower()
        return (
            "deploy",
            card,
            [],
            {
                "homologacao": "homolog",
                "homologação": "homolog",
                "staging": "homolog",
                "hml": "homolog",
                "prod": "production",
                "producao": "production",
                "produção": "production",
            }.get(env, env),
        )
    if name == "validate":
        return (
            "validate",
            card,
            [("REGRESSION" if w.lower().startswith("regress") else w.upper()) for w in pos[1:]],
            None,
        )
    if name == "verdict":
        return "verdict", card, [], pos[1] if len(pos) > 1 else None
    if name == "accept":
        return "accept", card, pos[1:], None
    if name == "answer" and _option(args, "--text") is not None:
        return "answer", card, [], _option(args, "--text")
    return None


PLUGIN_CHANGE = re.compile(
    r"\bclaude\s+(plugin|mcp)\s+(install|uninstall|enable|disable|add|add-json|remove|marketplace|login)\b", re.I
)
KEYCHAIN_READ = re.compile(
    r"(security\s+(find|dump)-\S*(password|keychain)|secret-tool\s+(lookup|search)|cmdkey\s|Get-StoredCredential)",
    re.I,
)


def forbidden_command(command: str, permits=None, agent: bool = False) -> str | None:
    """Why the command is refused, or None.

    permits(action, card, targets, value) says whether the developer decided this in the chat a moment ago (see
    domain/grants.py); without it every decision that belongs to a developer is refused."""
    if GRANTS_DIR.search(command or ""):
        return ENGINE_FILES[".orch/grants/*"]
    if agent and PLUGIN_CHANGE.search(command or ""):  # a plugin can bring hooks: only a developer installs one
        return DEVELOPERS_ONLY["mcp"]
    if agent and KEYCHAIN_READ.search(command or ""):  # the MCP secrets reach the servers, never an agent's eyes
        return DEVELOPERS_ONLY["mcp"]
    if agent and GIT_WRITE.search(command or ""):  # an agent of the flow; in their own chat the developer decides
        return DEVELOPERS_ONLY["commit"]
    for args in _orch_invocations(command):
        if args[:2] == ["skills", "release"]:
            return DEVELOPERS_ONLY["skills release"]
        if args[:1] == ["serve"]:
            return DEVELOPERS_ONLY["serve"]
        if args[:1] == ["mod"]:
            return DEVELOPERS_ONLY["mod"]
        if args[:1] == ["mcp"] and len(args) > 1 and args[1] not in ("list", "test"):
            return DEVELOPERS_ONLY["mcp"]
        decision = developer_decision(args)
        if decision and not (permits and decision[1] and permits(*decision)):
            return DEVELOPERS_ONLY[decision[0]]
    return None


def outside_allowed(relative_path: str, allowed: list[str]) -> bool:
    path = _norm(relative_path)
    return bool(allowed) and not any(fnmatch.fnmatch(path, pattern) for pattern in allowed)
