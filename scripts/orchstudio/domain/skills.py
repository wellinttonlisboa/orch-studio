"""Skill versioning: every change to a skill is released as a new semantic version by a developer.

A skill is a folder with SKILL.md (and optional resources). Its content hash ignores the `version:` line, so the
hash says whether the instructions changed and the version says whether that change was released.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from enum import Enum

_SEMVER = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
BUMPS = ("major", "minor", "patch")


@dataclass(frozen=True, order=True)
class SemVer:
    major: int
    minor: int
    patch: int

    @classmethod
    def parse(cls, text) -> "SemVer":
        match = _SEMVER.match(str(text or "").strip())
        if not match:
            raise ValueError(f"not a semantic version: {text!r} (use MAJOR.MINOR.PATCH)")
        return cls(*(int(g) for g in match.groups()))

    @classmethod
    def valid(cls, text) -> bool:
        return bool(_SEMVER.match(str(text or "").strip()))

    def bump(self, kind: str) -> "SemVer":
        if kind == "major":
            return SemVer(self.major + 1, 0, 0)
        if kind == "minor":
            return SemVer(self.major, self.minor + 1, 0)
        if kind == "patch":
            return SemVer(self.major, self.minor, self.patch + 1)
        raise ValueError(f"bump must be one of: {', '.join(BUMPS)}")

    def __str__(self) -> str:
        return f"{self.major}.{self.minor}.{self.patch}"


@dataclass(frozen=True)
class SkillRelease:
    version: str
    sha256: str
    released_at: str
    released_by: str
    bump: str
    note: str
    commit: str = ""
    previous: str | None = None


@dataclass
class RegisteredSkill:
    name: str
    history: list[SkillRelease] = field(default_factory=list)

    @property
    def current(self) -> SkillRelease | None:
        return self.history[-1] if self.history else None

    def versions(self) -> set[str]:
        return {r.version for r in self.history}


@dataclass(frozen=True)
class SkillFiles:
    """What is on disk now."""
    name: str
    version: str | None
    description: str
    sha256: str


class SkillState(str, Enum):
    RELEASED = "released"              # disk == registry
    CHANGED = "changed"                # instructions changed, no release yet
    VERSION_MISMATCH = "version_mismatch"  # version edited by hand, without a release
    UNREGISTERED = "unregistered"      # new skill never released
    MISSING = "missing"                # registered but the folder is gone


@dataclass(frozen=True)
class SkillStatus:
    name: str
    state: SkillState
    disk_version: str | None
    released_version: str | None

    @property
    def ok(self) -> bool:
        return self.state is SkillState.RELEASED


def status_of(files: SkillFiles | None, registered: RegisteredSkill | None, name: str) -> SkillStatus:
    current = registered.current if registered else None
    if files is None:
        return SkillStatus(name, SkillState.MISSING, None, current.version if current else None)
    if current is None:
        return SkillStatus(name, SkillState.UNREGISTERED, files.version, None)
    if files.sha256 != current.sha256:
        return SkillStatus(name, SkillState.CHANGED, files.version, current.version)
    if files.version != current.version:
        return SkillStatus(name, SkillState.VERSION_MISMATCH, files.version, current.version)
    return SkillStatus(name, SkillState.RELEASED, files.version, current.version)


def next_release(files: SkillFiles, registered: RegisteredSkill | None, bump: str, note: str, when: str, who: str,
                 commit: str) -> SkillRelease:
    """The release a developer asks for. First release keeps the version on disk (default 1.0.0)."""
    if not note.strip():
        raise ValueError("a release needs a note saying what changed and why")
    current = registered.current if registered else None
    if current is None:
        version = str(SemVer.parse(files.version)) if SemVer.valid(files.version) else "1.0.0"
        return SkillRelease(version, files.sha256, when, who, "initial", note, commit, None)
    if files.sha256 == current.sha256:
        raise ValueError(f"{files.name} has no changes since {current.version}")
    version = str(SemVer.parse(current.version).bump(bump))
    return SkillRelease(version, files.sha256, when, who, bump, note, commit, current.version)
