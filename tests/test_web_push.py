"""Web Push backend (VAPID, subscribe, deliver needs-you)."""

import json
import os
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))
sys.path.insert(0, str(STUDIO_ROOT / "tests"))

from pywebpush import WebPushException

from orchstudio.interface.device_auth import COOKIE_NAME
from orchstudio.interface.fastapi_app import create_app
from orchstudio.interface.notifications import notifications_view
from orchstudio.interface.server import Studio
from orchstudio.interface.web_push import (
    PushSubscriptionStore,
    load_or_create_vapid,
    push_payload_for_item,
    vapid_public_view,
    watch_push_delivery,
)
from sprint_fixture import analyzed, open_sprint
from test_cli import Repo
from test_device_pairing import free_port


class WebPushTest(unittest.TestCase):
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

    def _pair_phone(self) -> str:
        started = self.client.post("/api/pairing/start", headers=self.local_headers, json={})
        body = started.json()
        claimed = self.client.post(
            "/api/pairing/claim",
            headers=self.remote_headers,
            json={"pairingId": body["pairingId"], "code": body["code"]},
        )
        return claimed.cookies[COOKIE_NAME]

    def test_vapid_keys_created_under_orch_home_not_git(self):
        material = load_or_create_vapid(self.studio.home)
        self.assertTrue((self.studio.home / "vapid.json").is_file())
        path = self.studio.home / "vapid.json"
        self.assertNotEqual(Path(STUDIO_ROOT), path.parent)
        again = load_or_create_vapid(self.studio.home)
        self.assertEqual(material.public_key_b64url, again.public_key_b64url)
        view = vapid_public_view(self.studio.home)
        self.assertEqual(view["publicKey"], material.public_key_b64url)
        self.assertIn("subject", view)

    @unittest.skipUnless(os.name != "nt", "unix file mode")
    def test_vapid_json_created_mode_0600(self):
        home = self.tmp / "vapid-home"
        load_or_create_vapid(home)
        mode = (home / "vapid.json").stat().st_mode & 0o777
        self.assertEqual(0o600, mode)

    def test_vapid_public_without_auth(self):
        res = self.client.get("/api/push/vapid-public", headers={"Host": f"127.0.0.1:{self.port}"})
        self.assertEqual(res.status_code, 200)
        self.assertIn("publicKey", res.json())

    def test_push_preferences_default_and_patch(self):
        cookie = self._pair_phone()
        headers = {**self.remote_headers, "Cookie": f"{COOKIE_NAME}={cookie}"}
        res = self.client.get("/api/push/preferences", headers=headers)
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertFalse(body["enabled"])
        self.assertTrue(body["notifyYou"])
        self.assertTrue(body["notifyBad"])
        self.assertFalse(body["notifyOk"])
        self.assertFalse(body["subscribed"])
        patched = self.client.patch(
            "/api/push/preferences",
            headers=headers,
            json={"enabled": True, "notifyOk": True, "notifyYou": False},
        )
        self.assertEqual(patched.status_code, 200)
        out = patched.json()
        self.assertTrue(out["enabled"])
        self.assertFalse(out["notifyYou"])
        self.assertTrue(out["notifyOk"])

    def test_push_preferences_requires_device_cookie(self):
        res = self.client.get("/api/push/preferences", headers=self.remote_headers)
        self.assertEqual(res.status_code, 403)

    def test_subscribe_requires_device_cookie(self):
        res = self.client.post(
            "/api/push/subscribe",
            headers=self.remote_headers,
            json={"endpoint": "https://push.example/x", "keys": {"p256dh": "a", "auth": "b"}},
        )
        self.assertEqual(res.status_code, 403)

    def test_subscribe_and_unsubscribe_via_fastapi_middleware_cookie(self):
        """FastAPI catch-all POST must read Cookie from the request (middleware), not only stdlib HTTP."""
        cookie = self._pair_phone()
        headers = {**self.remote_headers, "Cookie": f"{COOKIE_NAME}={cookie}"}
        sub = {
            "endpoint": "https://push.example/end/1",
            "keys": {"p256dh": "BB", "auth": "CC"},
        }
        ok = self.client.post("/api/push/subscribe", headers=headers, json=sub)
        self.assertEqual(ok.status_code, 200)
        store = PushSubscriptionStore(self.studio.home / "orch.db")
        device_id = cookie.split(".", 1)[0]
        self.assertEqual(1, len(store.list_for_device(device_id)))
        gone = self.client.post("/api/push/unsubscribe", headers=headers, json={"endpoint": sub["endpoint"]})
        self.assertEqual(gone.status_code, 200)
        self.assertEqual(0, len(store.list_for_device(device_id)))

    @mock.patch("orchstudio.interface.web_push.deliver_needs_you")
    def test_notifications_get_does_not_trigger_push_delivery(self, mock_deliver):
        notifications_view(self.studio)
        mock_deliver.assert_not_called()

    def test_push_payload_shape(self):
        payload = push_payload_for_item(
            {
                "id": "demo/1/you",
                "projectName": "demo",
                "card": "1",
                "title": "Task",
                "type": "Review",
                "href": "/p/demo/c/1/review",
            }
        )
        self.assertEqual(payload["code"], "push.needs_you")
        self.assertEqual(payload["params"]["card"], "1")
        self.assertEqual(payload["url"], "/p/demo/c/1/review")

    @mock.patch("orchstudio.interface.web_push.webpush")
    def test_deliver_skips_already_sent(self, mock_webpush):
        cookie = self._pair_phone()
        device_id = cookie.split(".", 1)[0]
        store = PushSubscriptionStore(self.studio.home / "orch.db")
        store.subscribe(
            device_id,
            {"endpoint": "https://push.example/e", "keys": {"p256dh": "p", "auth": "a"}},
        )
        from orchstudio.interface.web_push import PushPreferencesStore

        PushPreferencesStore(self.studio.home / "orch.db").save(device_id, enabled=True)
        item = {
            "id": "demo/1/you",
            "kind": "you",
            "projectName": "demo",
            "card": "1",
            "title": "Task",
            "type": "Review",
            "href": "/p/demo/c/1",
        }
        from orchstudio.interface.web_push import deliver_needs_you

        with mock.patch("orchstudio.interface.notifications._collect_items", return_value=[item]):
            sent = deliver_needs_you(self.studio)
            self.assertEqual(1, sent)
            mock_webpush.assert_called_once()
            data_arg = mock_webpush.call_args.kwargs.get("data")
            if data_arg is None:
                data_arg = mock_webpush.call_args[1].get("data")
            payload = json.loads(data_arg.decode("utf-8"))
            self.assertEqual(payload["code"], "push.needs_you")
            sent2 = deliver_needs_you(self.studio)
            self.assertEqual(0, sent2)
            self.assertEqual(1, mock_webpush.call_count)

    @mock.patch("orchstudio.interface.web_push.webpush")
    def test_deliver_skips_when_notify_you_disabled(self, mock_webpush):
        cookie = self._pair_phone()
        device_id = cookie.split(".", 1)[0]
        headers = {**self.remote_headers, "Cookie": f"{COOKIE_NAME}={cookie}"}
        db = self.studio.home / "orch.db"
        store = PushSubscriptionStore(db)
        store.subscribe(
            device_id,
            {"endpoint": "https://push.example/e2", "keys": {"p256dh": "p", "auth": "a"}},
        )
        from orchstudio.interface.web_push import PushPreferencesStore, deliver_needs_you

        PushPreferencesStore(db).save(device_id, enabled=True, notify_you=False)
        item = {
            "id": "demo/3/you",
            "kind": "you",
            "projectName": "demo",
            "card": "3",
            "title": "Task",
            "type": "Review",
            "href": "/p/demo/c/3",
        }
        with mock.patch("orchstudio.interface.notifications._collect_items", return_value=[item]):
            sent = deliver_needs_you(self.studio)
        self.assertEqual(0, sent)
        mock_webpush.assert_not_called()

    @mock.patch("orchstudio.interface.web_push.webpush")
    def test_deliver_drops_subscription_on_410(self, mock_webpush):
        mock_webpush.side_effect = WebPushException("gone", response=type("R", (), {"status_code": 410})())
        cookie = self._pair_phone()
        device_id = cookie.split(".", 1)[0]
        store = PushSubscriptionStore(self.studio.home / "orch.db")
        store.subscribe(
            device_id,
            {"endpoint": "https://push.example/expired", "keys": {"p256dh": "p", "auth": "a"}},
        )
        from orchstudio.interface.web_push import PushPreferencesStore

        PushPreferencesStore(self.studio.home / "orch.db").save(device_id, enabled=True)
        item = {
            "id": "demo/2/you",
            "kind": "you",
            "projectName": "demo",
            "card": "2",
            "title": "Task",
            "type": "Review",
            "href": "/p/demo/c/2",
        }
        from orchstudio.interface.web_push import deliver_needs_you

        with mock.patch("orchstudio.interface.notifications._collect_items", return_value=[item]):
            sent = deliver_needs_you(self.studio)
        self.assertEqual(0, sent)
        self.assertEqual([], store.list_for_device(device_id))

    @mock.patch("orchstudio.interface.web_push.deliver_needs_you")
    def test_watch_push_delivery_runs_in_background(self, mock_deliver):
        stop = threading.Event()
        watch_push_delivery(self.studio, stop=stop, interval=0.05)
        for _ in range(30):
            if mock_deliver.call_count >= 2:
                break
            stop.wait(0.05)
        stop.set()
        self.assertGreaterEqual(mock_deliver.call_count, 1)


if __name__ == "__main__":
    unittest.main()
