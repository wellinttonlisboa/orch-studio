"""Rewrite a repository to the names of 1.21.0, 1.22.0 and 2.0.0 (domain/renames.py). Idempotent: run by --update-kit.

2.0.0: sdd-kit became Orch Studio. move_home() and move_repository() move what the old names left on disk the first
time orch runs (~/.config/sdd, .sdd/); migrate() then renames skills, subagents and settings with the kit update."""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

from ..domain import renames

_FRONT = re.compile(r"\A---\n(.*?)\n---\n", re.S)
_SKILL_LINE = re.compile(r"^(\w*skill:[ \t]*)([\w-]+)[ \t]*$", re.M)
_KEY_FIELDS = ("key", "activity")
_ARTIFACT_FIELDS = ("artifact", "target")


LEGACY_DIR, LEGACY_DB = ".sdd", "sdd.db"


def move_home(home: Path) -> bool:
    """~/.config/sdd -> ~/.config/orch (projects, the local database, the update check), once."""
    old = home.parent / "sdd"
    if home.name != "orch" or home.exists() or not old.is_dir():
        return False
    shutil.move(str(old), str(home))
    if (home / LEGACY_DB).exists() and not (home / "orch.db").exists():
        (home / LEGACY_DB).rename(home / "orch.db")
    return True


def move_repository(root: Path) -> list[str]:
    """.sdd/ -> .orch/ (with its index sdd.db -> orch.db) and the lines of .gitignore, once. Commit the move."""
    old, new = root / LEGACY_DIR, root / ".orch"
    if not old.is_dir() or old.is_symlink():
        return []
    notes = []
    if not new.exists():
        old.rename(new)
        notes.append(".sdd/ -> .orch/")
    else:
        for child in old.iterdir():
            if not (new / child.name).exists():
                child.rename(new / child.name)
        shutil.rmtree(old)
        notes.append(".sdd/ removed (.orch/ already there)")
    for db in new.glob(LEGACY_DB + "*"):
        db.rename(new / db.name.replace(LEGACY_DB, "orch.db", 1))
    config = new / "config.json"
    if config.is_file():
        text = config.read_text(encoding="utf-8")
        if ".sdd/" in text:
            config.write_text(text.replace(".sdd/", ".orch/"), encoding="utf-8")
    gitignore = root / ".gitignore"
    if gitignore.is_file():
        lines = gitignore.read_text(encoding="utf-8").splitlines()
        moved = [line.replace(".sdd/", ".orch/").replace(LEGACY_DB, "orch.db") for line in lines]
        kept = [line for n, line in enumerate(moved) if line not in moved[:n] or not line.strip()]
        if kept != lines:
            gitignore.write_text("\n".join(kept) + "\n", encoding="utf-8")
            notes.append(".gitignore: .sdd/ -> .orch/")
    return notes


def migrate(root: Path) -> list[str]:
    """What changed, one line per kind of change; empty when the repository already uses the new names."""
    notes: list[str] = move_repository(root)
    notes += _skill_folders(root)
    notes += _registry(root)
    notes += _templates(root)
    notes += _agents(root)
    cards = _cards_dir(root)
    artifacts = logs = 0
    if cards.is_dir():
        moved = 0
        for path in list(cards.glob("*/*.md")):
            new = renames.DOCUMENTS.get(path.name)
            if new and not (path.parent / new).exists():
                path.rename(path.parent / new)
                moved += 1
        if moved:
            notes.append(f"renamed {moved} card file(s): design.md -> plan.md")
        for path in cards.rglob("*.md"):
            artifacts += _artifact(path)
        for path in cards.rglob("*.jsonl"):
            logs += _log(path)
    if artifacts:
        notes.append(f"renamed skills in the front matter of {artifacts} artifact(s)")
    if logs:
        notes.append(f"renamed skills and activity keys in {logs} event log(s)")
    notes += _config(root)
    notes += _settings(root)
    return notes


def _cards_dir(root: Path) -> Path:
    try:
        raw = json.loads((root / ".orch" / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raw = {}
    return root / str(raw.get("cards_dir") or "specs")


def _skill_folders(root: Path) -> list[str]:
    notes = []
    skills = root / ".claude" / "skills"
    for old, new in renames.SKILLS.items():
        folder = skills / old
        if not folder.is_dir():
            continue
        if (skills / new).exists():
            shutil.rmtree(folder)
            notes.append(f".claude/skills/{old}/ removed (now {new})")
        else:
            folder.rename(skills / new)
            notes.append(f".claude/skills/{old}/ -> .claude/skills/{new}/")
    return notes


def _registry(root: Path) -> list[str]:
    path = root / ".orch" / "skills.lock.json"
    try:
        lock = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    skills = lock.get("skills") or {}
    moved = [old for old in renames.SKILLS if old in skills]
    for old in moved:
        entry = skills.pop(old)
        skills.setdefault(renames.skill(old), entry)
    if not moved:
        return []
    path.write_text(json.dumps(lock, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return [f".orch/skills.lock.json: {', '.join(f'{o} -> {renames.skill(o)}' for o in moved)}"]


def _artifact(path: Path) -> int:
    text = path.read_text(encoding="utf-8")
    match = _FRONT.match(text)
    if not match:
        return 0
    front = _SKILL_LINE.sub(lambda m: m.group(1) + renames.skill(m.group(2)), match.group(1))
    for old, new in renames.FIELDS.items():
        front = re.sub(rf"^{old}:", f"{new}:", front, flags=re.M)
    for old, new in renames.FIELD_PREFIXES.items():
        front = re.sub(rf"^{old}(\w+):", lambda m: f"{new}{m.group(1)}:", front, flags=re.M)
    front = re.sub(r"^(\w*artifact:[ \t]*)([\w-]+)[ \t]*$", lambda m: m.group(1) + renames.artifact(m.group(2)),
                   front, flags=re.M)
    if front == match.group(1):
        return 0
    path.write_text(f"---\n{front}\n---\n" + text[match.end():], encoding="utf-8")
    return 1


def _event(value):
    if isinstance(value, dict):
        out = {}
        for key, item in value.items():
            if key == "skill" and isinstance(item, str):
                item = renames.skill(item)
            elif key in _ARTIFACT_FIELDS and isinstance(item, str):
                item = renames.artifact(item)
            elif key in ("targets", "artifacts") and isinstance(item, list):
                item = [renames.artifact(v) if isinstance(v, str) else v for v in item]
            elif key in _KEY_FIELDS and isinstance(item, str):
                item = renames.activity_key(item)
            out[key] = _event(item)
        return out
    if isinstance(value, list):
        return [_event(v) for v in value]
    return value


def _log(path: Path) -> int:
    lines = path.read_text(encoding="utf-8").splitlines()
    out, changed = [], False
    for line in lines:
        try:
            record = json.loads(line)
        except ValueError:
            out.append(line)
            continue
        renamed = _event(record)
        if renamed != record:
            changed = True
            out.append(json.dumps(renamed, ensure_ascii=False))
        else:
            out.append(line)
    if changed:
        path.write_text("\n".join(out) + ("\n" if lines else ""), encoding="utf-8")
    return int(changed)


def _config(root: Path) -> list[str]:
    path = root / ".orch" / "config.json"
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    models = ((raw.get("orchestrator") or {}).get("agent") or {}).get("models")
    if not isinstance(models, dict):
        return []
    before = json.dumps(models, sort_keys=True)
    if isinstance(models.get("by_skill"), dict):
        models["by_skill"] = {renames.skill(k): v for k, v in models["by_skill"].items()}
    if isinstance(models.get("by_activity"), dict):
        models["by_activity"] = {renames.activity_key(k): v for k, v in models["by_activity"].items()}
    if json.dumps(models, sort_keys=True) == before:
        return []
    path.write_text(json.dumps(raw, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return [".orch/config.json: model rules use the new skill names"]


def _settings(root: Path) -> list[str]:
    """Skill(spec) and the like in the permissions of .claude/settings.json."""
    path = root / ".claude" / "settings.json"
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return []
    new = re.sub(r"Skill\(([\w-]+)\)", lambda m: f"Skill({renames.skill(m.group(1))})", text)
    new = _without_sdd(new)
    if new == text:
        return []
    path.write_text(new, encoding="utf-8")
    return [".claude/settings.json: skill permissions use the new names"]


def _without_sdd(text: str) -> str:
    """Permission rules and hooks of the old `sdd` command go: the kit adds the same ones for `orch`."""
    try:
        data = json.loads(text)
    except ValueError:
        return text
    old = re.compile(r"^(Bash\(sdd[ )]|sdd )")
    for kind, rules in (data.get("permissions") or {}).items():
        if isinstance(rules, list):
            data["permissions"][kind] = [r for r in rules if not (isinstance(r, str) and old.match(r))]
    for event, groups in list((data.get("hooks") or {}).items()):
        if not isinstance(groups, list):
            continue
        kept = []
        for group in groups:
            hooks = [h for h in group.get("hooks", []) if not old.match(str(h.get("command", "")))]
            if hooks:
                kept.append({**group, "hooks": hooks})
        data["hooks"][event] = kept
    out = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    return text if json.loads(out) == json.loads(text) else out


def _agents(root: Path) -> list[str]:
    """The kit's subagents under their old name go (the kit adds the new ones)."""
    notes = []
    for old, new in renames.AGENTS.items():
        legacy = root / ".claude" / "agents" / f"{old}.md"
        if legacy.is_file():
            legacy.unlink()
            notes.append(f".claude/agents/{old}.md removed (now {new})")
    return notes


def _templates(root: Path) -> list[str]:
    """The kit's own templates under their old name go (the kit adds the new ones); the team's overrides move."""
    notes = []
    for old, new in renames.TEMPLATES.items():
        legacy = root / ".orch" / "templates" / old
        if legacy.is_file():
            legacy.unlink()
            notes.append(f".orch/templates/{old} removed (now {new})")
        override = root / ".orch" / "overrides" / "templates" / old
        if override.is_file() and not override.with_name(new).exists():
            override.rename(override.with_name(new))
            text = override.with_name(new).read_text(encoding="utf-8")
            override.with_name(new).write_text(re.sub(r"^artifact:[ \t]*design[ \t]*$", "artifact: analysis", text,
                                                      flags=re.M), encoding="utf-8")
            notes.append(f".orch/overrides/templates/{old} -> {new}")
    return notes
