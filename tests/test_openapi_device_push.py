"""OpenAPI contract includes device pairing and Web Push routes."""

import json
import sys
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

import export_openapi


class OpenApiDevicePushTest(unittest.TestCase):
    def test_openapi_documents_pairing_push_and_devices(self):
        schema = export_openapi.build_schema()
        paths = schema.get("paths") or {}
        expected = {
            "/api/pairing/start": {"post"},
            "/api/pairing/claim": {"post"},
            "/api/devices": {"get"},
            "/api/devices/revoke": {"post"},
            "/api/push/vapid-public": {"get"},
            "/api/push/subscribe": {"post"},
            "/api/push/unsubscribe": {"post"},
            "/api/push/preferences": {"get", "post"},
        }
        for path, methods in expected.items():
            self.assertIn(path, paths, path)
            doc_methods = set(paths[path].keys())
            self.assertTrue(methods <= doc_methods, f"{path}: missing {methods - doc_methods}")

        start_post = paths["/api/pairing/start"]["post"]
        self.assertIn("PairingStartOut", json.dumps(start_post.get("responses", {})))
        vapid_get = paths["/api/push/vapid-public"]["get"]
        self.assertEqual(vapid_get.get("summary"), "VAPID public key (no auth)")


if __name__ == "__main__":
    unittest.main()
