"""Skills on disk (.claude/skills/<name>/) and their release registry (.orch/skills.lock.json)."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict
from pathlib import Path

from ..domain.skills import RegisteredSkill, SkillFiles, SkillRelease
from . import markdown

CHANGELOG = "CHANGELOG.md"
# The version lives in `metadata.version`, the field Claude Code leaves to your own tools (a top-level `version:`
# is ignored by Claude Code and refused by claude.ai and the Skills API). An old top-level line is still read.
_VERSION_LINE = re.compile(r"^[ \t]*version:.*$", re.M)


def with_version(text: str, version: str) -> str:
    """The SKILL.md with `metadata.version` set (a top-level `version:` moves under `metadata:`)."""
    fm, body = markdown.split(text)
    lines = [l for l in fm.splitlines() if not re.match(r"^version\s*:", l)]
    for i, line in enumerate(lines):
        if re.match(r"^metadata\s*:\s*$", line):
            j = i + 1
            while j < len(lines) and lines[j].startswith((" ", "\t")):
                if re.match(r"^\s+version\s*:", lines[j]):
                    lines[j] = f"  version: {version}"
                    break
                j += 1
            else:
                lines.insert(i + 1, f"  version: {version}")
            break
    else:
        lines += ["metadata:", f"  version: {version}"]
    return "---\n" + "\n".join(lines) + "\n---\n" + body


class FileSkillCatalog:
    def __init__(self, directory: Path):
        self._dir = directory

    def names(self) -> list[str]:
        if not self._dir.is_dir():
            return []
        return sorted(p.name for p in self._dir.iterdir() if (p / "SKILL.md").is_file())

    def files(self, name: str) -> SkillFiles | None:
        folder = self._dir / name
        skill = folder / "SKILL.md"
        if not skill.is_file():
            return None
        fm = markdown.parse(skill.read_text(encoding="utf-8")).frontmatter
        return SkillFiles(
            name,
            str(fm["version"]) if fm.get("version") is not None else None,
            str(fm.get("description") or ""),
            self._hash(folder),
        )

    @staticmethod
    def _hash(folder: Path) -> str:
        digest = hashlib.sha256()
        for path in sorted(p for p in folder.rglob("*") if p.is_file() and p.name != CHANGELOG):
            text = path.read_bytes()
            if path.name == "SKILL.md":
                text = _VERSION_LINE.sub("version:", text.decode("utf-8")).replace("\r\n", "\n").encode("utf-8")
            digest.update(str(path.relative_to(folder)).encode() + b"\0" + text + b"\0")
        return digest.hexdigest()

    def set_version(self, name: str, version: str) -> None:
        path = self._dir / name / "SKILL.md"
        path.write_text(with_version(path.read_text(encoding="utf-8"), version), encoding="utf-8")

    def add_changelog(self, name: str, release: SkillRelease) -> None:
        path = self._dir / name / CHANGELOG
        current = path.read_text(encoding="utf-8") if path.exists() else f"# Changelog: {name}\n"
        head, _, rest = current.partition("\n")
        entry = (
            f"\n## {release.version} ({release.released_at[:10]}, {release.released_by})\n\n{release.note.strip()}\n"
        )
        path.write_text(head + "\n" + entry + rest, encoding="utf-8")


class JsonSkillRegistry:
    def __init__(self, path: Path):
        self._path = path

    def load(self) -> dict[str, RegisteredSkill]:
        if not self._path.exists():
            return {}
        data = json.loads(self._path.read_text(encoding="utf-8"))
        return {
            name: RegisteredSkill(name, [SkillRelease(**r) for r in entry.get("history", [])])
            for name, entry in data.get("skills", {}).items()
        }

    def save(self, name: str, release: SkillRelease) -> None:
        skills = self.load()
        skills.setdefault(name, RegisteredSkill(name)).history.append(release)
        data = {
            "skills": {
                n: {"version": s.current.version, "sha256": s.current.sha256, "history": [asdict(r) for r in s.history]}
                for n, s in sorted(skills.items())
                if s.current
            }
        }
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
