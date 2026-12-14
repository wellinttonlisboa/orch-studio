"""Device pairing and remote API auth (httpOnly per-device cookie)."""

import json
import os
import socket
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.interface.device_auth import COOKIE_NAME, DeviceAuthStore
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.server import Studio
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class DevicePairingTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        analyzed(self.repo.path)
        self.repo.git("add", "-A")
        self.repo.git("commit", "-qm", "init")
        open_sprint(self.repo.path, home=self.tmp / "home")
        self.env = {**self.repo.env, "ORCH_HOME": str(self.tmp / "home")}
        self.port = free_port()
        self.studio = Studio(self.port, self.env)
        self.client = TestClient(create_app(self.studio))
        self.local_headers = {"X-Orch-Token": self.studio.token, "Host": f"127.0.0.1:{self.port}"}
        self.remote_headers = {"Host": f"127.0.0.1:{self.port}", "X-Forwarded-For": "203.0.113.50"}

    def test_local_session_without_token_still_forbidden(self):
        res = self.client.get("/api/session", headers={"Host": f"127.0.0.1:{self.port}"})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"]["code"], "api.error.auth.required")

    def test_remote_requires_device_cookie(self):
        res = self.client.get("/api/session", headers=self.remote_headers)
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["error"]["code"], "api.error.auth.required")

    def test_pairing_flow_and_remote_access(self):
        started = self.client.post(
            "/api/pairing/start",
            headers=self.local_headers,
            json={"publicHost": "192.168.1.10"},
        )
        self.assertEqual(started.status_code, 200)
        body = started.json()
        self.assertEqual(len(body["code"]), 6)
        self.assertEqual(body["qr"]["v"], 1)
        self.assertEqual(body["qr"]["host"], "192.168.1.10")

        bad = self.client.post(
            "/api/pairing/claim",
            headers=self.remote_headers,
            json={"pairingId": body["pairingId"], "code": "000000"},
        )
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(bad.json()["error"]["code"], "pairing.invalid_code")

        claimed = self.client.post(
            "/api/pairing/claim",
            headers=self.remote_headers,
            json={"pairingId": body["pairingId"], "code": body["code"], "label": "Test phone"},
        )
        self.assertEqual(claimed.status_code, 200)
        device = claimed.json()["device"]
        self.assertEqual(device["label"], "Test phone")
        self.assertFalse(device["revoked"])
        cookie = claimed.cookies.get(COOKIE_NAME)
        self.assertTrue(cookie)

        remote = dict(self.remote_headers)
        remote["Cookie"] = f"{COOKIE_NAME}={cookie}"
        session = self.client.get("/api/session", headers=remote)
        self.assertEqual(session.status_code, 200)
        self.assertEqual(session.json()["port"], self.port)

        listed = self.client.get("/api/devices", headers=self.local_headers)
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()["devices"]), 1)

        revoked = self.client.post(
            "/api/devices/revoke",
            headers=self.local_headers,
            json={"deviceId": device["id"]},
        )
        self.assertEqual(revoked.status_code, 200)

        blocked = self.client.get("/api/session", headers=remote)
        self.assertEqual(blocked.status_code, 403)

    def test_remote_cannot_start_pairing(self):
        res = self.client.post("/api/pairing/start", headers=self.remote_headers, json={})
        self.assertEqual(res.status_code, 403)

    def test_store_expired_claim(self):
        store = DeviceAuthStore(self.studio.home / "orch.db")
        challenge = store.start_pairing("127.0.0.1", self.port)
        with store._connect() as con:
            con.execute(
                "UPDATE pairing_challenges SET expires_at=? WHERE id=?",
                ("2000-01-01T00:00:00.000Z", challenge.pairing_id),
            )
        from orchstudio.application.errors import CodedError

        with self.assertRaises(CodedError) as ctx:
            store.claim_pairing(challenge.pairing_id, challenge.code)
        self.assertEqual(ctx.exception.code, "pairing.expired")


if __name__ == "__main__":
    unittest.main()