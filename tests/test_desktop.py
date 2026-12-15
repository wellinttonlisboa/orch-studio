"""Orch Studio app bundle (macOS): what `orch app install` writes. The Swift compile only runs on a Mac."""

import json
import plistlib
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.interface import cli_i18n, desktop
from orchstudio.interface.server import Studio, _bind


class BundleTest(unittest.TestCase):
    def test_bundle_without_swiftc_opens_the_studio_in_the_browser(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "Orch Studio.app"
            built = desktop.build(app, login_shell=True, swiftc=None)
            self.assertFalse(built.native)
            self.assertTrue(built.missing_swiftc)
            plist = plistlib.loads((app / "Contents" / "Info.plist").read_bytes())
            self.assertEqual(plist["CFBundleExecutable"], "OrchStudio")
            self.assertEqual(plist["CFBundleIconFile"], "AppIcon")
            self.assertTrue(plist["NSAppTransportSecurity"]["NSAllowsLocalNetworking"])
            self.assertEqual(["orchstudio"], plist["CFBundleURLTypes"][0]["CFBundleURLSchemes"])  # Open in Studio
            from orchstudio.interface.claude_mod.pane import _launcher_only

            self.assertTrue(_launcher_only(app))  # without swiftc the pane opens the browser on the view
            self.assertTrue((app / "Contents" / "Resources" / "AppIcon.icns").read_bytes().startswith(b"icns"))
            self.assertTrue((app / "Contents" / "Resources" / "orch-logo.png").is_file())
            launcher = app / "Contents" / "MacOS" / "OrchStudio"
            self.assertTrue(launcher.stat().st_mode & 0o111)
            script = launcher.read_text()
            self.assertIn("'serve'", script)
            self.assertNotIn("--desktop", script)
            launch = json.loads((app / "Contents" / "Resources" / "launch.json").read_text())
            self.assertEqual(launch["command"][-3:], ["serve", "--desktop", "--no-open"])

    def test_the_server_runs_through_the_login_shell_and_never_carries_credentials(self):
        cmd = desktop.command(login_shell=True, shell="/bin/sh")
        self.assertEqual(cmd[:5], ["/bin/sh", "-l", "-i", "-c", 'exec "$@"'])
        self.assertEqual(desktop.command(login_shell=False)[0], sys.executable)
        env = desktop.launch_json()["env"]
        self.assertEqual(set(env), {"PATH", "PYTHONPATH"})

    def test_install_is_macos_only(self):
        if sys.platform == "darwin":
            self.skipTest("on a Mac this would install the app")
        with self.assertRaises(desktop.DesktopError):
            desktop.install(Path(tempfile.gettempdir()))

    def test_swift_sources_include_desktop_i18n(self):
        names = [path.name for path in desktop.swift_sources()]
        self.assertEqual(names, sorted(names))
        self.assertIn("main.swift", names)
        self.assertIn("DesktopI18n.swift", names)
        self.assertIn("StartupSplashView.swift", names)

    def test_desktop_serve_emits_splash_steps_before_open(self):
        """The macOS shell advances the native splash from orch serve stdout during the server wait."""
        root = Path(__file__).resolve().parents[1]
        home = Path(tempfile.mkdtemp()) / "home"
        home.mkdir(parents=True)
        port = _free_port()
        code = f"""
import os
import sys

sys.path.insert(0, {str(root / "scripts")!r})
os.environ["ORCH_HOME"] = {str(home)!r}
os.environ.pop("ORCH_AGENT", None)
os.environ.pop("CLAUDECODE", None)

from orchstudio.interface.server import serve

raise SystemExit(serve(port={port}, open_browser=False, desktop=True, env=os.environ))
"""
        proc = subprocess.Popen(
            [sys.executable, "-c", code],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        self.assertIsNotNone(proc.stdout)
        steps: list[int] = []
        open_url = None
        try:
            for line in proc.stdout:
                line = line.strip()
                if line.startswith("splash-step:"):
                    steps.append(int(line.split(":", 1)[1].strip()))
                elif line.startswith("open:"):
                    open_url = line.split("open:", 1)[1].strip()
                    break
            proc.terminate()
            proc.wait(timeout=20)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=5)
            self.fail("timed out waiting for desktop serve to print open:")
        self.assertIsNotNone(open_url)
        self.assertEqual(steps, [1])
        main_src = (Path(__file__).resolve().parents[1] / "scripts/orchstudio/interface/desktop/main.swift").read_text(
            encoding="utf-8"
        )
        self.assertIn("orch_desktop_boot", main_src)

    def test_swift_compile_command_includes_every_swift_source(self):
        binary = Path("/tmp/OrchStudio-test")
        sources = [Path("/tmp/main.swift"), Path("/tmp/DesktopI18n.swift")]
        argv = desktop.swift_compile_argv("/usr/bin/swiftc", binary, sources)
        joined = " ".join(argv)
        self.assertIn("main.swift", joined)
        self.assertIn("DesktopI18n.swift", joined)

    def test_compile_failure_yields_build_failed_message(self):
        stderr = "main.swift:42: error: cannot find 'DesktopI18n' in scope"
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "Orch Studio.app"
            with patch("orchstudio.interface.desktop.subprocess.run") as run:
                run.return_value = subprocess.CompletedProcess([], 1, "", stderr)
                built = desktop.build(app, login_shell=True, swiftc="/usr/bin/swiftc")
                argv = " ".join(run.call_args[0][0])
                self.assertIn("DesktopI18n.swift", argv)
            self.assertFalse(built.native)
            self.assertFalse(built.missing_swiftc)
            self.assertEqual(built.compile_stderr, stderr)
            done = desktop.Installed(
                app,
                built.native,
                missing_swiftc=built.missing_swiftc,
                compile_stderr=built.compile_stderr,
            )
            msg = desktop.install_followup_message(done)
            self.assertEqual(msg, cli_i18n.t("cli.app.install.fallback.compile_failed", {"detail": stderr}))

    def test_missing_swiftc_followup_message(self):
        done = desktop.Installed(Path("/Applications/Orch Studio.app"), False, missing_swiftc=True)
        self.assertEqual(done.missing_swiftc, True)
        self.assertEqual(
            desktop.install_followup_message(done),
            cli_i18n.t("cli.app.install.fallback.no_swiftc"),
        )


class DesktopPortTest(unittest.TestCase):
    def test_the_app_uses_a_high_port_apart_from_the_terminal_one(self):
        from orchstudio.interface import server

        self.assertGreater(server.DESKTOP_PORT, 40000)
        self.assertNotEqual(server.DESKTOP_PORT, server.PORT)

    def test_desktop_mode_takes_the_next_free_port(self):
        with socket.socket() as busy:
            busy.bind(("127.0.0.1", 0))
            busy.listen()
            port = busy.getsockname()[1]
            studio = Studio(port, {})
            httpd = _bind(studio, port, tries=5)
            try:
                self.assertNotEqual(studio.port, port)
                self.assertEqual(httpd.server_address[1], studio.port)
                threading.Thread(target=httpd.serve_forever, daemon=True).start()
                page = urllib.request.urlopen(f"http://127.0.0.1:{studio.port}/")  # the Host check follows the port
                self.assertEqual(page.status, 200)
                httpd.shutdown()
            finally:
                httpd.server_close()


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class DesktopServeListenTest(unittest.TestCase):
    def test_open_line_emitted_only_after_tcp_port_accepts(self):
        """Desktop app reads `open:` and loads immediately; the listener must exist before that line."""
        root = Path(__file__).resolve().parents[1]
        home = Path(tempfile.mkdtemp()) / "home"
        home.mkdir(parents=True)
        port = _free_port()
        code = f"""
import os
import sys

sys.path.insert(0, {str(root / "scripts")!r})
os.environ["ORCH_HOME"] = {str(home)!r}
os.environ.pop("ORCH_AGENT", None)
os.environ.pop("CLAUDECODE", None)

from orchstudio.interface.server import serve

serve(port={port}, open_browser=False, desktop=True, env=os.environ)
"""
        proc = subprocess.Popen(
            [sys.executable, "-c", code],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        self.assertIsNotNone(proc.stdout)
        try:
            found = False
            for line in proc.stdout:
                if not line.startswith("open:"):
                    continue
                url = line.split("open:", 1)[1].strip()
                listen_port = urlparse(url).port
                self.assertIsNotNone(listen_port)
                with socket.create_connection(("127.0.0.1", listen_port), timeout=1.0):
                    pass
                found = True
                break
            self.assertTrue(found, "expected an open: line on stdout")
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)


if __name__ == "__main__":
    unittest.main()


def no_codesign(real):
    def run(argv, *a, **k):
        return None if argv and argv[0] == "codesign" else real(argv, *a, **k)

    return run


class InstallRelaunchTest(unittest.TestCase):
    """orch app install quits the running app before replacing its bundle, and reopens it afterwards."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.app = self.tmp / "Orch Studio.app"
        self.app.mkdir()
        (self.app / "old").write_text("old bundle")
        self.events: list[str] = []

    def install(self, running: bool, quits: bool = True):
        state = {"running": running}

        def fake_build(staged, login_shell=True, swiftc=None):
            self.events.append("build")
            (staged / "Contents").mkdir(parents=True)
            return desktop.BuildResult(native=True)

        def fake_quit(target):
            self.events.append(f"quit {target == self.app}")
            if not state["running"]:
                return False
            if quits:
                state["running"] = False
                return True
            raise desktop.DesktopError("still running")

        def fake_relaunch(target):
            self.events.append(f"relaunch old-gone={not (target / 'old').exists()}")

        real_rmtree = desktop.shutil.rmtree

        def spy_rmtree(path, *a, **k):
            if Path(path) == self.app:
                self.events.append(f"replace while running={state['running']}")
            return real_rmtree(path, *a, **k)

        with (
            patch.object(desktop.sys, "platform", "darwin"),
            patch.object(desktop, "build", fake_build),
            patch.object(desktop, "quit_running", fake_quit),
            patch.object(desktop, "relaunch", fake_relaunch),
            patch.object(desktop, "_register", lambda app: None),
            patch.object(desktop.shutil, "rmtree", spy_rmtree),
            patch.object(desktop.subprocess, "run", no_codesign(desktop.subprocess.run)),
        ):
            return desktop.install(self.tmp)

    def test_a_running_app_is_quit_before_its_bundle_is_replaced_and_reopened_after(self):
        done = self.install(running=True)
        self.assertEqual(["quit True", "build", "replace while running=False", "relaunch old-gone=True"], self.events)
        self.assertTrue(done.relaunched)

    def test_an_app_that_was_not_running_is_not_opened(self):
        done = self.install(running=False)
        self.assertFalse(any(e.startswith("relaunch") for e in self.events))
        self.assertFalse(done.relaunched)

    def test_an_app_that_does_not_quit_is_left_as_it_is(self):
        with self.assertRaises(desktop.DesktopError):
            self.install(running=True, quits=False)
        self.assertTrue((self.app / "old").exists())
        self.assertNotIn("build", self.events)


@unittest.skipUnless(sys.platform == "darwin", "process listing of macOS")
class QuitRunningTest(unittest.TestCase):
    def test_quit_running_asks_the_app_to_quit_and_waits_for_it_and_its_server(self):
        app = Path(tempfile.mkdtemp()) / "Orch Studio.app"
        server = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
        script = (
            "import signal, subprocess, sys, time\n"
            "kid = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])\n"
            "def bye(*_):\n    kid.terminate(); kid.wait(); sys.exit(0)\n"
            "signal.signal(signal.SIGTERM, bye)\n"
            "print(kid.pid, flush=True)\n"
            "time.sleep(60)\n"
        )
        fake_app = subprocess.Popen([sys.executable, "-c", script], stdout=subprocess.PIPE, text=True)
        try:
            kid = int(fake_app.stdout.readline())
            asked: list[list[str]] = []

            real_run = desktop.subprocess.run

            def fake_osascript(argv, **kwargs):
                if argv[0] != "osascript":
                    return real_run(argv, **kwargs)
                asked.append(argv)
                fake_app.terminate()  # the quit event ends the app, which stops its server
                fake_app.wait()  # reaped, as launchd reaps the app
                return None

            with (
                patch.object(desktop, "running_pids", lambda target: [fake_app.pid]),
                patch.object(desktop.subprocess, "run", fake_osascript),
            ):
                self.assertTrue(desktop.quit_running(app))
            self.assertEqual(["osascript", "-e", f'tell application "{app}" to quit'], asked[0])
            self.assertIsNotNone(fake_app.poll())
            deadline = time.time() + 5
            while desktop._alive([kid]) and time.time() < deadline:
                time.sleep(0.1)
            self.assertEqual([], desktop._alive([kid]))
        finally:
            for p in (fake_app, server):
                if p.poll() is None:
                    p.kill()

    def test_nothing_is_asked_when_the_app_is_not_running(self):
        with patch.object(desktop, "running_pids", lambda target: []):
            self.assertFalse(desktop.quit_running(Path("/nowhere/Orch Studio.app")))
