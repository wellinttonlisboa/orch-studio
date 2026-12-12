"""What a task changed in the code, read from git: its commits, the range they cover, and each file before and after."""
from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

FLOW_PATHS = ("specs/", ".orch/", ".claude/", "AGENTS.md", "CLAUDE.md")
MAX_FILE_BYTES = 400_000
SEP = "\x1f"


@dataclass(frozen=True)
class Commit:
    sha: str
    short: str
    subject: str
    date: str
    author: str
    files: tuple[str, ...]


@dataclass
class ChangeSet:
    base: str = ""                       # commit before the task's first commit ("" = empty tree)
    head: str = ""                       # last commit of the task
    commits: list[Commit] = field(default_factory=list)
    files: dict[str, tuple[str | None, str | None]] = field(default_factory=dict)  # path -> (before, after)
    uncommitted: list[str] = field(default_factory=list)   # task files changed in the working tree after head
    how: str = ""                        # how the commits were picked, shown to the developer
    binary: list[str] = field(default_factory=list)


class GitChangeSource:
    def __init__(self, root: Path):
        self._root = root

    def _git(self, *args: str) -> str:
        try:
            out = subprocess.run(["git", *args], cwd=self._root, capture_output=True, timeout=60)
        except (OSError, subprocess.SubprocessError):
            return ""
        return out.stdout.decode("utf-8", errors="replace") if out.returncode == 0 else ""

    def _blob(self, rev: str, path: str) -> str | None:
        if not rev:
            return None
        try:
            out = subprocess.run(["git", "show", f"{rev}:{path}"], cwd=self._root, capture_output=True, timeout=60)
        except (OSError, subprocess.SubprocessError):
            return None
        if out.returncode != 0:
            return None
        return out.stdout[:MAX_FILE_BYTES].decode("utf-8", errors="replace") if b"\x00" not in out.stdout[:8000] \
            else "\x00binary"

    def _log(self, *args: str) -> list[Commit]:
        text = self._git("log", f"--format=%x1e%H{SEP}%h{SEP}%s{SEP}%aI{SEP}%an", "--name-only", *args)
        commits = []
        for chunk in text.split("\x1e"):
            if not chunk.strip():
                continue
            head, _, names = chunk.partition("\n")
            parts = head.split(SEP)
            if len(parts) < 5:
                continue
            files = tuple(n.strip() for n in names.splitlines() if n.strip())
            commits.append(Commit(parts[0], parts[1], parts[2], parts[3], parts[4], files))
        return commits

    def _commit(self, ref: str) -> str:
        return self._git("rev-parse", "--verify", "-q", f"{ref}^{{commit}}").strip() if ref else ""

    def _working(self, path: str) -> str | None:
        file = self._root / path
        if not file.is_file():
            return None
        data = file.read_bytes()[:MAX_FILE_BYTES]
        return "\x00binary" if b"\x00" in data[:8000] else data.decode("utf-8", errors="replace")

    def status(self) -> dict[str, str]:
        """git status --porcelain as path -> the two-letter code (XY: index, working tree; ?? untracked)."""
        out = {}
        for line in self._git("status", "--porcelain", "--untracked-files=all").splitlines():
            if len(line) > 3:
                out[line[3:].split(" -> ")[-1].strip().strip('"')] = line[:2]
        return out

    def working_tree(self) -> ChangeSet:
        """Everything changed and not committed: HEAD against the disk, the files of the flow left out."""
        change = ChangeSet(how="working tree")
        if self._git("rev-parse", "--is-inside-work-tree").strip():
            self._working_tree(change, set(self.status()))
        return change

    def _working_tree(self, change: ChangeSet, dirty: set[str]) -> None:
        """What is changed and not committed yet (a task waiting for the developer's commit): HEAD against the disk."""
        head = self._commit("HEAD")
        for path in sorted(p for p in dirty if p and not p.startswith(FLOW_PATHS)):
            before = self._blob(head, path) if head else None
            after = self._working(path)
            change.uncommitted.append(path)
            if "\x00binary" in (before, after):
                change.binary.append(path)
            elif before != after:
                change.files[path] = (before, after)
        if change.uncommitted and not change.commits:
            change.how = "working tree (not committed yet)"

    def collect(self, card: str, since: str, targets: list[str], base_ref: str = "", head_ref: str = "") -> ChangeSet:
        """The task's change: the review's base..head when it names real commits (a head that is not a commit, such
        as "working-tree", means the files as they are now); else the commits citing the card; else the commits since
        the task started that touch the files the plan names. Files come from the diff of that range."""
        change = ChangeSet()
        if not self._git("rev-parse", "--is-inside-work-tree").strip():
            change.how = "not a git repository"
            return change
        base, head = self._commit(base_ref), self._commit(head_ref)
        if base:
            change.base, change.head = base, head
            change.commits = list(reversed(self._log(f"{base}..{head or 'HEAD'}")))
            change.how = f"review range {base_ref}..{head_ref or 'HEAD'}" + ("" if head else " (working tree)")
        else:
            pattern = re.compile(rf"(^|[^\w-]){re.escape(card)}([^\w]|$)", re.IGNORECASE)
            recent = self._log(*([f"--since={since}"] if since else []))
            commits = [c for c in recent if pattern.search(c.subject)]
            change.how = f"commits citing {card}"
            if not commits and targets:
                wanted = [t.strip("/") for t in targets]
                touches = lambda f: any(f == t or f.endswith("/" + t) or t.endswith("/" + f) or  # noqa: E731
                                        f.startswith(t + "/") for t in wanted)
                commits = [c for c in recent if any(touches(f) for f in c.files)]
                change.how = "commits since the task started that touch the plan's files"
            commits = [c for c in commits if any(not f.startswith(FLOW_PATHS) for f in c.files)]
            change.commits = list(reversed(commits))
            if change.commits:
                change.base = self._git("rev-parse", "--verify", "-q", f"{change.commits[0].sha}^").strip()
                change.head = change.commits[-1].sha
        range_args = [change.base] + ([change.head] if change.head else [])
        if change.base:
            names = self._git("diff", "--name-only", *range_args).splitlines()
        else:  # the task starts at the first commit of the repository, or has no commit yet
            names = sorted({f for c in change.commits for f in c.files})
        paths = sorted({n.strip() for n in names if n.strip() and not n.startswith(FLOW_PATHS)})
        dirty = {line[3:].split(" -> ")[-1].strip().strip('"')
                 for line in self._git("status", "--porcelain", "--untracked-files=all").splitlines()}
        self._working_tree(change, dirty - set(paths))
        for path in paths:
            before = self._blob(change.base, path)
            after = self._blob(change.head, path) if change.head else self._working(path)
            if change.head and path in dirty:
                change.uncommitted.append(path)
            if "\x00binary" in (before, after):
                change.binary.append(path)
                continue
            if before != after:
                change.files[path] = (before, after)
        return change
