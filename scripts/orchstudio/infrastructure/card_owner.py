"""Dono do card: e-mail git (minúsculo) gravado no artefato de entrada e nos eventos."""

from __future__ import annotations

import subprocess
from pathlib import Path

from ..domain.identity import developer_id


def owner_from_events(events: list[dict]) -> str:
    for e in reversed(events):
        if e.get("type") == "owner" and e.get("user"):
            return developer_id(str(e["user"]))
    created = next((e for e in events if e.get("type") == "create"), {})
    return developer_id(str(created.get("user") or ""))


def owner_name(owner: str, events: list[dict], team: dict) -> str:
    if owner and team.get(owner, {}).get("name"):
        return str(team[owner]["name"])
    for e in reversed(events):
        if e.get("type") in ("owner", "create") and developer_id(str(e.get("user") or "")) == owner:
            actor = str(e.get("actor") or "").strip()
            if actor:
                return actor
    return ""


def read_entry_owner(entry: dict | None) -> str:
    if not entry:
        return ""
    raw = entry.get("owner") or entry.get("owner_email") or ""
    return developer_id(str(raw))


def derive_owner_from_git(repo_root: Path, card: str, env: dict | None = None) -> str:
    """Primeiro commit que tocou specs/<card>/ (cards antigos sem evento create com user)."""
    rel = f"specs/{card}"
    try:
        proc = subprocess.run(
            ["git", "-C", str(repo_root), "log", "--reverse", "--format=%ae", "--", rel],
            capture_output=True,
            text=True,
            timeout=30,
            env=env,
        )
        for line in proc.stdout.splitlines():
            email = developer_id(line.strip())
            if email:
                return email
    except (OSError, subprocess.TimeoutExpired):
        pass
    return ""


def resolve_owner(
    entry: dict | None,
    events: list[dict],
    *,
    repo_root: Path | None = None,
    card: str = "",
    env: dict | None = None,
) -> str:
    from_entry = read_entry_owner(entry)
    if from_entry:
        return from_entry
    from_events = owner_from_events(events)
    if from_events:
        return from_events
    if repo_root and card:
        return derive_owner_from_git(repo_root, card, env)
    return ""


def backfill_entry_owner(repo, card: str, email: str) -> bool:
    """Grava owner no frontmatter da entrada se ainda não existir. Retorna True se alterou o arquivo."""
    if not email:
        return False
    task = repo.load(card)
    entry = task.entry
    if not entry or read_entry_owner(entry):
        return False
    target = task.entry_kind.value
    from .markdown import update_frontmatter

    name = repo.target_file(card, target)
    text = repo.read(card, target)
    repo.write(card, name, update_frontmatter(text, {"owner": email}))
    return True


def backfill_sprint_ref(repo, card: str, sprint) -> bool:
    """Copia referência da sprint (id, nome, datas) para o frontmatter da entrada."""
    if sprint is None:
        return False
    task = repo.load(card)
    if not task.entry:
        return False
    target = task.entry_kind.value
    from .markdown import update_frontmatter

    text = repo.read(card, target)
    updates = {
        "sprint_id": sprint.id,
        "sprint_name": sprint.name,
        "sprint_start": sprint.start,
        "sprint_end": sprint.end,
    }
    fm = task.entry
    if all(str(fm.get(k) or "") == str(v) for k, v in updates.items()):
        return False
    repo.write(card, target, update_frontmatter(text, updates))
    return True


def sprint_ref_from_entry(entry: dict | None) -> dict | None:
    if not entry or not entry.get("sprint_id"):
        return None
    return {
        "id": str(entry["sprint_id"]),
        "name": str(entry.get("sprint_name") or ""),
        "start": str(entry.get("sprint_start") or ""),
        "end": str(entry.get("sprint_end") or ""),
    }
