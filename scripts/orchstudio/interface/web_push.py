"""Web Push (VAPID) subscriptions tied to paired devices."""

from __future__ import annotations

import base64
import json
import sqlite3
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

from ..application.errors import CodedError
from ..domain.timeutil import utc_now_iso

if TYPE_CHECKING:
    from .server import Studio

VAPID_FILENAME = "vapid.json"
DEFAULT_VAPID_SUBJECT = "mailto:orch-studio@local"
_KIND_YOU = "you"


@dataclass(frozen=True)
class VapidMaterial:
    private_pem: str
    public_key_b64url: str
    subject: str


def _vapid_path(home: Path) -> Path:
    return home / VAPID_FILENAME


def _public_b64url(vapid: Vapid) -> str:
    raw = vapid.public_key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def load_or_create_vapid(home: Path) -> VapidMaterial:
    path = _vapid_path(home)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_file():
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            pem = str(raw.get("privateKeyPem") or "")
            subject = str(raw.get("subject") or DEFAULT_VAPID_SUBJECT)
            if not pem:
                raise ValueError("missing privateKeyPem")
            vapid = Vapid.from_pem(pem.encode("utf-8"))
            return VapidMaterial(private_pem=pem, public_key_b64url=_public_b64url(vapid), subject=subject)
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            pass
    vapid = Vapid()
    vapid.generate_keys()
    pem = vapid.private_pem().decode("utf-8")
    material = VapidMaterial(
        private_pem=pem,
        public_key_b64url=_public_b64url(vapid),
        subject=DEFAULT_VAPID_SUBJECT,
    )
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(
        json.dumps({"privateKeyPem": pem, "subject": material.subject}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    import os

    os.replace(tmp, path)
    return material


def vapid_public_view(home: Path) -> dict:
    material = load_or_create_vapid(home)
    return {"publicKey": material.public_key_b64url, "subject": material.subject}


class PushSubscriptionStore:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def _connect(self) -> sqlite3.Connection:
        from ..infrastructure.migrations import configure_sqlite_connection

        con = sqlite3.connect(self.db_path, timeout=10)
        con.row_factory = sqlite3.Row
        configure_sqlite_connection(con)
        return con

    def subscribe(self, device_id: str, body: dict) -> dict:
        endpoint = str(body.get("endpoint") or "").strip()
        keys = body.get("keys") if isinstance(body.get("keys"), dict) else {}
        p256dh = str(keys.get("p256dh") or "").strip()
        auth_key = str(keys.get("auth") or "").strip()
        if not endpoint or not p256dh or not auth_key:
            raise CodedError("push.invalid_subscription")
        sub_id = uuid.uuid4().hex
        now = utc_now_iso()
        with self._connect() as con:
            con.execute(
                "DELETE FROM push_subscriptions WHERE endpoint=? AND device_id<>?",
                (endpoint, device_id),
            )
            con.execute(
                "INSERT INTO push_subscriptions (id, device_id, endpoint, p256dh, auth_key, created_at) "
                "VALUES (?,?,?,?,?,?) "
                "ON CONFLICT(endpoint) DO UPDATE SET device_id=excluded.device_id, "
                "p256dh=excluded.p256dh, auth_key=excluded.auth_key",
                (sub_id, device_id, endpoint, p256dh, auth_key, now),
            )
        return {"ok": True}

    def unsubscribe(self, device_id: str, body: dict) -> dict:
        endpoint = str(body.get("endpoint") or "").strip()
        if not endpoint:
            raise CodedError("push.invalid_subscription")
        with self._connect() as con:
            con.execute(
                "DELETE FROM push_subscriptions WHERE endpoint=? AND device_id=?",
                (endpoint, device_id),
            )
        return {"ok": True}

    def remove_device(self, device_id: str) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM push_subscriptions WHERE device_id=?", (device_id,))

    def list_for_device(self, device_id: str) -> list[dict]:
        with self._connect() as con:
            rows = con.execute(
                "SELECT endpoint, p256dh, auth_key FROM push_subscriptions WHERE device_id=?",
                (device_id,),
            ).fetchall()
        return [
            {"endpoint": str(r["endpoint"]), "keys": {"p256dh": str(r["p256dh"]), "auth": str(r["auth_key"])}}
            for r in rows
        ]

    def all_subscriptions(self) -> list[tuple[str, dict]]:
        with self._connect() as con:
            rows = con.execute(
                "SELECT device_id, endpoint, p256dh, auth_key FROM push_subscriptions",
            ).fetchall()
        out: list[tuple[str, dict]] = []
        for r in rows:
            out.append(
                (
                    str(r["device_id"]),
                    {
                        "endpoint": str(r["endpoint"]),
                        "keys": {"p256dh": str(r["p256dh"]), "auth": str(r["auth_key"])},
                    },
                )
            )
        return out

    def mark_delivered(self, notification_id: str, device_id: str) -> None:
        with self._connect() as con:
            con.execute(
                "INSERT OR IGNORE INTO push_deliveries (notification_id, device_id, sent_at) VALUES (?,?,?)",
                (notification_id, device_id, utc_now_iso()),
            )

    def was_delivered(self, notification_id: str, device_id: str) -> bool:
        with self._connect() as con:
            row = con.execute(
                "SELECT 1 FROM push_deliveries WHERE notification_id=? AND device_id=?",
                (notification_id, device_id),
            ).fetchone()
        return row is not None


def push_payload_for_item(item: dict) -> dict:
    return {
        "code": "push.needs_you",
        "params": {
            "projectName": str(item.get("projectName") or ""),
            "card": str(item.get("card") or ""),
            "title": str(item.get("title") or ""),
            "type": str(item.get("type") or ""),
        },
        "url": str(item.get("href") or "/"),
        "tag": str(item.get("id") or ""),
    }


def send_web_push(
    home: Path,
    subscription: dict,
    payload: dict,
    *,
    ttl: int = 300,
) -> None:
    material = load_or_create_vapid(home)
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    webpush(
        subscription_info=subscription,
        data=data,
        vapid_private_key=material.private_pem,
        vapid_claims={"sub": material.subject},
        ttl=ttl,
    )


def deliver_needs_you(studio: Studio) -> int:
    """Push unread 'needs you' notifications to subscribed devices (once per device per item)."""
    from .notifications import _collect_items, _read_store

    read = _read_store(studio.home)
    store = PushSubscriptionStore(studio.home / "orch.db")
    subs = store.all_subscriptions()
    if not subs:
        return 0
    items = [row for row in _collect_items(studio) if row.get("kind") == _KIND_YOU]
    sent = 0
    for item in items:
        nid = str(item.get("id") or "")
        if not nid or nid in read:
            continue
        payload = push_payload_for_item(item)
        for device_id, subscription in subs:
            if store.was_delivered(nid, device_id):
                continue
            try:
                send_web_push(studio.home, subscription, payload)
            except WebPushException:
                continue
            store.mark_delivered(nid, device_id)
            sent += 1
    return sent


def subscribe_view(studio: Studio, device_id: str, body: dict) -> dict:
    return PushSubscriptionStore(studio.home / "orch.db").subscribe(device_id, body)


def unsubscribe_view(studio: Studio, device_id: str, body: dict) -> dict:
    return PushSubscriptionStore(studio.home / "orch.db").unsubscribe(device_id, body)
