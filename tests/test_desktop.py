"""Orch Studio app bundle (macOS): what `orch app install` writes. The Swift compile only runs on a Mac."""
import json
import plistlib
import socket
import sys
import tempfile
import threading
import urllib.request
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from orchstudio.interface import desktop  # noqa: E402
from orchstudio.interface.server import Studio, _bind  # noqa: E402


class BundleTest(unittest.TestCase):
    def test_bundle_without_swiftc_opens_the_studio_in_the_browser(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "Orch Studio.app"
            native = desktop.build(app, login_shell=True, swiftc=None)
            self.assertFalse(native)
            plist = plistlib.loads((app / "Contents" / "Info.plist").read_bytes())
            self.assertEqual(plist["CFBundleExecutable"], "OrchStudio")
            self.assertEqual(plist["CFBundleIconFile"], "AppIcon")
            self.assertTrue(plist["NSAppTransportSecurity"]["NSAllowsLocalNetworking"])
            self.assertEqual(["orchstudio"], plist["CFBundleURLTypes"][0]["CFBundleURLSchemes"])   # Open in Studio
            from orchstudio.interface.claude_mod.pane import _launcher_only
            self.assertTrue(_launcher_only(app))   # without swiftc the pane opens the browser on the view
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
                page = urllib.request.urlopen(f"http://127.0.0.1:{studio.port}/")   # the Host check follows the port
                self.assertEqual(page.status, 200)
                httpd.shutdown()
            finally:
                httpd.server_close()


if __name__ == "__main__":
    unittest.main()
