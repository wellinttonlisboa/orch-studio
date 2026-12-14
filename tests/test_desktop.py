"""Orch Studio app bundle (macOS): what `orch app install` writes. The Swift compile only runs on a Mac."""

import json
import plistlib
import socket
import subprocess
import sys
import tempfile
import threading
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
