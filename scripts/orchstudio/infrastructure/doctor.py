"""`orch doctor`: is this machine and this repository ready for the flow and for Claude Code?

Each check says what it found and, when it fails, how to fix it. Secrets are only checked for presence.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

INSTALL_CLAUDE = (
    "install Claude Code: curl -fsSL https://claude.ai/install.sh | bash (macOS, Linux, WSL) · "
    "brew install --cask claude-code · winget install Anthropic.ClaudeCode; then run claude once to log in"
)
SUBAGENTS = ("orch-reviewer", "orch-auditor", "orch-analyst")
HOOK_EVENTS = ("SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop")


from ..domain.health import Check


def _version(argv: list[str]) -> str | None:
    if not shutil.which(argv[0]):
        return None
    try:
        out = subprocess.run(argv, capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return (out.stdout or out.stderr).strip().splitlines()[0] if out.returncode == 0 else None


def machine_checks(vcs=None, env: dict | None = None) -> list[Check]:
    """This terminal: valid for every repository, fixed once."""
    py = sys.version_info
    m = {"scope": "machine"}
    checks = [
        Check(
            "python",
            "Python",
            py >= (3, 10),
            f"{py.major}.{py.minor}.{py.micro} ({sys.executable})",
            "install Python 3.10 or newer (python.org, brew install python, winget install Python.Python.3.12), "
            "then run install.sh again",
            **m,
        )
    ]
    git = _version(["git", "--version"])
    checks.append(
        Check(
            "git",
            "git",
            bool(git),
            git or "not found",
            "install git (git-scm.com · brew install git · winget install Git.Git)",
            **m,
        )
    )
    if git and vcs is not None:
        checks.append(_git_user(vcs))
    claude = _version(["claude", "--version"])
    checks.append(
        Check("claude", "Claude Code", bool(claude), claude or "not found on PATH", INSTALL_CLAUDE, required=False, **m)
    )
    if claude and not (env or {}).get("ORCH_NO_MOD"):
        checks.append(_mod_check())
    checks.append(_web_ui_check())
    return checks


def _web_ui_check() -> Check:
    from .web_ui import WEB_UI_BUILD_FIX, web_ui_built

    built = web_ui_built()
    return Check(
        "web-ui",
        "Orch Studio web app",
        built,
        "built in this install" if built else "not built in this install",
        WEB_UI_BUILD_FIX,
        scope="machine",
        how="manual",
        required=False,
    )


def _git_user(vcs) -> Check:
    """The developer: orch signs every record with git's user.name and user.email, never with the system account."""
    name, email = vcs.user_name().strip(), vcs.user_email().strip()
    missing = [k for k, v in (("user.name", name), ("user.email", email)) if not v]
    fix = " && ".join(
        f'git config --global {k} "{"Your Name" if k == "user.name" else "you@company.com"}"' for k in missing
    )
    detail = f"{name} <{email}>" if not missing else f"{', '.join(missing)} not set: orch signs everything with them"
    return Check(
        "git-user",
        "git user",
        not missing,
        detail + ("" if not missing else " (or Settings › Profile in the studio)"),
        fix,
        scope="machine",
    )


def _mod_check() -> Check:
    """The orch-studio mod: the flow inside the Claude Code session (band, commands without tokens)."""
    from .. import VERSION
    from ..interface import claude_mod

    m = {"scope": "machine", "required": False, "key": "mod", "name": "orch-studio mod"}
    version = claude_mod.claude_version()
    if version is not None and version < claude_mod.MIN_CLAUDE:
        return Check(
            ok=False,
            detail=f"Claude Code {'.'.join(map(str, version))} has no mods",
            fix="claude update, then: orch mod install",
            how="manual",
            **m,
        )
    installed = claude_mod.installed_version()
    if not installed:
        return Check(ok=False, detail=f"{claude_mod.PLUGIN_ID} not installed", fix="orch mod install", how="auto", **m)
    if installed != VERSION:
        return Check(
            ok=False,
            detail=f"{claude_mod.PLUGIN_ID} {installed}, orch {VERSION}",
            fix="orch mod install",
            how="auto",
            **m,
        )
    return Check(ok=True, detail=f"{claude_mod.PLUGIN_ID} {installed}", how="", **m)


def _settings_hooks(path: Path) -> tuple[bool, str]:
    if not path.is_file():
        return False, "missing"
    try:
        hooks = json.loads(path.read_text(encoding="utf-8")).get("hooks", {})
    except json.JSONDecodeError as error:
        return False, f"invalid JSON: {error}"
    wired = [e for e in HOOK_EVENTS if "orch hook" in json.dumps(hooks.get(e, []))]
    missing = [e for e in HOOK_EVENTS if e not in wired]
    return not missing, ("all orch hooks wired" if not missing else f"missing orch hooks: {', '.join(missing)}")


def _files_check(root: Path) -> Check:
    from ..domain import renames
    from . import project_files

    skills = root / ".claude" / "skills"
    left = sorted(n for n in (*project_files.RETIRED_SKILLS, *renames.SKILLS) if (skills / n).is_dir()) + sorted(
        f"{a} (subagent)" for a in renames.AGENTS if (root / ".claude" / "agents" / f"{a}.md").is_file()
    )
    stale = project_files.outdated(root)
    parts = ([f"{len(stale)} Orch Studio file(s) of another version"] if stale else []) + (
        [f"left Orch Studio: {', '.join(left)}"] if left else []
    )
    return Check(
        "files",
        "Orch Studio files",
        not parts,
        "; ".join(parts) or "same as this orch",
        "orch init --update-files",
        how="auto",
    )


# What the agents need to know before writing: without it they guess the architecture and the conventions.
ANALYZED_BLOCKS = ("project", "architecture", "conventions")
CONTEXT_LABEL = {"project": "what the system does", "architecture": "architecture", "conventions": "conventions"}


def _context_check(container, root: Path) -> Check:
    """The project's context for the agents (AGENTS.md filled by the init skill). orch keeps running without it, but
    no new card and no new session starts: the analysis is what lets the agents understand the code first."""
    from .project_scanner import FileProjectScanner

    if FileProjectScanner(root).scan().empty:
        return Check(
            "context",
            "project context",
            True,
            "no code yet: the agents learn it as the cards add code",
            required=False,
            how="",
        )
    missing = (
        list(ANALYZED_BLOCKS)
        if not (root / "AGENTS.md").is_file()
        else [b for b in container.agents.empty_blocks() if b in ANALYZED_BLOCKS]
    )
    return Check(
        "context",
        "project context",
        not missing,
        "AGENTS.md describes the system, the architecture and the conventions"
        if not missing
        else f"missing in AGENTS.md: {', '.join(CONTEXT_LABEL[b] for b in missing)}",
        "Analyze the project on the project's Home (or /orch-init in Claude Code)",
        required=False,
        how="manual",
    )


def repository_checks(container) -> list[Check]:
    root = container.config.root
    if not (root / ".orch").is_dir():
        return [
            Check(
                "repository",
                "repository",
                False,
                f"{root} has no .orch/: only this machine was checked",
                "inside a repository: orch init --claude",
                required=False,
            )
        ]
    checks = [Check("repository", "repository", True, str(root), how="")]
    agents_md = root / "AGENTS.md"
    checks.append(
        Check(
            "agents-md",
            "AGENTS.md",
            agents_md.is_file(),
            "present" if agents_md.is_file() else "missing",
            "orch init",
            how="auto",
            required=False,
        )
    )
    claude_md = root / "CLAUDE.md"
    linked = claude_md.is_file() and "@AGENTS.md" in claude_md.read_text(encoding="utf-8")
    checks.append(_context_check(container, root))
    checks.append(
        Check(
            "claude-md",
            "CLAUDE.md",
            linked,
            "imports @AGENTS.md" if linked else "missing or without @AGENTS.md",
            "orch init --claude",
            how="auto",
            required=False,
        )
    )
    checks.append(_files_check(root))
    ok, detail = _settings_hooks(root / ".claude" / "settings.json")
    checks.append(Check("hooks", "Claude Code hooks", ok, detail, "orch init --update-files", how="auto"))
    missing = [a for a in SUBAGENTS if not (root / ".claude" / "agents" / f"{a}.md").is_file()]
    checks.append(
        Check(
            "subagents",
            "review subagents",
            not missing,
            "all present" if not missing else f"missing: {', '.join(missing)}",
            "orch init --update-files",
            how="auto",
        )
    )
    try:
        problems = container.skill_versions.check()
        detail = "every change released" if not problems else f"{len(problems)} problem(s)"
    except (TypeError, ValueError, KeyError) as error:  # a registry edited by hand: reported, not a crash
        problems, detail = [error], f".orch/skills.lock.json cannot be read: {error}"
    checks.append(Check("skills", "skill releases", not problems, detail, "orch skills check"))
    agent = container.config.orchestrator["agent"]["command"][0]
    policy = container.model_policy
    checks.append(
        Check(
            "models",
            "models",
            True,
            ", ".join(f"{p}={m}" for p, m in policy.by_phase.items()) or "the agent's default",
            how="",
        )
    )
    checks.append(
        Check(
            "agent",
            "agent command",
            bool(shutil.which(agent)),
            agent,
            INSTALL_CLAUDE if agent == "claude" else f"install {agent} or change orchestrator.agent.command",
            required=False,
        )
    )
    from ..application.use_cases.developers import today

    sprints = container.sprints()
    current = sprints.current()
    broken = sprints.invalid()
    if broken:
        checks.append(
            Check("sprint", "sprint", False, "; ".join(broken), "fix sprints (orch sprint add / orch sprint edit …)")
        )
    elif current:
        checks.append(Check("sprint", "sprint", True, f"{current.id} ({current.start} → {current.end})", how=""))
    else:
        nxt = sprints.suggestion()
        checks.append(
            Check(
                "sprint",
                "sprint",
                False,
                f"none covers {today(container.clock).isoformat()}: every card is created in a sprint",
                f"orch sprint add --start {nxt['start']} --days {nxt['days']}",
                how="partial",
            )
        )
    in_git = container.vcs.is_repository()
    checks.append(
        Check(
            "git-repository",
            "git repository",
            in_git,
            "yes" if in_git else "no",
            'git init && git add -A && git commit -m "initial"  (each build step is a commit; the '
            "review compares base_ref..head_ref)",
        )
    )
    config = container.config
    suites, tools = sorted(config.test_suites), sorted(config.code_analysis.get("tools") or {})
    skipped = config.not_applicable()
    checks.append(
        Check(
            "test-suites",
            "test suites",
            bool(suites),
            ", ".join(suites) or "none for this repository",
            "configure test_suites in .orch/config.json with this stack's test command "
            "(results: exit_code when the runner writes no JUnit report)",
            required=False,
        )
    )
    checks.append(
        Check(
            "static-analysis",
            "static analysis",
            True,
            ", ".join(tools) or "none (the review runs without a code scan)",
            required=False,
            how="",
        )
    )
    if skipped:
        checks.append(Check("stack", "not for this stack", True, "; ".join(skipped), required=False, how=""))
    tracker = container.config.tracker
    env = container.env
    if tracker["kind"] == "none":
        checks.append(Check("tracker", "tracker", True, "none (the card id is the local id)", required=False, how=""))
    else:
        needed = [tracker["url_env"], tracker["token_env"]]
        missing_env = [v for v in needed if not env.get(v)]
        checks.append(
            Check(
                "tracker",
                "tracker",
                not missing_env,
                tracker["kind"] if not missing_env else f"{tracker['kind']}: missing {', '.join(missing_env)}",
                "set them as environment variables or masked CI/CD variables",
                required=False,
            )
        )
    sonar = container.config.code_analysis.get("sonarqube") or {}
    if sonar:
        missing_env = [v for v in ("SONAR_HOST_URL", "SONAR_TOKEN") if not env.get(v)]
        checks.append(
            Check(
                "sonarqube",
                "SonarQube",
                not missing_env,
                "configured" if not missing_env else f"missing {', '.join(missing_env)}",
                "set them in the environment",
                required=False,
            )
        )
    checks.append(_mcp_check(container))
    from .rag_doctor import rag_doctor

    checks.extend(rag_doctor(root))
    return checks


# ------------------------------------------------------------------ fixes
# Each fix returns what it did. "auto" fixes run with --fix; "partial" ones only after the developer confirms
# the suggestion (confirm(question) -> bool).


def _update_files(container, confirm) -> str:
    notes = container.init_repository().execute(False, True)
    return "orch init --update-files" + (f": {notes[1]}" if len(notes) > 1 else "")


def _init_claude(container, confirm) -> str:
    container.init_repository().execute(True, False)
    return "orch init --claude"


def _mod(container, confirm) -> str:
    from ..interface import claude_mod

    done = claude_mod.install(container.env)
    return f"orch mod install: orch-studio {done.version}"


def _sprint(container, confirm) -> str | None:
    nxt = container.sprints().suggestion()
    question = f"Open {nxt['name']} from {nxt['start']} to {nxt['end']} ({nxt['days']} working days)?"
    if not confirm(question):
        return None
    sprint = container.sprints().add(start=nxt["start"], days=nxt["days"])
    return f"{sprint.name} opened ({sprint.start} → {sprint.end})"


FIXES = {
    "files": _update_files,
    "hooks": _update_files,
    "subagents": _update_files,
    "agents-md": _init_claude,
    "claude-md": _init_claude,
    "mod": _mod,
    "sprint": _sprint,
}


def run_doctor(container) -> list[Check]:
    return machine_checks(container.vcs, container.env) + repository_checks(container)


def _mcp_check(container) -> Check:
    """The MCP servers the agents of this project use: a server that is on but cannot answer (a key not set, a login
    missing, an error) is left out of every agent run until it is fixed. Never blocks orch."""
    try:
        registry = container.mcp()
        servers = [s for s in registry.servers() if registry.policy(s.name).enabled]
        problems = []
        for server in servers:
            status = registry.status(server)
            if status == "missing_key":
                problems.append(f"{server.name}: not set {', '.join(registry.missing_vars(server))}")
            elif status == "needs_login":
                problems.append(f"{server.name}: sign in with /mcp in Claude Code")
            elif status == "error":
                problems.append(f"{server.name}: {registry.last_test(server.name).get('error') or 'error'}")
            elif status == "untested":
                problems.append(f"{server.name}: not tested yet")
    except (OSError, ValueError) as error:
        return Check("mcp", "MCP servers", False, f"cannot read the MCP servers: {error}", required=False)
    if not servers:
        return Check("mcp", "MCP servers", True, "none in use by the agents", required=False, how="")
    return Check(
        "mcp",
        "MCP servers",
        not problems,
        f"{len(servers)} in use, all answering" if not problems else "; ".join(problems),
        "MCP in Orch Studio (the rail), or orch mcp test <name>",
        required=False,
        how="manual",
    )
