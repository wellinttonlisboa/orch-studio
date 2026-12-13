"""The files a repository receives from the kit: templates, context, configuration, the skills (flow skills and
the /orch-* skills developers call in Claude Code), the review subagents, the Claude Code settings (hooks and
permissions) and the CI jobs.

Installed with pip, they ship inside the package (orchstudio/assets). Run from a checkout of the kit, they are read
straight from the kit's own folders, so there is a single source of truth.
"""

from __future__ import annotations

from pathlib import Path

# relative path in the kit -> relative path in the target repository
ASSET_ROOTS: dict[str, str] = {
    ".orch/config.json": ".orch/config.json",
    ".orch/skills.lock.json": ".orch/skills.lock.json",
    ".orch/templates": ".orch/templates",
    ".orch/context": ".orch/context",
    ".claude/skills": ".claude/skills",
    ".claude/agents": ".claude/agents",
    ".claude/settings.json": ".claude/settings.json",
    "ci/gitlab-ci.yml": ".orch/ci/gitlab-ci.yml",
}

# Updated by "orch init --update-kit": shared by every repository. Configuration, context and the skill
# registry belong to the repository and are never overwritten.
UPDATABLE = (".orch/templates/", ".claude/skills/", ".claude/agents/", ".orch/ci/")

# Merged, never overwritten: the repository keeps its own entries and gains the ones of the kit.
MERGED = (".claude/settings.json",)

# The team's own versions of kit files: --update-kit installs these instead of the kit's, so a template or a skill
# the team changed survives every update. `.orch/overrides/<folder>/<path>` stands for `<installed folder>/<path>`:
# .orch/overrides/templates/feature.md replaces .orch/templates/feature.md, .orch/overrides/skills/review/SKILL.md
# replaces .claude/skills/review/SKILL.md. A skill with an override keeps the repository's own version in the lock.
OVERRIDES = ".orch/overrides"
OVERRIDE_ROOTS = {
    ".orch/templates/": "templates/",
    ".claude/skills/": "skills/",
    ".claude/agents/": "agents/",
    ".orch/ci/": "ci/",
}


def override_for(repo_root: Path, target: str) -> Path | None:
    for prefix, folder in OVERRIDE_ROOTS.items():
        if target.startswith(prefix):
            path = repo_root / OVERRIDES / folder / target[len(prefix) :]
            return path if path.is_file() else None
    return None


def overridden_skills(repo_root: Path) -> set[str]:
    folder = repo_root / OVERRIDES / "skills"
    return {p.name for p in folder.iterdir() if p.is_dir()} if folder.is_dir() else set()


# Kit skills that left the kit: --update-kit removes them from the repository (and from its skill registry).
# They are commands of the orch-studio mod now: they run without a turn of Claude, so they spend no tokens.
RETIRED_SKILLS = (
    "sdd-next",
    "sdd-lint",
    "sdd-trace",
    "sdd-report",
    "sdd-doctor",
    "clarify",
    "sdd-new",
    "sdd-reject",
    "sdd-workflow",
    "sdd-tracker",
    "sdd-test-run",
    "sdd-code-scan",
    "sdd-verify",
    "sdd-skills",
    "sdd-run",
)

PACKAGED = Path(__file__).resolve().parents[1] / "assets"
CHECKOUT = Path(__file__).resolve().parents[3]


def source_root() -> Path | None:
    if PACKAGED.is_dir():
        return PACKAGED
    if (CHECKOUT / ".orch" / "templates").is_dir():
        return CHECKOUT
    return None


def is_kit_source(path: Path) -> bool:
    """A copy of orch-studio itself (the folder install.sh runs from), not a project: orch init never writes into it, or
    the project files it writes (stack, settings, team) would ship to every project in the next install."""
    path = Path(path)
    return (
        (path / "scripts" / "orchstudio" / "__init__.py").is_file()
        and (path / "install.sh").is_file()
        and (path / "setup.py").is_file()
    )


KIT_SOURCE_MESSAGE = (
    "{path} is the orch-studio itself (where install.sh runs), not a project: orch init does not run "
    "here. Open or prepare the repositories of your applications instead"
)


def _shipped_skills(root: Path) -> set[str] | None:
    """The skills the kit ships: the ones of its registry. A folder left in a copy of the kit by an older version
    (a copy made over another keeps the files that left) is not a kit skill and never reaches a repository."""
    import json

    try:
        return set(json.loads((root / LOCK).read_text(encoding="utf-8"))["skills"])
    except (OSError, ValueError, KeyError, TypeError):
        return None


def _left_the_kit(root: Path, target: str, skills: set[str] | None) -> bool:
    from ..domain import renames

    if target.startswith(".claude/skills/"):
        name = target.split("/")[2]
        return name in RETIRED_SKILLS or name in renames.SKILLS or (skills is not None and name not in skills)
    if target.startswith(".orch/templates/"):
        return target.split("/", 2)[2] in renames.TEMPLATES
    if target.startswith(".claude/agents/"):
        return target.split("/", 2)[2].removesuffix(".md") in renames.AGENTS
    return False


def unreleased_skills(root: Path) -> list[str]:
    """The kit's skills whose files differ from the kit's own registry: changed and not released yet. An update would
    hand them to every repository with a registry that does not describe them, and the next update would take back
    whatever a repository released on top of them."""
    import json

    from .skills import FileSkillCatalog

    try:
        lock = json.loads((root / LOCK).read_text(encoding="utf-8"))["skills"]
    except (OSError, ValueError, KeyError, TypeError):
        return []
    catalog = FileSkillCatalog(root / ".claude" / "skills")
    out = []
    for name, entry in sorted(lock.items()):
        files = catalog.files(name)
        current = (entry.get("history") or [entry])[-1]  # the registry's current release is the last of its history
        if files is not None and (files.sha256 != current.get("sha256") or files.version != current.get("version")):
            out.append(name)
    return out


def iter_assets(root: Path):
    """Yield (path inside the kit, path in the target repository) for every kit file."""
    skills = _shipped_skills(root)
    for source, target in ASSET_ROOTS.items():
        path = root / source
        if path.is_file():
            yield path, target
        elif path.is_dir():
            for file in sorted(
                p for p in path.rglob("*") if p.is_file() and "__pycache__" not in p.parts and p.name != ".DS_Store"
            ):
                destination = f"{target}/{file.relative_to(path).as_posix()}"
                if not _left_the_kit(root, destination, skills):
                    yield file, destination


def merge_settings(current: str, kit: str) -> str | None:
    """Add the kit's permission rules and hook groups to a Claude Code settings file. None when nothing changes."""
    import json

    try:
        mine = json.loads(current)
    except json.JSONDecodeError:
        return None  # a broken file is the team's to fix; orch doctor reports it
    theirs, before = json.loads(kit), json.dumps(mine, sort_keys=True)
    mine.setdefault("$schema", theirs.get("$schema"))
    permissions = mine.setdefault("permissions", {})
    for kind, rules in theirs.get("permissions", {}).items():
        existing = permissions.setdefault(kind, [])
        existing += [r for r in rules if r not in existing]
    hooks = mine.setdefault("hooks", {})
    for event, groups in theirs.get("hooks", {}).items():
        present = hooks.setdefault(event, [])
        known = {(g.get("matcher"), h.get("command")) for g in present for h in g.get("hooks", [])}
        present += [g for g in groups if any((g.get("matcher"), h.get("command")) not in known for h in g["hooks"])]
    after = json.dumps(mine, sort_keys=True)
    return None if after == before else json.dumps(mine, ensure_ascii=False, indent=2) + "\n"


LOCK = ".orch/skills.lock.json"


def prune_skill_permissions(repo_root: Path) -> str | None:
    """Skill(x) rules of .claude/settings.json for skills the repository no longer has (left the kit or renamed),
    and repeated rules, go. Plugin skills (plugin:skill) and the rest of the file stay."""
    import json

    path = repo_root / ".claude" / "settings.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    skills = repo_root / ".claude" / "skills"
    gone: list[str] = []
    changed = False
    for kind, rules in (data.get("permissions") or {}).items():
        if not isinstance(rules, list):
            continue
        kept: list = []
        for rule in rules:
            name = rule[6:-1] if isinstance(rule, str) and rule.startswith("Skill(") and rule.endswith(")") else None
            if name and ":" not in name and "*" not in name and not (skills / name).is_dir():
                gone.append(name)
                continue
            if rule in kept:
                changed = True
                continue
            kept.append(rule)
        if len(kept) != len(rules):
            data["permissions"][kind] = kept
    if not gone and not changed:
        return None
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return ".claude/settings.json" + (
        f" (rules of skills that left: {', '.join(sorted(set(gone)))})" if gone else " (repeated rules removed)"
    )


def merge_lock(current: str, kit: str, update: bool, keep: set[str] = frozenset()) -> str | None:
    """Bring the kit's skill releases into the repository lock (dropping retired kit skills on update).
    None when nothing changes.

    Skills the repository lacks always get the kit's entry (their files are always added). With --update-kit, whose
    skill files are overwritten by the kit's, each kit skill also takes the kit's current version, and the kit
    releases missing from its history are appended, so the history keeps the repository's own releases too."""
    import json

    try:
        mine, theirs = json.loads(current), json.loads(kit)
    except json.JSONDecodeError:
        return None
    before = json.dumps(mine, sort_keys=True)
    skills = mine.setdefault("skills", {})
    if update:
        for name in RETIRED_SKILLS:
            skills.pop(name, None)
    for name, entry in theirs.get("skills", {}).items():
        own = skills.get(name)
        if own is None:
            skills[name] = entry
            continue
        if not update or own.get("sha256") == entry.get("sha256") or name in keep:
            continue
        known = {h.get("version") for h in own.get("history", [])}
        own.setdefault("history", []).extend(h for h in entry.get("history", []) if h.get("version") not in known)
        own["version"], own["sha256"] = entry["version"], entry["sha256"]
    after = json.dumps(mine, sort_keys=True)
    return None if after == before else json.dumps(mine, ensure_ascii=False, indent=2) + "\n"


class PackagedKit:
    """Copies the kit files into a repository: missing files always, shared files on request."""

    def __init__(self, root: Path | None = None):
        self._root = root if root is not None else source_root()

    def original(self, target: str, repo_root: Path | None = None) -> str | None:
        """The kit's own text of a file the kit installs (to tell an untouched file from one the team edited).
        None when the kit lives inside the repository itself: then there is no separate original to compare."""
        for source, path in iter_assets(self._root):
            if path == target:
                if repo_root is not None and source.resolve() == (repo_root / target).resolve():
                    return None
                return source.read_text(encoding="utf-8", errors="replace")
        return None

    def unreleased(self) -> list[str]:
        return unreleased_skills(self._root) if self._root is not None else []

    def install(self, repo_root: Path, update: bool) -> tuple[list[str], list[str]]:
        if self._root is None:
            return [], []
        added, updated = [], []
        if update:
            from . import renames

            updated += renames.migrate(repo_root)  # the skill names of 1.21.0, before the kit's files land
        for source, target in iter_assets(self._root):
            destination = repo_root / target
            override = override_for(repo_root, target)
            content = (override or source).read_bytes()
            if target == LOCK and destination.exists():
                merged = merge_lock(
                    destination.read_text(encoding="utf-8"),
                    content.decode("utf-8"),
                    update,
                    overridden_skills(repo_root),
                )
                if merged is not None:
                    destination.write_text(merged, encoding="utf-8")
                    updated.append(target)
                continue
            if target in MERGED and destination.exists():
                merged = merge_settings(destination.read_text(encoding="utf-8"), content.decode("utf-8"))
                if merged is not None:
                    destination.write_text(merged, encoding="utf-8")
                    updated.append(target)
                continue
            if not destination.exists():
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(content)
                added.append(target)
            elif update and target.startswith(UPDATABLE) and destination.read_bytes() != content:
                destination.write_bytes(content)
                updated.append(target + (f" (from {OVERRIDES})" if override else ""))
        if update:
            import shutil

            for name in RETIRED_SKILLS:
                folder = repo_root / ".claude" / "skills" / name
                if folder.is_dir():
                    shutil.rmtree(folder)
                    updated.append(f".claude/skills/{name}/ (removed: now a command of the orch-studio mod)")
            note = prune_skill_permissions(repo_root)
            if note:
                updated.append(note)
        return added, updated


def outdated(repo_root: Path, root: Path | None = None) -> list[str]:
    """The kit files of a repository that differ from this kit's (or are missing): what orch init --update-kit
    would write. Configuration, context and the merged files are the repository's and never count."""
    root = root if root is not None else source_root()
    if root is None:
        return []
    out = []
    for source, target in iter_assets(root):
        if not target.startswith(UPDATABLE):
            continue
        destination = repo_root / target
        try:
            same = destination.read_bytes() == (override_for(repo_root, target) or source).read_bytes()
        except OSError:
            same = False
        if not same:
            out.append(target)
    return out
