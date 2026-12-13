"""System adapters: clock, git and process execution."""

from __future__ import annotations

import datetime as dt
import re
import subprocess
from pathlib import Path

from ..application.ports import CommandResult, Commit
from ..domain.identifiers import ids_in, kind_of


class SystemClock:
    def now(self) -> str:
        return dt.datetime.now().astimezone().isoformat(timespec="seconds")


class SubprocessRunner:
    def run(self, command: list[str], cwd: Path) -> CommandResult:
        try:
            proc = subprocess.run(command, capture_output=True, text=True, cwd=cwd)
        except FileNotFoundError as exc:
            return CommandResult(127, "", str(exc))
        return CommandResult(proc.returncode, proc.stdout, proc.stderr)


class GitCli:
    def __init__(self, root: Path):
        self._root = root

    def _git(self, args: list[str], cwd: Path | None = None) -> str:
        try:
            out = subprocess.run(["git", *args], capture_output=True, text=True, cwd=cwd or self._root)
            return out.stdout
        except OSError:
            return ""

    def user_name(self) -> str:
        return self._git(["config", "user.name"]).strip()

    def user_email(self) -> str:
        return self._git(["config", "user.email"]).strip()

    def set_user(self, name: str, email: str, everywhere: bool) -> None:
        """git config user.name/user.email: --global (every repository) or this repository's own config."""
        scope = ["--global"] if everywhere else []
        for key, value in (("user.name", name), ("user.email", email)):
            out = subprocess.run(
                ["git", "config", *scope, key, value],
                capture_output=True,
                text=True,
                cwd=self._root if not everywhere else None,
            )
            if out.returncode != 0:
                raise OSError((out.stderr or out.stdout).strip() or f"git config {key} failed")

    def head(self) -> str:
        return self._git(["rev-parse", "--short", "HEAD"]).strip()

    def is_repository(self) -> bool:
        return self._git(["rev-parse", "--is-inside-work-tree"]).strip() == "true"

    def branch(self) -> str:
        return self._git(["symbolic-ref", "--short", "-q", "HEAD"]).strip()  # also before the first commit

    def changed_files(self, since: str) -> list[str]:
        return [f for f in self._git(["diff", "--name-only", f"{since}..HEAD"]).splitlines() if f]

    def uncommitted(self) -> list[str]:
        out = []
        for line in self._git(["status", "--porcelain", "--untracked-files=all"]).splitlines():
            path = line[3:].split(" -> ")[-1].strip().strip('"')
            if path:
                out.append(path)
        return out

    def commit_all(self, message: str) -> str:
        if not self.uncommitted():
            return ""
        subprocess.run(["git", "add", "-A"], cwd=self._root, capture_output=True, text=True)
        done = subprocess.run(["git", "commit", "-q", "-m", message], cwd=self._root, capture_output=True, text=True)
        if done.returncode != 0:
            raise RuntimeError((done.stderr or done.stdout).strip() or "git commit failed")
        return self.head()

    def commits(self, keys: list[str], cwd: Path) -> list[Commit]:
        seen, out = set(), []
        for key in keys:
            log = self._git(["log", "--all", f"--grep=#{key}", "--format=%h%x09%aI%x09%s"], cwd)
            for line in log.splitlines():
                parts = line.split("\t", 2)
                if len(parts) != 3 or parts[0] in seen or not re.search(rf"#{re.escape(key)}\b", parts[2]):
                    continue
                seen.add(parts[0])
                steps = tuple(i for i in ids_in(parts[2]) if kind_of(i) == "TASK")
                out.append(Commit(parts[0], parts[1], parts[2], steps))
        return out
