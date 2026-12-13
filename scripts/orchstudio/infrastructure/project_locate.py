"""Find a repository on disk after its path changed (git origin and folder heuristics)."""

from __future__ import annotations

import subprocess
from pathlib import Path
from urllib.parse import urlparse


def _normalize_remote(url: str) -> str:
    url = (url or "").strip().rstrip("/")
    if url.endswith(".git"):
        url = url[:-4]
    if url.startswith("git@"):
        host, _, path = url.partition(":")
        return f"{host}:{path}".lower()
    if "://" in url:
        parsed = urlparse(url)
        return f"{parsed.netloc}{parsed.path}".lower().rstrip("/")
    return url.lower()


def git_origin(root: Path) -> str | None:
    if not (root / ".git").exists():
        return None
    try:
        out = subprocess.run(
            ["git", "-C", str(root), "remote", "get-url", "origin"],
            capture_output=True,
            text=True,
            timeout=15,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if out.returncode != 0:
        return None
    remote = _normalize_remote(out.stdout.strip())
    return remote or None


def _search_roots(hint: Path) -> list[Path]:
    roots: list[Path] = []
    if hint.is_dir():
        roots.append(hint)
    parent = hint.parent
    if parent.is_dir() and parent != hint:
        roots.append(parent)
    home = Path.home()
    for extra in (home / "code", home / "projects", home / "dev", home / "src", home):
        if extra.is_dir() and extra not in roots:
            roots.append(extra)
    return roots


def _candidates_in(root: Path, *, max_depth: int = 2) -> list[Path]:
    found: list[Path] = []

    def walk(base: Path, depth: int) -> None:
        if depth > max_depth:
            return
        try:
            children = list(base.iterdir())
        except OSError:
            return
        for child in children:
            if not child.is_dir() or child.name.startswith("."):
                continue
            if (child / ".git").is_dir():
                found.append(child)
            elif depth < max_depth:
                walk(child, depth + 1)

    walk(root, 0)
    return found


def locate_candidates(stored_path: str, folder_name: str) -> list[dict]:
    """Directories that might be the same repo after a move."""
    hint = Path(stored_path).expanduser()
    want_origin: str | None = None
    if hint.is_dir():
        want_origin = git_origin(hint)
    if not want_origin:
        sibling = hint.parent / folder_name
        if sibling.is_dir():
            want_origin = git_origin(sibling)

    seen: set[str] = set()
    matches: list[dict] = []
    for root in _search_roots(hint):
        for repo in _candidates_in(root):
            path = str(repo.resolve())
            if path in seen:
                continue
            seen.add(path)
            origin = git_origin(repo)
            score = 0
            reason = ""
            if repo.name == folder_name or repo.name == hint.name:
                score += 2
                reason = "mesmo nome de pasta"
            if want_origin and origin == want_origin:
                score += 5
                reason = "mesmo remote origin"
            if score == 0:
                continue
            matches.append({"path": path, "name": repo.name, "origin": origin or "", "score": score, "reason": reason})
    matches.sort(key=lambda row: (-row["score"], row["name"].lower()))
    return matches[:20]
