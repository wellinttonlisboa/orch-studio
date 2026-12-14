"""Bundled web app detection for orch serve."""

import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.infrastructure.doctor import machine_checks
from orchstudio.infrastructure.web_ui import WEB_UI_BUILD_FIX, web_ui_built, web_ui_session_payload


class WebUiTest(unittest.TestCase):
    def test_web_ui_built_false_when_assets_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_text("<html></html>", encoding="utf-8")
            self.assertFalse(web_ui_built(root))

    def test_web_ui_built_true_when_index_and_app_js_exist(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "index.html").write_text("<html></html>", encoding="utf-8")
            assets = root / "assets"
            assets.mkdir()
            (assets / "app.js").write_text("{}", encoding="utf-8")
            self.assertTrue(web_ui_built(root))

    def test_session_payload_uses_doctor_fix_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            payload = web_ui_session_payload(root)
            self.assertFalse(payload["ok"])
            self.assertEqual(WEB_UI_BUILD_FIX, payload["fix"])

    def test_machine_checks_include_web_ui(self):
        keys = {c.key for c in machine_checks()}
        self.assertIn("web-ui", keys)


if __name__ == "__main__":
    unittest.main()
