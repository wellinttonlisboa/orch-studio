"""Web Push (VAPID) subscriptions tied to paired devices."""

from __future__ import annotations

import base64
import json
import os
import sqlite3
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturesTimeoutError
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
_KIND_BAD = "bad"
_KIND_OK = "ok"
PUSH_DELIVERY_INTERVAL_SEC = 20.0
PUSH_SEND_TIMEOUT_SEC = 10.0
_SEND_POOL = ThreadPoolExecutor(max_workers=4, thread_name_prefix="orch-webpush")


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
    os.replace(tmp, path)
    if os.name != "nt":
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    return material


def vapid_public_view(home: Path) -> dict:
    material = load_or_create_vapid(home)
    return {"publicKey": material.public_key_b64url, "subject": material.subject}


@dataclass(frozen=True)
class PushPreferences:
    enabled: bool
    notify_you: bool
    notify_bad: bool
    notify_ok: bool


def _prefs_view(prefs: PushPreferences, subscribed: bool) -> dict:
    return {
        "enabled": prefs.enabled,
        "subscribed": subscribed,
        "notifyYou": prefs.notify_you,
        "notifyBad": prefs.notify_bad,
        "notifyOk": prefs.notify_ok,
    }


class PushPreferencesStore:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def _connect(self) -> sqlite3.Connection:
        from ..infrastructure.migrations import configure_sqlite_connection

        con = sqlite3.connect(self.db_path, timeout=10)
        con.row_factory = sqlite3.Row
        configure_sqlite_connection(con)
        return con

    def get(self, device_id: str) -> PushPreferences:
        device_id = str(device_id or "").strip()
        if not device_id:
            return PushPreferences(False, True, True, False)
        with self._connect() as con:
            row = con.execute(
                "SELECT enabled, notify_you, notify_bad, notify_ok FROM push_preferences WHERE device_id=?",
                (device_id,),
            ).fetchone()
        if not row:
            return PushPreferences(False, True, True, False)
        return PushPreferences(
            enabled=bool(row["enabled"]),
            notify_you=bool(row["notify_you"]),
            notify_bad=bool(row["notify_bad"]),
            notify_ok=bool(row["notify_ok"]),
        )

    def save(
        self,
        device_id: str,
        *,
        enabled: bool | None = None,
        notify_you: bool | None = None,
        notify_bad: bool | None = None,
        notify_ok: bool | None = None,
    ) -> PushPreferences:
        device_id = str(device_id or "").strip()
        if not device_id:
            raise CodedError("api.error.auth.required")
        current = self.get(device_id)
        next_prefs = PushPreferences(
            enabled=current.enabled if enabled is None else enabled,
            notify_you=current.notify_you if notify_you is None else notify_you,
            notify_bad=current.notify_bad if notify_bad is None else notify_bad,
            notify_ok=current.notify_ok if notify_ok is None else notify_ok,
        )
        now = utc_now_iso()
        with self._connect() as con:
            con.execute(
                "INSERT INTO push_preferences (device_id, enabled, notify_you, notify_bad, notify_ok, updated_at) "
                "VALUES (?,?,?,?,?,?) "
                "ON CONFLICT(device_id) DO UPDATE SET "
                "enabled=excluded.enabled, notify_you=excluded.notify_you, notify_bad=excluded.notify_bad, "
                "notify_ok=excluded.notify_ok, updated_at=excluded.updated_at",
                (
                    device_id,
                    int(next_prefs.enabled),
                    int(next_prefs.notify_you),
                    int(next_prefs.notify_bad),
                    int(next_prefs.notify_ok),
                    now,
                ),
            )
        return next_prefs

    def remove_device(self, device_id: str) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM push_preferences WHERE device_id=?", (device_id,))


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

    def delete_by_endpoint(self, endpoint: str) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM push_subscriptions WHERE endpoint=?", (endpoint,))


def push_payload_for_item(item: dict) -> dict:
    kind = str(item.get("kind") or _KIND_YOU)
    if kind == _KIND_BAD:
        code = "push.card_error"
    elif kind == _KIND_OK:
        code = "push.delivered"
    else:
        code = "push.needs_you"
    return {
        "code": code,
        "params": {
            "projectName": str(item.get("projectName") or ""),
            "card": str(item.get("card") or ""),
            "title": str(item.get("title") or ""),
            "type": str(item.get("type") or ""),
        },
        "url": str(item.get("href") or "/"),
        "tag": str(item.get("id") or ""),
    }


def _wants_push(prefs: PushPreferences, kind: str) -> bool:
    if not prefs.enabled:
        return False
    if kind == _KIND_YOU:
        return prefs.notify_you
    if kind == _KIND_BAD:
        return prefs.notify_bad
    if kind == _KIND_OK:
        return prefs.notify_ok
    return False


def _subscription_gone(exc: WebPushException) -> bool:
    code = getattr(exc, "status_code", None)
    if code in (404, 410):
        return True
    response = getattr(exc, "response", None)
    if response is not None:
        return getattr(response, "status_code", None) in (404, 410)
    return False


def _webpush_call(
    home: Path,
    subscription: dict,
    payload: dict,
    *,
    ttl: int,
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


def send_web_push(
    home: Path,
    subscription: dict,
    payload: dict,
    *,
    ttl: int = 300,
    timeout: float = PUSH_SEND_TIMEOUT_SEC,
) -> None:
    future = _SEND_POOL.submit(_webpush_call, home, subscription, payload, ttl=ttl)
    try:
        future.result(timeout=timeout)
    except FuturesTimeoutError as error:
        future.cancel()
        raise TimeoutError("web push send timed out") from error


def deliver_needs_you(studio: Studio) -> int:
    """Push unread notifications to subscribed devices (once per device per item), honoring preferences."""
    from .notifications import _collect_items, _read_store

    read = _read_store(studio.home)
    db = studio.home / "orch.db"
    store = PushSubscriptionStore(db)
    prefs_store = PushPreferencesStore(db)
    subs = store.all_subscriptions()
    if not subs:
        return 0
    items = [row for row in _collect_items(studio) if row.get("kind") in (_KIND_YOU, _KIND_BAD, _KIND_OK)]
    sent = 0
    prefs_cache: dict[str, PushPreferences] = {}
    for item in items:
        nid = str(item.get("id") or "")
        if not nid or nid in read:
            continue
        kind = str(item.get("kind") or _KIND_YOU)
        payload = push_payload_for_item(item)
        for device_id, subscription in subs:
            if device_id not in prefs_cache:
                prefs_cache[device_id] = prefs_store.get(device_id)
            if not _wants_push(prefs_cache[device_id], kind):
                continue
            if store.was_delivered(nid, device_id):
                continue
            endpoint = str(subscription.get("endpoint") or "")
            try:
                send_web_push(studio.home, subscription, payload)
            except WebPushException as exc:
                if endpoint and _subscription_gone(exc):
                    store.delete_by_endpoint(endpoint)
                continue
            except (TimeoutError, OSError):
                continue
            store.mark_delivered(nid, device_id)
            sent += 1
    return sent


def watch_push_delivery(
    studio: Studio,
    stop: threading.Event | None = None,
    interval: float = PUSH_DELIVERY_INTERVAL_SEC,
) -> threading.Thread:
    """Background loop in orch serve: push unread needs-you items without blocking HTTP handlers."""
    stop = stop or threading.Event()

    def loop() -> None:
        while True:
            try:
                deliver_needs_you(studio)
            except Exception:
                pass
            if stop.wait(interval):
                return

    thread = threading.Thread(target=loop, name="orch-push-delivery", daemon=True)
    thread.start()
    return thread


def subscribe_view(studio: Studio, device_id: str, body: dict) -> dict:
    return PushSubscriptionStore(studio.home / "orch.db").subscribe(device_id, body)


def unsubscribe_view(studio: Studio, device_id: str, body: dict) -> dict:
    return PushSubscriptionStore(studio.home / "orch.db").unsubscribe(device_id, body)


def push_enabled_device_ids(db_path: Path) -> set[str]:
    """Devices that receive pushes: alerts switched on and at least one subscription."""
    store = PushSubscriptionStore(db_path)
    with store._connect() as con:
        rows = con.execute(
            "SELECT DISTINCT s.device_id FROM push_subscriptions s "
            "JOIN push_preferences p ON p.device_id = s.device_id WHERE p.enabled = 1"
        ).fetchall()
    return {str(r["device_id"]) for r in rows}


def preferences_view(studio: Studio, device_id: str) -> dict:
    db = studio.home / "orch.db"
    subs = PushSubscriptionStore(db)
    prefs = PushPreferencesStore(db).get(device_id)
    subscribed = bool(subs.list_for_device(device_id))
    return _prefs_view(prefs, subscribed)


def preferences_update(studio: Studio, device_id: str, body: dict) -> dict:
    db = studio.home / "orch.db"
    subs = PushSubscriptionStore(db)
    prefs_store = PushPreferencesStore(db)
    prefs = prefs_store.save(
        device_id,
        enabled=body.get("enabled") if "enabled" in body else None,
        notify_you=body.get("notifyYou") if "notifyYou" in body else None,
        notify_bad=body.get("notifyBad") if "notifyBad" in body else None,
        notify_ok=body.get("notifyOk") if "notifyOk" in body else None,
    )
    subscribed = bool(subs.list_for_device(device_id))
    return _prefs_view(prefs, subscribed)
