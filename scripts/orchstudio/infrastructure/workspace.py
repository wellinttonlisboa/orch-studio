"""The developer's machine as Orch Studio sees it: known projects, folders to open, files, the code editor."""

from __future__ import annotations

import hashlib
import json
import os
import platform
import shutil
import sqlite3
import subprocess
import time
from dataclasses import asdict, dataclass
from pathlib import Path

from ..domain.identity import developer_id
from .project_files import STUDIO_SOURCE_MESSAGE, is_studio_source

MAX_FILE_BYTES = 1_000_000

MISSING_GIT_IDENTITY_MESSAGE = (
    "Não foi possível abrir o projeto: configure o e-mail do Git nesta máquina "
    '(git config --global user.email "voce@empresa.com") e tente de novo.'
)
MAX_TREE = 8000


def write_secret_file(path: Path, text: str) -> None:
    """Write a small secret (studio token) with owner-only permissions."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    if os.name != "nt":
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass


def config_home(env: dict | None = None) -> Path:
    env = env if env is not None else dict(os.environ)
    if env.get("ORCH_HOME"):
        return Path(env["ORCH_HOME"]).expanduser()
    base = env.get("XDG_CONFIG_HOME") or str(Path.home() / ".config")
    home = Path(base).expanduser() / "orch"
    from .renames import move_home  # 2.0.0: ~/.config/sdd of sdd-kit

    move_home(home)
    return home


@dataclass
class Project:
    id: str
    name: str
    path: str
    opened_at: float = 0.0
    owner: str = ""  # who opened it in the studio (git e-mail): a project always belongs to someone
    owner_name: str = ""

    def to_dict(self) -> dict:
        root = Path(self.path)
        return {
            **asdict(self),
            "exists": root.is_dir(),
            "initialized": (root / ".orch").is_dir(),
            "git": (root / ".git").exists(),
            "branch": current_branch(root),
        }


def current_branch(root: Path) -> str:
    """The checked-out branch read from .git/HEAD (no git process: the status bar asks often)."""
    head = root / ".git" / "HEAD"
    try:
        text = head.read_text(encoding="utf-8").strip()
    except OSError:
        return ""
    return text.split("refs/heads/", 1)[1] if text.startswith("ref:") and "refs/heads/" in text else text[:8]


def project_id(path: Path) -> str:
    slug = "".join(c if c.isalnum() else "-" for c in path.name.lower()).strip("-") or "project"
    return f"{slug}-{hashlib.sha1(str(path).encode()).hexdigest()[:6]}"


def projects_json_sync_enabled(env: dict | None = None) -> bool:
    """While true (default), gravamos também em projects.json. Desligue com ORCH_PROJECTS_JSON_SYNC=0."""
    env = env if env is not None else dict(os.environ)
    return env.get("ORCH_PROJECTS_JSON_SYNC", "1").strip().lower() not in ("0", "false", "no", "off")


class ProjectRegistry:
    """Projetos abertos no Orch Studio. Leitura primária no SQLite (~/.config/orch/orch.db), com fallback em projects.json."""

    def __init__(self, home: Path, env: dict | None = None):
        self._home = home
        self._file = home / "projects.json"
        self._env = env if env is not None else dict(os.environ)
        from .local_db import LocalDatabase

        self._db = LocalDatabase(home / "orch.db")
        self._import_json_if_needed()

    def _import_json_if_needed(self) -> None:
        try:
            if self._db.open_project_count() > 0:
                return
        except sqlite3.Error:
            return
        rows = self._load_json()
        if not rows:
            return
        try:
            self._save_db(self._fill_missing_owners(rows))
        except sqlite3.Error:
            pass

    def _load_json(self) -> list[Project]:
        try:
            data = json.loads(self._file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return []
        return self._parse_project_list(data)

    def _fill_missing_owners(self, projects: list[Project]) -> list[Project]:
        if not any(not p.owner for p in projects):
            return projects
        from .migrations import LEGACY_OWNER_FALLBACK, LEGACY_OWNER_NAME_FALLBACK, resolve_machine_owner

        con = sqlite3.connect(self._home / "orch.db")
        try:
            email, name = resolve_machine_owner(con, self._home, env=self._env)
        finally:
            con.close()
        if not email:
            email, name = LEGACY_OWNER_FALLBACK, LEGACY_OWNER_NAME_FALLBACK
        return [
            p if p.owner else Project(p.id, p.name, p.path, p.opened_at, developer_id(email), name or p.owner_name)
            for p in projects
        ]

    def _parse_project_list(self, data: object) -> list[Project]:
        out = []
        for item in data if isinstance(data, list) else []:
            if is_studio_source(Path(str(item.get("path", "")))):
                continue  # the orch-studio folder is never a project (it was opened as one before 1.31.1)
            try:
                out.append(
                    Project(
                        str(item["id"]),
                        str(item["name"]),
                        str(item["path"]),
                        float(item.get("opened_at", 0)),
                        str(item.get("owner") or ""),
                        str(item.get("owner_name") or ""),
                    )
                )
            except (KeyError, TypeError, ValueError):
                continue
        return out

    def _save_json(self, projects: list[Project]) -> None:
        self._file.parent.mkdir(parents=True, exist_ok=True)
        self._file.write_text(json.dumps([asdict(p) for p in projects], ensure_ascii=False, indent=2), encoding="utf-8")

    def _save_db(self, projects: list[Project]) -> None:
        self._db.replace_open_projects([asdict(p) for p in projects])

    def _row_to_project(self, r: dict) -> Project:
        return Project(
            str(r["id"]),
            str(r["name"]),
            str(r["path"]),
            float(r.get("opened_at") or 0),
            developer_id(str(r.get("owner") or "")),
            str(r.get("owner_name") or ""),
        )

    def _load_db(self) -> list[Project]:
        return [self._row_to_project(r) for r in self._db.list_open_projects()]

    def _load(self) -> list[Project]:
        try:
            return self._load_db()
        except (OSError, sqlite3.Error):
            return self._load_json()

    def _save(self, projects: list[Project]) -> None:
        db_ok = False
        try:
            self._save_db(projects)
            db_ok = True
        except (OSError, sqlite3.Error):
            pass
        if projects_json_sync_enabled(self._env) or not db_ok:
            self._save_json(projects)

    def all(self) -> list[Project]:
        return sorted(self._load(), key=lambda p: -p.opened_at)

    def get(self, pid: str) -> Project | None:
        return next((p for p in self._load() if p.id == pid), None)

    def _existing_by_path(self, root: Path) -> Project | None:
        try:
            row = self._db.get_open_project_by_path(str(root))
            return self._row_to_project(row) if row else None
        except sqlite3.Error:
            return None

    def open(self, path: str, owner: str = "", owner_name: str = "") -> Project:
        """Opens (or opens again) a folder as a project. The one who opened it first stays its owner."""
        root = Path(path).expanduser().resolve()
        if not root.is_dir():
            raise ValueError(f"folder not found: {root}")
        if is_studio_source(root):
            raise ValueError(STUDIO_SOURCE_MESSAGE.format(path=root))
        owner = developer_id(owner)
        owner_name = (owner_name or "").strip()
        before = self._existing_by_path(root)
        if before and before.owner:
            owner, owner_name = before.owner, before.owner_name
        elif not owner:
            from .migrations import git_identity_at, resolve_machine_owner

            email, git_name = git_identity_at(root, self._env)
            owner = developer_id(email)
            owner_name = owner_name or git_name
            if not owner:
                con = sqlite3.connect(self._home / "orch.db")
                try:
                    email, git_name = resolve_machine_owner(con, self._home, env=self._env, project_path=root)
                finally:
                    con.close()
                owner = developer_id(email)
                owner_name = owner_name or git_name
            if not owner:
                raise ValueError(MISSING_GIT_IDENTITY_MESSAGE)
        project = Project(project_id(root), root.name, str(root), time.time(), owner, owner_name)
        db_ok = False
        try:
            self._db.restore_or_insert_open_project(asdict(project), preserve_owner=True)
            db_ok = True
        except sqlite3.Error as exc:
            if "owner" in str(exc).lower():
                raise ValueError(MISSING_GIT_IDENTITY_MESSAGE) from exc
            raise
        if db_ok and projects_json_sync_enabled(self._env):
            self._save_json(self._load())
        elif not db_ok:
            known = self._load_json()
            self._save_json([project, *[p for p in known if Path(p.path) != root]])
        return project

    def claim(self, owner: str, owner_name: str) -> None:
        """Projects opened before they had an owner become the developer's of this machine (who opened them)."""
        if not developer_id(owner):
            return
        try:
            self._db.claim_unowned_open_projects(owner, owner_name)
        except sqlite3.Error:
            pass
        known = self._load()
        if any(not p.owner for p in known):
            self._save(
                [
                    p if p.owner else Project(p.id, p.name, p.path, p.opened_at, developer_id(owner), owner_name)
                    for p in known
                ]
            )

    def forget(self, pid: str) -> None:
        """Remove da lista sem apagar o registro: reabrir a mesma pasta restaura com o mesmo dono."""
        try:
            self._db.mark_open_project_removed(pid)
        except sqlite3.Error:
            self._save([p for p in self._load() if p.id != pid])
            return
        if projects_json_sync_enabled(self._env):
            self._save_json(self._load())

    def relocate(self, pid: str, new_path: str) -> Project:
        """Point an open project at a new folder; id and owner stay the same."""
        target = Path(new_path).expanduser().resolve()
        if not target.is_dir():
            raise ValueError(f"folder not found: {target}")
        if is_studio_source(target):
            raise ValueError(STUDIO_SOURCE_MESSAGE.format(path=target))
        known = self._load()
        current = self.get(pid)
        if not current:
            raise ValueError(f"project {pid} is not open in Orch Studio")
        if any(Path(p.path) == target and p.id != pid for p in known):
            raise ValueError("this folder is already open as another project")
        projects = [p for p in known if p.id != pid]
        updated = Project(
            current.id,
            target.name,
            str(target),
            current.opened_at,
            current.owner,
            current.owner_name,
        )
        self._save([updated, *projects])
        return updated


def list_folders(path: str | None) -> dict:
    """Sub-folders of a folder, to pick a project; only names, never file contents."""
    base = Path(path or Path.home()).expanduser().resolve()
    if not base.is_dir():
        raise ValueError(f"folder not found: {base}")
    folders = []
    try:
        for child in sorted(base.iterdir(), key=lambda p: p.name.lower()):
            if child.is_dir() and not child.name.startswith("."):
                folders.append(
                    {
                        "name": child.name,
                        "path": str(child),
                        "git": (child / ".git").exists(),
                        "orch": (child / ".orch").is_dir(),
                    }
                )
    except PermissionError:
        pass
    return {
        "path": str(base),
        "parent": str(base.parent) if base.parent != base else None,
        "git": (base / ".git").exists(),
        "orch": (base / ".orch").is_dir(),
        "folders": folders[:500],
    }


def inside(root: Path, relative: str) -> Path:
    target = (root / relative).resolve()
    if target != root.resolve() and root.resolve() not in target.parents:
        raise ValueError("path outside the project")
    return target


def file_tree(root: Path) -> dict:
    """Files git knows about (tracked and new, without the ignored ones) and their status letter."""

    def git(*args: str) -> str:
        try:
            return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, timeout=20).stdout
        except (OSError, subprocess.TimeoutExpired):
            return ""

    files = [f for f in git("ls-files", "-co", "--exclude-standard").splitlines() if f][:MAX_TREE]
    if not files:
        files = [str(p.relative_to(root)) for p in sorted(root.rglob("*")) if p.is_file() and ".git" not in p.parts][
            :MAX_TREE
        ]
    status = {}
    for line in git("status", "--porcelain").splitlines():
        if len(line) > 3:
            status[line[3:].split(" -> ")[-1].strip('"')] = line[:2].strip() or "M"
    branch = git("rev-parse", "--abbrev-ref", "HEAD").strip()
    return {"branch": branch, "files": files, "status": status, "truncated": len(files) >= MAX_TREE}


def read_file(root: Path, relative: str) -> dict:
    path = inside(root, relative)
    if not path.is_file():
        raise ValueError(f"not a file: {relative}")
    size = path.stat().st_size
    if size > MAX_FILE_BYTES:
        return {"path": relative, "size": size, "binary": False, "tooLarge": True, "text": ""}
    data = path.read_bytes()
    if b"\0" in data[:8000]:
        return {"path": relative, "size": size, "binary": True, "tooLarge": False, "text": ""}
    return {
        "path": relative,
        "size": size,
        "binary": False,
        "tooLarge": False,
        "text": data.decode("utf-8", errors="replace"),
    }


EDITORS = (("cursor", "Cursor"), ("code", "Visual Studio Code"), ("idea", "IntelliJ IDEA"), ("zed", "Zed"))


def reveal(root: Path) -> str:
    """Shows the project folder in the file manager (Finder, Explorer, the desktop's)."""
    system = platform.system()
    command = (
        ["open", "-R", str(root)]
        if system == "Darwin"
        else ["explorer", f"/select,{root}"]
        if system == "Windows"
        else ["xdg-open", str(root.parent)]
    )
    if not shutil.which(command[0]):
        raise OSError(f"{command[0]} is not available here")
    subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return command[0]


def open_in_editor(root: Path, relative: str = "", line: int | None = None, env: dict | None = None) -> str:
    """Opens the project (or one file) in the developer's editor: ORCH_EDITOR, else Cursor, VS Code, IntelliJ, Zed."""
    env = env if env is not None else dict(os.environ)
    target = inside(root, relative) if relative else root
    preferred = env.get("ORCH_EDITOR", "").strip()
    candidates = [preferred] if preferred else [cli for cli, _ in EDITORS]
    for cli in candidates:
        if shutil.which(cli):
            args = [cli]
            if cli in ("cursor", "code"):
                args += [str(root), "--goto", f"{target}:{line or 1}"] if relative else [str(root)]
            else:
                args += [str(target)]
            subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            return cli
    if platform.system() == "Darwin":
        for _, app in EDITORS:
            if Path(f"/Applications/{app}.app").exists():
                subprocess.Popen(["open", "-a", app, str(target)], start_new_session=True)
                return app
        subprocess.Popen(["open", str(target)], start_new_session=True)
        return "Finder"
    opener = "xdg-open" if shutil.which("xdg-open") else None
    if opener:
        subprocess.Popen([opener, str(target)], start_new_session=True)
        return opener
    raise ValueError("no editor found: set ORCH_EDITOR (e.g. cursor, code)")
