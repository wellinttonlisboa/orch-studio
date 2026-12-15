"""Orch Studio, the desktop app (macOS): a native window around `orch serve`.

`orch app install` builds "Orch Studio.app" on this Mac from the Swift sources in this package (swiftc, from the Xcode
Command Line Tools) and the icon, and writes launch.json with the command the app runs. Credentials never go into the
bundle: the app starts the server through the developer's login shell, which loads the same environment (tokens, PATH)
as their terminal. Without swiftc, or when compilation fails, the bundle still works: a shell launcher starts the
server and opens the studio in the browser.
"""

from __future__ import annotations

import json
import os
import plistlib
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

from ... import VERSION
from ..cli_i18n import t as cli_t

HERE = Path(__file__).resolve().parent
APP_NAME = "Orch Studio"
BUNDLE_ID = "dev.orchstudio.studio"
EXECUTABLE = "OrchStudio"
DEFAULT_DIR = Path.home() / "Applications"
URL_SCHEME = "orchstudio"
# Runs the CLI with the Python that runs this one (pipx venv or checkout), so the app follows the installed Orch Studio.
CLI = "import sys; from orchstudio.interface.cli import main; sys.exit(main())"


class DesktopError(RuntimeError):
    pass


@dataclass(frozen=True)
class BuildResult:
    native: bool
    missing_swiftc: bool = False
    compile_stderr: str | None = None


@dataclass(frozen=True)
class Installed:
    path: Path
    native: bool
    missing_swiftc: bool = False
    compile_stderr: str | None = None
    relaunched: bool = False


def command(login_shell: bool = True, shell: str | None = None) -> list[str]:
    """What the app runs: `orch serve --desktop`, through the login shell so the server gets the developer's environment."""
    serve = [sys.executable, "-c", CLI, "serve", "--desktop", "--no-open"]
    shell = shell or os.environ.get("SHELL") or "/bin/zsh"
    if not login_shell or not Path(shell).exists():
        return serve
    return [shell, "-l", "-i", "-c", 'exec "$@"', "orch-studio", *serve]


def info_plist() -> dict:
    return {
        "CFBundleName": APP_NAME,
        "CFBundleDisplayName": APP_NAME,
        "CFBundleIdentifier": BUNDLE_ID,
        "CFBundleExecutable": EXECUTABLE,
        "CFBundleIconFile": "AppIcon",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": VERSION,
        "CFBundleVersion": VERSION,
        "CFBundleInfoDictionaryVersion": "6.0",
        "LSMinimumSystemVersion": "11.0",
        "LSApplicationCategoryType": "public.app-category.developer-tools",
        "NSHighResolutionCapable": True,
        "NSAppSleepDisabled": True,  # no App Nap: agents run while hidden
        "NSSupportsAutomaticGraphicsSwitching": True,
        "NSHumanReadableCopyright": "orch-studio",
        # the studio is plain HTTP on 127.0.0.1
        "NSAppTransportSecurity": {"NSAllowsLocalNetworking": True, "NSAllowsArbitraryLoadsInWebContent": True},
        # orchstudio://open?path=/p/<project>/c/<card>: the orch-studio mod opens the app on the view the pane shows
        "CFBundleURLTypes": [{"CFBundleURLName": BUNDLE_ID, "CFBundleURLSchemes": [URL_SCHEME]}],
    }


def launch_json(login_shell: bool = True) -> dict:
    package_root = str(HERE.parents[2])  # the folder that holds orchstudio/, for a checkout run (scripts/)
    env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "PYTHONPATH": package_root}
    return {"command": command(login_shell), "env": env}


def fallback_launcher(login_shell: bool = True) -> str:
    """Without swiftc: start the server (it opens the studio in the default browser) from a shell script."""
    serve = [arg for arg in command(login_shell) if arg not in ("--desktop", "--no-open")]
    quoted = " ".join("'" + arg.replace("'", "'\\''") + "'" for arg in serve)
    env = launch_json(login_shell)["env"]
    return (
        "#!/bin/sh\n# Orch Studio without the native window: opens Orch Studio in the browser.\n"
        f"export PATH='{env['PATH']}'\nexport PYTHONPATH='{env['PYTHONPATH']}'\ncd \"$HOME\"\nexec {quoted}\n"
    )


def swift_sources() -> tuple[Path, ...]:
    return tuple(sorted(HERE.glob("*.swift")))


def swift_compile_argv(swiftc: str, binary: Path, sources: list[Path]) -> list[str]:
    return [
        swiftc,
        "-O",
        "-o",
        str(binary),
        *[str(path) for path in sources],
        "-framework",
        "Cocoa",
        "-framework",
        "WebKit",
    ]


QUIT_SECONDS = 20.0
STOP_SECONDS = 10.0


def running_pids(target: Path) -> list[int]:
    """The processes of the Orch Studio app installed at target (its executable inside the bundle)."""
    exe = str(target / "Contents" / "MacOS" / EXECUTABLE)
    out = subprocess.run(["ps", "-axo", "pid=,comm="], capture_output=True, text=True).stdout
    pids = []
    for line in out.splitlines():
        pid, _, comm = line.strip().partition(" ")
        if comm.strip() == exe and pid.isdigit():
            pids.append(int(pid))
    return pids


def _alive(pids: list[int]) -> list[int]:
    alive = []
    for pid in pids:
        try:
            os.kill(pid, 0)
            alive.append(pid)
        except ProcessLookupError:
            pass
        except PermissionError:
            alive.append(pid)
    return alive


def _wait_gone(pids: list[int], seconds: float) -> list[int]:
    deadline = time.monotonic() + seconds
    left = _alive(pids)
    while left and time.monotonic() < deadline:
        time.sleep(0.2)
        left = _alive(left)
    return left


def children(pids: list[int]) -> list[int]:
    """Every descendant of these processes (the login shell and the server it runs)."""
    out = subprocess.run(["ps", "-axo", "pid=,ppid="], capture_output=True, text=True).stdout
    kids: dict[int, list[int]] = {}
    for line in out.splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            kids.setdefault(int(parts[1]), []).append(int(parts[0]))
    found, todo = [], list(pids)
    while todo:
        for kid in kids.get(todo.pop(), []):
            if kid not in found:
                found.append(kid)
                todo.append(kid)
    return found


def quit_running(target: Path) -> bool:
    """Quits the Orch Studio app running from target the way Cmd+Q does (it stops its server on the way out) and waits
    until the app and its server are gone, so the bundle can be replaced under no running process.
    Returns whether the app was running."""
    pids = running_pids(target)
    if not pids:
        return False
    servers = children(pids)
    # A quit Apple event, as Cmd+Q sends: the app runs applicationWillTerminate, which stops its server.
    quit_event = f'tell application "{target}" to quit'
    try:
        subprocess.run(["osascript", "-e", quit_event], capture_output=True, timeout=QUIT_SECONDS)
    except subprocess.TimeoutExpired:
        pass  # checked below: the app is still running
    left = _wait_gone(pids, QUIT_SECONDS)
    if left:
        raise DesktopError(cli_t("cli.app.install.still.running"))
    left = _wait_gone(servers, STOP_SECONDS)
    for pid in left:  # a server left behind by the app: stop it before the new instance takes the port
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    if _wait_gone(left, STOP_SECONDS):
        raise DesktopError(cli_t("cli.app.install.still.running"))
    return True


def relaunch(target: Path) -> None:
    subprocess.run(["open", str(target)], capture_output=True)


def install_followup_message(done: Installed) -> str:
    if done.native:
        return cli_t("cli.app.install.native")
    if done.missing_swiftc:
        return cli_t("cli.app.install.fallback.no_swiftc")
    return cli_t("cli.app.install.fallback.compile_failed", {"detail": (done.compile_stderr or "").strip()})


def build(target: Path, login_shell: bool = True, swiftc: str | None = None) -> BuildResult:
    """Writes the bundle at target (an .app folder)."""
    contents = target / "Contents"
    (contents / "MacOS").mkdir(parents=True)
    (contents / "Resources").mkdir()
    (contents / "Info.plist").write_bytes(plistlib.dumps(info_plist()))
    (contents / "PkgInfo").write_text("APPL????")
    shutil.copy(HERE / "AppIcon.icns", contents / "Resources" / "AppIcon.icns")
    logo = HERE.parent / "web" / "orch-logo.png"
    if logo.is_file():
        shutil.copy(logo, contents / "Resources" / "orch-logo.png")
    (contents / "Resources" / "launch.json").write_text(json.dumps(launch_json(login_shell), indent=2) + "\n")
    binary = contents / "MacOS" / EXECUTABLE
    if not swiftc:
        binary.write_text(fallback_launcher(login_shell))
        binary.chmod(0o755)
        return BuildResult(native=False, missing_swiftc=True)
    ok, stderr = _compile(swiftc, binary)
    if not ok:
        binary.write_text(fallback_launcher(login_shell))
        binary.chmod(0o755)
        return BuildResult(native=False, compile_stderr=stderr)
    binary.chmod(0o755)
    return BuildResult(native=True)


def _compile(swiftc: str, binary: Path) -> tuple[bool, str | None]:
    with tempfile.TemporaryDirectory() as tmp:
        sources = []
        for src in swift_sources():
            dest = Path(tmp) / src.name
            shutil.copy(src, dest)
            sources.append(dest)
        done = subprocess.run(
            swift_compile_argv(swiftc, binary, sources),
            capture_output=True,
            text=True,
        )
    if done.returncode != 0:
        detail = (done.stderr or done.stdout or "").strip()
        print(cli_t("cli.app.install.fallback.compile_failed", {"detail": detail}), file=sys.stderr)
        return False, detail or None
    return True, None


def find_swiftc() -> str | None:
    found = shutil.which("swiftc")
    if found:
        return found
    xcrun = shutil.which("xcrun")
    if xcrun:
        done = subprocess.run([xcrun, "--find", "swiftc"], capture_output=True, text=True)
        if done.returncode == 0 and done.stdout.strip():
            return done.stdout.strip()
    return None


def app_path(folder: Path | None = None) -> Path:
    return (folder or DEFAULT_DIR).expanduser() / f"{APP_NAME}.app"


def install(folder: Path | None = None, login_shell: bool = True) -> Installed:
    if sys.platform != "darwin":
        raise DesktopError("the Orch Studio app is macOS only for now; elsewhere use: orch serve")
    target = app_path(folder)
    target.parent.mkdir(parents=True, exist_ok=True)
    was_running = quit_running(target)
    try:
        with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
            staged = Path(tmp) / target.name
            built = build(staged, login_shell, find_swiftc())
            subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(staged)], capture_output=True)
            if target.exists():
                shutil.rmtree(target)
            staged.rename(target)
        _register(target)
        legacy = target.with_name("SDD Studio.app")  # 2.0.0: the app of sdd-kit
        if legacy.exists():
            shutil.rmtree(legacy)
    except BaseException:
        if was_running and target.exists():
            relaunch(target)  # the update failed: the app that was open comes back on the version still installed
        raise
    if was_running:
        relaunch(target)
    return Installed(
        target,
        built.native,
        missing_swiftc=built.missing_swiftc,
        relaunched=was_running,
        compile_stderr=built.compile_stderr,
    )


def uninstall(folder: Path | None = None) -> Path | None:
    target = app_path(folder)
    if not target.exists():
        return None
    shutil.rmtree(target)
    return target


def _register(app: Path) -> None:
    """Tells Launch Services about the app so Spotlight, Launchpad and the Dock show its icon right away."""
    lsregister = Path(
        "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
    )
    if lsregister.exists():
        subprocess.run([str(lsregister), "-f", str(app)], capture_output=True)
    os.utime(app)
