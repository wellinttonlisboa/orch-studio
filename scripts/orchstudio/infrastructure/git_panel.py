"""The source control panel of Orch Studio, like the one in VS Code: branch, staged and unstaged changes, history,
and the developer's own actions (stage, unstage, discard, commit). Only the developer uses it; agents never commit."""

from __future__ import annotations

import subprocess
from pathlib import Path

LOG_FORMAT = "%H%x1f%h%x1f%s%x1f%an%x1f%aI%x1f%D"


class GitError(Exception):
    pass


class GitPanel:
    def __init__(self, root: Path):
        self._root = root

    def _git(self, *args: str, check: bool = False) -> str:
        try:
            done = subprocess.run(["git", *args], cwd=self._root, capture_output=True, text=True, timeout=60)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise GitError(str(error)) from error
        if check and done.returncode != 0:
            raise GitError((done.stderr or done.stdout).strip() or f"git {args[0]} failed")
        return done.stdout

    # ------------------------------------------------------------------ reading
    def status(self) -> dict:
        branch = self._git("symbolic-ref", "--short", "-q", "HEAD").strip()
        upstream = self._git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}").strip() if branch else ""
        ahead = behind = 0
        if upstream and not upstream.startswith("fatal"):
            counts = self._git("rev-list", "--left-right", "--count", f"{upstream}...HEAD").split()
            if len(counts) == 2:
                behind, ahead = int(counts[0]), int(counts[1])
        staged, changed, untracked = [], [], []
        for line in self._git("status", "--porcelain", "--untracked-files=all").splitlines():
            if len(line) < 4:
                continue
            x, y, path = line[0], line[1], line[3:].split(" -> ")[-1].strip().strip('"')
            if x == "?":
                untracked.append({"path": path, "code": "U"})
                continue
            if x not in (" ", "?"):
                staged.append({"path": path, "code": x})
            if y not in (" ", "?"):
                changed.append({"path": path, "code": y})
        head = self.log(1)
        return {
            "branch": branch or "(sem branch)",
            "upstream": upstream if upstream and "fatal" not in upstream else "",
            "ahead": ahead,
            "behind": behind,
            "head": head[0] if head else None,
            "staged": staged,
            "changed": changed,
            "untracked": untracked,
        }

    def log(self, limit: int = 40) -> list[dict]:
        out = []
        for line in self._git("log", f"-{limit}", f"--format={LOG_FORMAT}").splitlines():
            parts = line.split("\x1f")
            if len(parts) == 6:
                out.append(
                    {
                        "sha": parts[0],
                        "short": parts[1],
                        "subject": parts[2],
                        "author": parts[3],
                        "date": parts[4],
                        "refs": [r.strip() for r in parts[5].split(",") if r.strip()],
                    }
                )
        return out

    def commit_files(self, sha: str) -> list[tuple[str, str | None, str | None]]:
        """(path, before, after) of each file a commit changed."""
        if not sha or not all(c in "0123456789abcdef" for c in sha.lower()):
            raise GitError("not a commit")
        names = self._git("show", "--name-only", "--format=", sha, check=True).splitlines()
        parent = self._git("rev-parse", "--verify", "-q", f"{sha}^").strip()
        return [(p, self._blob(parent, p), self._blob(sha, p)) for p in names if p.strip()][:200]

    def _blob(self, rev: str, path: str) -> str | None:
        if not rev:
            return None
        done = subprocess.run(["git", "show", f"{rev}:{path}"], cwd=self._root, capture_output=True, timeout=60)
        if done.returncode != 0:
            return None
        return done.stdout[:400_000].decode("utf-8", errors="replace") if b"\x00" not in done.stdout[:8000] else None

    # ------------------------------------------------------------------ actions of the developer
    def _paths(self, paths: list[str]) -> list[str]:
        clean = [p for p in (str(x).strip() for x in paths) if p and not p.startswith(("-", "/")) and ".." not in p]
        if not clean:
            raise GitError("which files?")
        return clean

    def stage(self, paths: list[str]) -> None:
        self._git("add", "--", *self._paths(paths), check=True)

    def stage_all(self) -> None:
        self._git("add", "-A", check=True)

    def unstage(self, paths: list[str]) -> None:
        self._git("restore", "--staged", "--", *self._paths(paths), check=True)

    def unstage_all(self) -> None:
        self._git("reset", "-q", check=True)

    def discard(self, paths: list[str]) -> None:
        """Back to the committed version; a new file not tracked yet is removed."""
        paths = self._paths(paths)
        untracked = set(self._git("ls-files", "--others", "--exclude-standard", "--", *paths).splitlines())
        tracked = [p for p in paths if p not in untracked]
        if tracked:
            self._git("restore", "--worktree", "--", *tracked, check=True)
        if untracked:
            self._git("clean", "-f", "-q", "--", *sorted(untracked), check=True)

    def commit(self, message: str, everything: bool = False, amend: bool = False) -> str:
        message = message.strip()
        if not message:
            raise GitError("write the commit message")
        if everything:
            self.stage_all()
        if not amend and not self._git("diff", "--cached", "--name-only"):
            raise GitError("nothing staged to commit")
        self._git("commit", "-q", *(["--amend"] if amend else []), "-m", message, check=True)
        return self._git("rev-parse", "--short", "HEAD").strip()

    def push(self) -> str:
        """Sends the branch to its remote (setting the upstream the first time)."""
        branch = self._git("symbolic-ref", "--short", "-q", "HEAD").strip()
        if not branch:
            raise GitError("not on a branch")
        upstream = self._git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}").strip()
        if upstream and "fatal" not in upstream:
            self._git("push", "-q", check=True)
        else:
            remote = (self._git("remote").split() or [""])[0]
            if not remote:
                raise GitError("this repository has no remote to push to")
            self._git("push", "-q", "-u", remote, branch, check=True)
        return branch

    def diff_for_message(self, limit: int = 12000) -> tuple[list[str], str]:
        """What the next commit would take (the staged files, else every change) and its diff, cut to `limit`."""
        staged = self._git("diff", "--cached", "--name-only").split()
        if staged:
            files, diff = staged, self._git("diff", "--cached", "--stat", "--patch", "--no-color")
        else:
            files = [f["path"] for f in self.status()["changed"]] + [f["path"] for f in self.status()["untracked"]]
            diff = self._git("diff", "--stat", "--patch", "--no-color")
            new = [f["path"] for f in self.status()["untracked"]]
            if new:
                diff += "\nNew files:\n" + "\n".join(new[:50])
        return files, diff[:limit]
