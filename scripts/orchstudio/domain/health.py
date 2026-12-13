"""What orch doctor finds: each check, where it applies and how it gets fixed.

- scope: "machine" applies to every repository of this terminal (Python, git, the git user, Claude Code, the mod)
  and is fixed once; "repo" belongs to one repository (Orch Studio files, hooks, sprint, test suites).
- required: a required check that fails is a pending item, and orch runs no command until it is fixed.
- how: "auto" (orch fixes it with --fix), "partial" (orch fixes it after the developer confirms what it suggests, such as
  the dates of the first sprint), "manual" (the developer runs the command in `fix`), "" (nothing to fix).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, replace

SCOPES = ("machine", "repo")
HOWS = ("auto", "partial", "manual", "")


@dataclass(frozen=True)
class Check:
    key: str
    name: str
    ok: bool
    detail: str
    fix: str = ""
    required: bool = True
    scope: str = "repo"
    how: str = "manual"
    fixed: str = ""  # what --fix did, when it did something

    @property
    def pending(self) -> bool:
        return not self.ok and self.required

    @property
    def warning(self) -> bool:
        return not self.ok and not self.required

    def with_fix(self, note: str) -> Check:
        return replace(self, fixed=note)

    def to_dict(self) -> dict:
        return asdict(self)


# Checks that do not stop orch but stop new work: while one fails, no new card and no new session starts.
WORK_CHECKS = ("context",)


def pending(checks: list[Check]) -> list[Check]:
    return [c for c in checks if c.pending]


def warnings(checks: list[Check]) -> list[Check]:
    return [c for c in checks if c.warning]


def blocked_message(items: list[dict], when: str = "") -> list[str]:
    """The lines a refused command prints: each pending item with where it is and the way out."""
    lines = [f"orch is stopped: {len(items)} pending item(s)" + (f" (checked {when})" if when else "")]
    for item in items:
        where = "machine" if item.get("scope") == "machine" else "repository"
        fix = item.get("fix") or ""
        if item.get("how") in ("auto", "partial"):
            fix = "orch doctor --fix" + (f"   ({fix})" if fix else "")
        lines.append(f"  x {where:<10} {item.get('name', ''):<22} {fix}")
    lines.append("Fix them and run: orch doctor   (orch doctor --fix solves what it can)")
    return lines
