"""Static web shell cache headers (WKWebView-safe)."""

from __future__ import annotations

import socket
import sys
import tempfile
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.interface.server import Studio, make_handler
from orchstudio.interface.web_cache import web_path_cache_control


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class WebStaticCacheTest(unittest.TestCase):
    def test_web_path_cache_control_policy(self):
        self.assertEqual(web_path_cache_control("/sw.js"), {"Cache-Control": "no-cache"})
        self.assertEqual(web_path_cache_control("/assets/app.js"), {"Cache-Control": "no-cache"})
        self.assertEqual(
            web_path_cache_control("/assets/other-hash.js"),
            {"Cache-Control": "public, max-age=31536000, immutable"},
        )

    def test_stdlib_serves_index_and_bundle_with_no_cache(self):
        port = free_port()
        home = Path(tempfile.mkdtemp())
        studio = Studio(port, {"ORCH_HOME": str(home)})
        httpd = ThreadingHTTPServer(("127.0.0.1", port), make_handler(studio))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        try:
            for path in ("/", "/assets/app.js", "/assets/app.css", "/sw.js", "/manifest.webmanifest"):
                req = urllib.request.Request(
                    f"http://127.0.0.1:{port}{path}",
                    headers={"X-Orch-Token": studio.token},
                )
                with urllib.request.urlopen(req, timeout=15) as res:
                    cc = res.headers.get("Cache-Control")
                    self.assertEqual(cc, "no-cache", path)
                    if path != "/":
                        self.assertTrue(res.headers.get("ETag"))
        finally:
            httpd.shutdown()


if __name__ == "__main__":
    unittest.main()
