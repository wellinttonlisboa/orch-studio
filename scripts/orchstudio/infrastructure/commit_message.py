"""The ✨ of the commit box: a commit message in the flow's pattern, written from the diff.

The pattern: the trace prefix, then one short line in Portuguese saying what the change does.
- a session: `#SESSION-3: renomeia Saldo para Balance`
- a card's task waiting at its commit gate: `#600 TASK-1: valida o limite de saque`
- a branch named after a card (feature/WALLET-7-saque): `#WALLET-7: …`
The line comes from a quick, cheap model reading the diff; without an agent, it lists what changed.
Only text comes back: the developer reviews it and commits.
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from .git_panel import GitPanel

PROMPT = """Escreva a mensagem de commit desta mudança: UMA linha, em português, com até 72 caracteres, começando por
um verbo na terceira pessoa do presente (ex.: "renomeia Saldo para Balance", "valida o limite de saque antes do
débito"), sem prefixo, sem ponto final, sem aspas e sem explicar nada. Responda só com a linha.

Arquivos: {files}

Diff:
{diff}"""

CARD_IN_BRANCH = re.compile(r"(?:^|/)([A-Z][A-Z0-9]+-\d+|\d{2,})(?:[-_/]|$)")


def prefix_for(session: str | None, pending: list[str], branch: str) -> str:
    """The trace prefix: the session, else the one card task waiting for its commit, else the card of the branch."""
    if session:
        return f"#{session}: "
    if len(pending) == 1 and ":" in pending[0]:
        return pending[0].split(":", 1)[0].strip() + ": "
    match = CARD_IN_BRANCH.search(branch or "")
    return f"#{match.group(1)}: " if match else ""


def fallback(files: list[str]) -> str:
    names = [Path(f).name for f in files]
    if not names:
        return "atualiza o projeto"
    return "atualiza " + ", ".join(names[:3]) + (f" e mais {len(names) - 3}" if len(names) > 3 else "")


def clean(line: str) -> str:
    line = (line or "").strip().splitlines()[0] if (line or "").strip() else ""
    line = re.sub(r"^#\S+(\s+TASK-\d+)?:\s*", "", line.strip().strip('"').strip("`").strip())
    return line.rstrip(".")[:100]


def suggest(
    root: Path,
    agent_command: list[str],
    env: dict,
    session: str | None = None,
    pending: list[str] | None = None,
    timeout: int = 90,
) -> dict:
    panel = GitPanel(root)
    files, diff = panel.diff_for_message()
    if not files:
        return {"message": "", "prefix": "", "generated": False, "error": "nothing changed"}
    branch = panel.status()["branch"]
    prefix = prefix_for(session, pending or [], branch)
    line, generated = (
        _ask(root, agent_command, env, PROMPT.format(files=", ".join(files[:40]), diff=diff), timeout),
        True,
    )
    if not line:
        line, generated = fallback(files), False
    return {"message": prefix + line, "prefix": prefix, "generated": generated, "error": ""}


def _ask(root: Path, command: list[str], env: dict, prompt: str, timeout: int) -> str:
    """One quick turn of the agent, with no tools: it only reads the prompt and answers with the line."""
    if not command:
        return ""
    if Path(command[0]).name == "claude":
        argv = [
            command[0],
            "-p",
            prompt,
            "--output-format",
            "json",
            "--model",
            "haiku",
            "--max-turns",
            "1",
            "--disallowedTools",
            "Bash",
            "Edit",
            "Write",
            "MultiEdit",
            "NotebookEdit",
            "WebFetch",
            "WebSearch",
        ]
    else:  # another agent command (the tests' stand-in): the configured command with the prompt in place
        argv = [
            part.format(prompt=prompt, skill="commit-message", card="commit-message", step="", mode="", model="haiku")
            for part in command
        ]
    try:
        done = subprocess.run(
            argv,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=timeout,
            stdin=subprocess.DEVNULL,
            env={
                **env,
                "ORCH_AGENT": "1",
                "ORCH_CARD": "commit-message",
                "ORCH_SKILL": "commit-message",
                "ORCH_PROMPT": prompt,
            },
        )
    except (OSError, subprocess.TimeoutExpired):
        return ""
    if done.returncode != 0:
        return ""
    text = done.stdout.strip()
    for raw in reversed(text.splitlines()):
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict) and payload.get("result"):
            return clean(str(payload["result"]))
    return clean(text)
