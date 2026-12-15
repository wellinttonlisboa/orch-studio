"""Updating orch itself from the studio: is there a newer orch, and the job that installs it.

Where a new version comes from depends on how orch was installed, which install.sh records in <config>/install.json:
- checkout: install.sh ran from an Orch Studio checkout. New code arrives in that folder (git pull when it has a
  remote, or files copied in); the update reinstalls from it, which also rebuilds the Orch Studio app on macOS.
- index: install.sh ran with ORCH_KIT_INDEX (the GitLab package registry); the update upgrades the package from it.
Then each chosen project gets the new Orch Studio files (orch init --update-files) and the studio restarts on the new code.
"""

from __future__ import annotations

import base64
import json
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

from .. import VERSION
from . import project_files

INSTALL_FILE = "install.json"
CHECK_FILE = "update-check.json"
CHECK_TTL = 12 * 3600  # a check stays fresh this long; the studio checks again on its own
EVERY_VAR = "ORCH_UPDATE_CHECK_HOURS"  # how often the studio looks for a newer orch (0: only when asked)
CLI = "import sys; from orchstudio.interface.cli import main; sys.exit(main())"
PACKAGE = Path(__file__).resolve().parents[1]  # the orchstudio package that runs now
PACKAGE_PARENT = str(PACKAGE.parent)


def version_key(version: str) -> tuple:
    return tuple(int(p) for p in re.findall(r"\d+", version)[:3]) or (0,)


@dataclass(frozen=True)
class Source:
    kind: str  # checkout | index | unknown
    path: str = ""  # checkout: the Orch Studio folder
    index: str = ""  # index: the registry's simple index
    spec: str = "orch-studio"

    def to_dict(self) -> dict:
        return {"kind": self.kind, "path": self.path, "index": self.index}


def source(home: Path) -> Source:
    try:
        data = json.loads((home / INSTALL_FILE).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = {}
    if data.get("source") == "index" and data.get("index"):
        return Source("index", index=str(data["index"]), spec=str(data.get("spec") or "orch-studio"))
    if data.get("source") == "checkout" and data.get("path"):
        return Source("checkout", path=str(data["path"]))
    if (project_files.CHECKOUT / "install.sh").is_file() and (
        project_files.CHECKOUT / "scripts" / "orchstudio"
    ).is_dir():
        return Source("checkout", path=str(project_files.CHECKOUT))
    return Source("unknown")


def record_install(home: Path, kind: str, path: str = "", index: str = "", spec: str = "") -> None:
    """What install.sh calls (orch update --record ...): remember where this orch came from."""
    home.mkdir(parents=True, exist_ok=True)
    data = {"source": kind, "path": path, "index": index, "spec": spec, "version": VERSION, "at": time.time()}
    (home / INSTALL_FILE).write_text(
        json.dumps({k: v for k, v in data.items() if v}, indent=2) + "\n", encoding="utf-8"
    )
    forget_check(home)


# ------------------------------------------------------------------------------------------------- the check
def _installed_stamp() -> float:
    """Changes whenever orch is installed again (same version or not): a cached check from before no longer holds."""
    try:
        return (PACKAGE / "__init__.py").stat().st_mtime
    except OSError:
        return 0.0


def _ttl(cached: dict) -> float:
    """A checkout is a local folder, cheap to compare: looked at again after 10 minutes. A registry is remote."""
    return 600 if (cached.get("source") or {}).get("kind") == "checkout" else CHECK_TTL


def _err(code: str, **params: str) -> dict:
    return {"error": {"code": code, "params": params}}


def forget_check(home: Path) -> None:
    try:
        (home / CHECK_FILE).unlink()
    except OSError:
        pass


def check(home: Path, env: dict, refresh: bool = False) -> dict:
    cache = home / CHECK_FILE
    if not refresh:
        try:
            cached = json.loads(cache.read_text(encoding="utf-8"))
            if (
                cached.get("current") == VERSION
                and cached.get("installed") == _installed_stamp()
                and time.time() - cached.get("ts", 0) < _ttl(cached)
            ):
                return cached
        except (OSError, json.JSONDecodeError):
            pass
    src = source(home)
    result = {
        "current": VERSION,
        "latest": None,
        "available": False,
        "reason": "",
        "behind": 0,
        "changes": 0,
        "notes": [],
        "source": src.to_dict(),
        "error": None,
        "ts": time.time(),
        "installed": _installed_stamp(),
    }
    try:
        if src.kind == "checkout":
            result.update(_check_checkout(Path(src.path), env, home))
        elif src.kind == "index":
            result.update(_check_index(src, env))
        else:
            result.update(_err("update.check.unknown_install"))
    except Exception:  # a check never breaks the studio: it reports a stable code only
        result.update(_err("update.check.failed"))
    try:
        home.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(result), encoding="utf-8")
    except OSError:
        pass
    return result


def _version_in(text: str) -> str | None:
    match = re.search(r'^VERSION\s*=\s*"([^"]+)"', text, re.M)
    return match.group(1) if match else None


def _git(path: Path, *args: str, timeout: int = 20) -> subprocess.CompletedProcess:
    return subprocess.run(["git", "-C", str(path), *args], capture_output=True, text=True, timeout=timeout)


def _check_checkout(path: Path, env: dict, home: Path) -> dict:
    init = path / "scripts" / "orchstudio" / "__init__.py"
    if not init.is_file():
        return _err("update.check.checkout_gone", path=str(path))
    latest = _version_in(init.read_text(encoding="utf-8")) or VERSION
    behind, notes = 0, []
    if (path / ".git").exists() and _git(path, "rev-parse", "--abbrev-ref", "@{u}").returncode == 0:
        _git(path, "fetch", "--quiet")
        counted = _git(path, "rev-list", "--count", "HEAD..@{u}")
        behind = int(counted.stdout.strip() or 0) if counted.returncode == 0 else 0
        if behind:
            log = _git(path, "log", "--format=%s", "--no-merges", "-50", "HEAD..@{u}")
            notes = summaries(log.stdout.splitlines()) if log.returncode == 0 else []
            remote = _git(path, "show", "@{u}:scripts/orchstudio/__init__.py")
            latest = (_version_in(remote.stdout) if remote.returncode == 0 else None) or latest
    differences = _differences(path)
    newer = version_key(latest) > version_key(VERSION)
    skills = project_files.unreleased_skills(path)  # the update releases them first, in the developer's name
    reason = "remote" if behind else "version" if newer else "changes" if differences else "skills" if skills else ""
    if not notes and reason in ("changes", "version", "skills"):
        # The installed orch is older than the checkout: what changed is the merged pull requests since it was installed.
        notes = changes_since_install(path, home)
    if not notes and latest != VERSION:
        notes = changelog(path, latest)
    return {
        "latest": latest,
        "behind": behind,
        "changes": len(differences),
        "available": bool(reason),
        "reason": reason,
        "notes": notes,
        "skills": skills,
    }


_CONVENTIONAL = re.compile(
    r"^(?:feat|fix|chore|docs|refactor|perf|test|build|ci|style|revert)(?:\([^)]*\))?!?:\s*", re.I
)
_PR_NUMBER = re.compile(r"\s*\(#\d+\)\s*$")


def summary(subject: str) -> str:
    """A commit subject as a person reads it: the Conventional Commit prefix and the trailing (#123) removed."""
    text = _PR_NUMBER.sub("", subject.strip())
    text = _CONVENTIONAL.sub("", text).strip()
    return text[:1].upper() + text[1:] if text else ""


def summaries(subjects: list[str]) -> list[str]:
    out: list[str] = []
    for subject in subjects:
        text = summary(subject)
        if text and text not in out:
            out.append(text)
    return out


def changes_since_install(checkout: Path, home: Path) -> list[str]:
    """The titles of what was merged into the checkout after the installed orch was built: the commits since the last
    install (install.json), or, without that record, since the version changed to the installed one."""
    if not (checkout / ".git").exists():
        return []
    try:
        at = float(json.loads((home / INSTALL_FILE).read_text()).get("at") or 0)
    except (OSError, ValueError, TypeError):
        at = 0.0
    since_at = max(at, _installed_stamp())
    if not since_at:
        return []
    log = _git(checkout, "log", "--format=%s", "--no-merges", f"--since=@{int(since_at)}", "-50", "HEAD")
    lines = [line for line in log.stdout.splitlines() if line.strip()] if log.returncode == 0 else []
    return summaries(lines)


def changelog(checkout: Path, version: str, since: str = VERSION) -> list[str]:
    """The entries of Orch Studio's CHANGELOG.md newer than `since` up to `version` (what "What changed" shows)."""
    try:
        text = (checkout / "CHANGELOG.md").read_text(encoding="utf-8")
    except OSError:
        return []
    items: list[str] = []
    for match in re.finditer(r"^## (\S+)\s*$(.*?)(?=^## |\Z)", text, re.M | re.S):
        if not (version_key(since) < version_key(match.group(1)) <= version_key(version)):
            continue
        current = ""
        for line in match.group(2).splitlines():
            if line.startswith("- "):
                if current:
                    items.append(current)
                current = line[2:].strip()
            elif line.strip() and current:
                current += " " + line.strip()
        if current:
            items.append(current)
    return items


def release_note(checkout: Path) -> str:
    """The note of skills released by the update: the Orch Studio version they came with, where its CHANGELOG says why."""
    latest = (
        _version_in((checkout / "scripts" / "orchstudio" / "__init__.py").read_text(encoding="utf-8"))
        if (checkout / "scripts" / "orchstudio" / "__init__.py").is_file()
        else None
    )
    return f"Mudou com o Orch Studio {latest or VERSION} (o CHANGELOG do orch diz o porquê); liberada na atualização."


def _differences(checkout: Path) -> list[str]:
    """Files of the checkout that the installed orch does not have yet (code, studio, app, Orch Studio files)."""
    own = checkout / "scripts" / "orchstudio"
    if PACKAGE.resolve() == own.resolve():
        return []  # this orch runs from the checkout itself: nothing to install
    out = []
    for path in own.rglob("*"):
        if not path.is_file() or "__pycache__" in path.parts or path.suffix == ".pyc" or path.name == ".DS_Store":
            continue
        rel = path.relative_to(own)
        if rel.parts[0] == "assets":
            continue
        installed = PACKAGE / rel
        try:
            if installed.read_bytes() != path.read_bytes():
                out.append(f"scripts/orchstudio/{rel.as_posix()}")
        except OSError:
            out.append(f"scripts/orchstudio/{rel.as_posix()}")
    if project_files.PACKAGED.is_dir():
        packaged = {target: source for source, target in project_files.iter_assets(project_files.PACKAGED)}
        for source, target in project_files.iter_assets(checkout):
            mine = packaged.get(target)
            if mine is None or mine.read_bytes() != source.read_bytes():
                out.append(target)
    return out


def _check_index(src: Source, env: dict) -> dict:
    url = src.index.rstrip("/") + "/" + src.spec.split("=")[0].split("<")[0].split(">")[0].strip() + "/"
    request = urllib.request.Request(url, headers={"Accept": "text/html"})
    token = env.get("ORCH_GITLAB_TOKEN")
    if token and "@" not in url:
        request.add_header("Authorization", "Basic " + base64.b64encode(f"__token__:{token}".encode()).decode())
    with urllib.request.urlopen(request, timeout=8) as response:
        page = response.read().decode("utf-8", "replace")
    versions = set(re.findall(r"orch[-_]studio-(\d+\.\d+\.\d+)(?:\.tar\.gz|-py3|-py2|\.zip|\.whl)", page))
    if not versions:
        return _err("update.check.index_empty")
    latest = max(versions, key=version_key)
    newer = version_key(latest) > version_key(VERSION)
    return {"latest": latest, "available": newer, "reason": "version" if newer else ""}


def every_hours(env: dict) -> float:
    try:
        return max(0.0, float(env.get(EVERY_VAR, "12")))
    except ValueError:
        return 12.0


def watch(home: Path, env: dict, stop: threading.Event | None = None, delay: float = 20) -> threading.Thread | None:
    """Looks for a newer orch in the background: soon after the studio starts, then every ORCH_UPDATE_CHECK_HOURS
    (12 by default, twice a day). The page reads the cached result, so the banner and the dot show up by themselves."""
    hours = every_hours(env)
    if not hours:
        return None
    stop = stop or threading.Event()

    def loop() -> None:
        if stop.wait(delay):  # let the studio start first
            return
        while True:
            check(home, env, refresh=True)
            if stop.wait(hours * 3600):
                return

    thread = threading.Thread(target=loop, name="orch-update-check", daemon=True)
    thread.start()
    return thread


# --------------------------------------------------------------------------------------------------- the job
@dataclass
class Step:
    id: str
    status: str = "pending"  # pending | running | done | failed | skipped
    seconds: float = 0.0
    detail: str = ""


@dataclass
class UpdateJob:
    steps: list[Step]
    projects: list[dict]  # {id, name, path}
    state: str = "running"  # running | done | failed
    log: str = ""
    started: float = field(default_factory=time.time)
    target: str | None = None

    def view(self) -> dict:
        return {
            "state": self.state,
            "target": self.target,
            "log": self.log[-6000:],
            "steps": [s.__dict__ for s in self.steps],
            "projects": [p["name"] for p in self.projects],
        }


class Updater:
    """Runs one update at a time, in a thread; restart() is the studio's own way to come back on the new code."""

    def __init__(self, home: Path, env: dict, restart, busy):
        self._home, self._env, self._restart, self._busy = home, env, restart, busy
        self.job: UpdateJob | None = None
        self._lock = threading.Lock()

    def start(self, projects: list[dict]) -> UpdateJob:
        with self._lock:
            if self.job and self.job.state == "running":
                return self.job
            src = source(self._home)
            if src.kind == "unknown":
                raise RuntimeError("unknown install: run ./install.sh once so the studio knows where updates come from")
            ids = []
            if src.kind == "checkout":
                path = Path(src.path)
                if (path / ".git").exists() and _git(path, "rev-parse", "--abbrev-ref", "@{u}").returncode == 0:
                    ids.append("pull")
                ids += ["skills", "install"]
            else:
                ids += ["install"] + (["mod"] if shutil.which("claude") else [])
            ids += ["files"] if projects else []
            # Rebuilding the app quits and reopens the Orch Studio app, and with it the server that runs this job:
            # it goes last, right before the restart, so no later step is cut off or runs after the reopen.
            if sys.platform == "darwin" and not self._env.get("ORCH_NO_APP"):
                ids.append("app")
            ids.append("restart")
            checked = check(self._home, self._env)
            self.job = UpdateJob([Step(i) for i in ids], projects, target=checked.get("latest"))
            threading.Thread(target=self._run, args=(self.job, src), daemon=True).start()
            return self.job

    def _run(self, job: UpdateJob, src: Source) -> None:
        env = {**self._env, "ORCH_NO_INDEX": "1"}
        for step in job.steps:
            step.status, began = "running", time.time()
            try:
                if step.id == "restart":
                    self._finish(job, step)
                    return
                getattr(self, f"_step_{step.id}")(job, step, src, env)
                if step.status == "running":
                    step.status = "done"
            except Exception as error:
                step.status, step.detail = "failed", str(error)[-600:]
                job.state = "failed"
                job.log += f"\n{error}\n"
                return
            finally:
                step.seconds = round(time.time() - began, 1)

    def _sh(
        self, job: UpdateJob, command: list[str], cwd: Path | None = None, env: dict | None = None, timeout: int = 900
    ) -> None:
        job.log += f"$ {' '.join(command)}\n"
        proc = subprocess.Popen(
            command, cwd=cwd, env=env or self._env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
        )
        assert proc.stdout is not None
        for line in proc.stdout:
            job.log += line
        if proc.wait(timeout=timeout) != 0:
            raise RuntimeError(f"{command[0]} failed (exit {proc.returncode})")

    def _step_pull(self, job, step, src: Source, env) -> None:
        self._sh(job, ["git", "-C", src.path, "pull", "--ff-only"], env=env)

    def _step_skills(self, job, step, src: Source, env) -> None:
        """Orch Studio skills that changed with this version, released before the package is built: clicking Update is
        the developer's decision, and the release carries their git name. Without it the projects would get skills
        their registry does not describe (orch init --update-files refuses them)."""
        path = Path(src.path)
        pending = project_files.unreleased_skills(path)
        if not pending:
            step.status, step.detail = "skipped", ""
            return
        step.detail = f"{len(pending)} skill(s)"
        self._sh(
            job,
            [
                sys.executable,
                str(path / "scripts" / "orch.py"),
                "skills",
                "release",
                "--yes",
                "--no-input",
                "--note",
                release_note(path),
            ],
            cwd=path,
            env=env,
        )

    def _step_install(self, job, step, src: Source, env) -> None:
        if src.kind == "checkout":
            # install.sh rebuilds the app on macOS; the app step does it at the end instead.
            self._sh(
                job,
                ["sh", str(Path(src.path) / "install.sh")],
                cwd=Path(src.path),
                env={**env, "ORCH_NO_APP": "1"},
            )
            return
        if shutil.which("pipx", path=env.get("PATH")):
            self._sh(
                job, ["pipx", "upgrade", "--pip-args", f"--index-url {src.index}", src.spec.split("=")[0]], env=env
            )
        else:
            self._sh(
                job,
                [
                    sys.executable,
                    "-m",
                    "pip",
                    "install",
                    "--user",
                    "--upgrade",
                    "--index-url",
                    src.index,
                    src.spec.split("=")[0],
                ],
                env=env,
            )
        record_install(self._home, "index", index=src.index, spec=src.spec)

    def _step_app(self, job, step, src, env) -> None:
        self._sh(job, [sys.executable, "-c", CLI, "app", "install"], env={**env, "PYTHONPATH": PACKAGE_PARENT})

    def _step_mod(self, job, step, src, env) -> None:
        self._sh(job, [sys.executable, "-c", CLI, "mod", "install"], env={**env, "PYTHONPATH": PACKAGE_PARENT})

    def _step_files(self, job, step, src, env) -> None:
        for project in job.projects:
            if project_files.is_studio_source(Path(project["path"])):
                continue  # never write project files into Orch Studio itself: the next install would ship them
            step.detail = project["name"]
            self._sh(
                job,
                [sys.executable, "-c", CLI, "init", "--update-files", "--no-input"],
                cwd=Path(project["path"]),
                env={**env, "PYTHONPATH": PACKAGE_PARENT},
            )
        step.detail = ""

    def _finish(self, job: UpdateJob, step: Step) -> None:
        """Waits for running agents, then the studio comes back on the new code (same address and key)."""
        while self._busy():
            step.detail = "waiting for agents"
            time.sleep(3)
        step.detail = ""
        forget_check(self._home)  # the next check looks at what was just installed
        job.log += "restarting Orch Studio\n"
        time.sleep(1.5)  # the page sees the step running before the server goes away
        self._restart()
