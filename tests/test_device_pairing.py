"""Device pairing and remote API auth (httpOnly per-device cookie)."""

import asyncio
import socket
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from orchstudio.interface.api_auth import authorize, client_host
from orchstudio.interface.api_dispatch import request_lang
from orchstudio.interface.device_auth import COOKIE_NAME, PAIRING_MAX_FAILED_ATTEMPTS, DeviceAuthStore
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.request_context import set_revoke_auth_barrier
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

    def test_pairing_claim_explicit_route_honors_orch_lang(self):
        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        body = started.json()
        seen: dict[str, str] = {}
        real_post = self.studio.post

        def post_capture(path: str, payload: dict):
            seen["lang"] = request_lang(self.studio)
            return real_post(path, payload)

        with mock.patch.object(self.studio, "post", side_effect=post_capture):
            res = self.client.post(
                "/api/pairing/claim",
                headers={**self.remote_headers, "X-Orch-Lang": "es"},
                json={"pairingId": body["pairingId"], "code": "000000"},
            )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["error"]["code"], "pairing.invalid_code")
        self.assertEqual("es", seen["lang"])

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
        self.assertNotIn("currentDeviceId", listed.json())

        remote_list = self.client.get("/api/devices", headers=remote)
        self.assertEqual(remote_list.status_code, 200)
        self.assertEqual(remote_list.json()["currentDeviceId"], device["id"])

        revoked = self.client.post(
            "/api/devices/revoke",
            headers=self.local_headers,
            json={"deviceId": device["id"]},
        )
        self.assertEqual(revoked.status_code, 200)

        blocked = self.client.get("/api/session", headers=remote)
        self.assertEqual(blocked.status_code, 403)
        empty = self.client.get("/api/devices", headers=self.local_headers)
        self.assertEqual(empty.json()["devices"], [])

    def _pair_device(self, label: str, remote_headers: dict | None = None):
        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        body = started.json()
        headers = remote_headers or dict(self.remote_headers)
        claimed = self.client.post(
            "/api/pairing/claim",
            headers=headers,
            json={"pairingId": body["pairingId"], "code": body["code"], "label": label},
        )
        self.assertEqual(claimed.status_code, 200)
        device = claimed.json()["device"]
        cookie = claimed.cookies.get(COOKIE_NAME)
        session_headers = {**headers, "Cookie": f"{COOKIE_NAME}={cookie}"}
        return device, session_headers

    def test_remote_cannot_revoke_other_device(self):
        first, remote_a = self._pair_device("Phone A")
        second, remote_b = self._pair_device("Phone B")
        self.assertNotEqual(first["id"], second["id"])
        forbidden = self.client.post(
            "/api/devices/revoke",
            headers=remote_a,
            json={"deviceId": second["id"]},
        )
        self.assertEqual(forbidden.status_code, 400)
        self.assertEqual(forbidden.json()["error"]["code"], "device.revoke_forbidden")
        still_ok = self.client.get("/api/session", headers=remote_b)
        self.assertEqual(still_ok.status_code, 200)

    def test_remote_can_revoke_self(self):
        device, remote = self._pair_device("Phone")
        ok = self.client.post(
            "/api/devices/revoke",
            headers=remote,
            json={"deviceId": device["id"]},
        )
        self.assertEqual(ok.status_code, 200)
        blocked = self.client.get("/api/session", headers=remote)
        self.assertEqual(blocked.status_code, 403)

    def test_device_sign_out_revokes_its_session_and_clears_the_cookie(self):
        device, remote = self._pair_device("Phone")
        other, remote_other = self._pair_device("Tablet")
        out = self.client.post("/api/devices/sign-out", headers=remote)
        self.assertEqual(out.status_code, 200)
        self.assertEqual(out.json(), {"ok": True})
        set_cookie = out.headers.get("set-cookie", "")
        self.assertIn(f"{COOKIE_NAME}=", set_cookie)
        self.assertIn("Max-Age=0", set_cookie)
        self.assertIn("HttpOnly", set_cookie)
        blocked = self.client.get("/api/session", headers=remote)
        self.assertEqual(blocked.status_code, 403)
        listed = self.client.get("/api/devices", headers=self.local_headers).json()["devices"]
        ids = {d["id"] for d in listed}
        self.assertNotIn(device["id"], ids)
        self.assertIn(other["id"], ids)
        still_ok = self.client.get("/api/session", headers=remote_other)
        self.assertEqual(still_ok.status_code, 200)

    def test_local_studio_sign_out_revokes_no_device(self):
        device, remote = self._pair_device("Phone")
        out = self.client.post("/api/devices/sign-out", headers=self.local_headers)
        self.assertEqual(out.status_code, 200)
        self.assertEqual(self.client.get("/api/session", headers=remote).status_code, 200)
        listed = self.client.get("/api/devices", headers=self.local_headers).json()["devices"]
        self.assertIn(device["id"], {d["id"] for d in listed})

    def test_sign_out_without_a_session_is_forbidden(self):
        out = self.client.post("/api/devices/sign-out", headers=self.remote_headers)
        self.assertEqual(out.status_code, 403)

    def test_concurrent_studio_request_does_not_widen_device_revoke(self):
        """Concurrent asyncio tasks must not share per-request auth on one event-loop thread."""
        _device_a, remote_a = self._pair_device("Phone A")
        device_b, remote_b = self._pair_device("Phone B")
        device_at_barrier = threading.Event()
        host = f"127.0.0.1:{self.port}"

        def barrier() -> None:
            device_at_barrier.set()
            # While this worker sleeps, the studio list request runs on the event loop and may
            # set auth=studio; revoke must still see auth=device in this task afterward.
            time.sleep(0.35)

        set_revoke_auth_barrier(barrier)
        try:
            transport = ASGITransport(app=create_app(self.studio))

            async def run_race() -> tuple[object, object]:
                async with AsyncClient(transport=transport, base_url="http://testserver") as client:

                    async def async_revoke():
                        return await client.post(
                            "/api/devices/revoke",
                            headers={**remote_a, "Host": host},
                            json={"deviceId": device_b["id"]},
                        )

                    async def async_studio():
                        assert await asyncio.to_thread(device_at_barrier.wait, 5)
                        return await client.get("/api/devices", headers={**self.local_headers, "Host": host})

                    return await asyncio.gather(async_revoke(), async_studio())

            revoke_res, list_res = asyncio.run(run_race())
            self.assertEqual(list_res.status_code, 200)
            self.assertEqual(revoke_res.status_code, 400)
            self.assertEqual(revoke_res.json()["error"]["code"], "device.revoke_forbidden")
        finally:
            set_revoke_auth_barrier(None)

        still_ok = self.client.get("/api/session", headers=remote_b)
        self.assertEqual(still_ok.status_code, 200)

    def test_remote_cannot_start_pairing(self):
        res = self.client.post("/api/pairing/start", headers=self.remote_headers, json={})
        self.assertEqual(res.status_code, 403)

    def test_xff_ignored_when_tcp_peer_not_loopback(self):
        self.assertEqual("198.51.100.2", client_host("198.51.100.2", "127.0.0.1"))

    def test_xff_spoof_does_not_grant_studio_token(self):
        host = f"127.0.0.1:{self.port}"
        mode = authorize(
            self.studio,
            method="GET",
            path="/api/session",
            host_header=host,
            peer="198.51.100.2",
            forwarded="127.0.0.1",
            token_header=self.studio.token,
            query_token=None,
            cookie_header=None,
        )
        self.assertIsNone(mode)

    def test_loopback_proxy_with_xff_is_remote(self):
        host = f"127.0.0.1:{self.port}"
        headers = {
            "X-Orch-Token": self.studio.token,
            "Host": host,
            "X-Forwarded-For": "203.0.113.50",
        }
        res = self.client.get("/api/session", headers=headers)
        self.assertEqual(res.status_code, 403)

    def test_pairing_brute_force_per_challenge(self):
        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        body = started.json()
        for _ in range(PAIRING_MAX_FAILED_ATTEMPTS - 1):
            bad = self.client.post(
                "/api/pairing/claim",
                headers=self.remote_headers,
                json={"pairingId": body["pairingId"], "code": "000000"},
            )
            self.assertEqual(bad.json()["error"]["code"], "pairing.invalid_code")
        locked = self.client.post(
            "/api/pairing/claim",
            headers=self.remote_headers,
            json={"pairingId": body["pairingId"], "code": "000000"},
        )
        self.assertEqual(locked.json()["error"]["code"], "pairing.too_many_attempts")
        gone = self.client.post(
            "/api/pairing/claim",
            headers=self.remote_headers,
            json={"pairingId": body["pairingId"], "code": body["code"]},
        )
        self.assertEqual(gone.json()["error"]["code"], "pairing.expired")

    def test_pairing_global_claim_rate_limit(self):
        from orchstudio.interface import device_auth

        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        pairing_id = started.json()["pairingId"]
        with mock.patch.object(device_auth, "PAIRING_CLAIM_FAILURES_PER_MINUTE", 3):
            device_auth._pairing_failures.clear()
            for _ in range(3):
                res = self.client.post(
                    "/api/pairing/claim",
                    headers=self.remote_headers,
                    json={"pairingId": pairing_id, "code": "111111"},
                )
                self.assertEqual(res.json()["error"]["code"], "pairing.invalid_code")
            limited = self.client.post(
                "/api/pairing/claim",
                headers=self.remote_headers,
                json={"pairingId": pairing_id, "code": "111111"},
            )
            self.assertEqual(limited.json()["error"]["code"], "pairing.rate_limited")

    def test_device_cookie_secure_behind_https_proxy(self):
        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        body = started.json()
        proxied = {
            **self.remote_headers,
            "X-Forwarded-Proto": "https",
        }
        claimed = self.client.post(
            "/api/pairing/claim",
            headers=proxied,
            json={"pairingId": body["pairingId"], "code": body["code"]},
        )
        self.assertEqual(claimed.status_code, 200)
        set_cookie = claimed.headers.get("set-cookie", "")
        self.assertIn("Secure", set_cookie)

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
