"""Per-device sessions for remote API access (pairing code + httpOnly cookie)."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import threading
import time
import uuid
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from ..application.errors import CodedError
from ..domain.timeutil import utc_now_iso

PAIRING_TTL_SECONDS = 300
PAIRING_MAX_FAILED_ATTEMPTS = 5
PAIRING_CLAIM_FAILURES_PER_MINUTE = 60
SESSION_DAYS = 30
SESSION_SECONDS = SESSION_DAYS * 24 * 3600
COOKIE_NAME = "orch_device"

_pairing_fail_lock = threading.Lock()
_pairing_failures: dict[str, list[float]] = defaultdict(list)


def _prune_failures(now: float, window: float = 60.0) -> None:
    cutoff = now - window
    dead = [k for k, times in _pairing_failures.items() if not times or times[-1] < cutoff]
    for k in dead:
        _pairing_failures.pop(k, None)
    for times in _pairing_failures.values():
        while times and times[0] < cutoff:
            times.pop(0)


def check_pairing_claim_rate_limit(client_key: str) -> None:
    key = (client_key or "").strip() or "unknown"
    now = time.monotonic()
    with _pairing_fail_lock:
        _prune_failures(now)
        times = _pairing_failures.get(key, [])
        if len(times) >= PAIRING_CLAIM_FAILURES_PER_MINUTE:
            raise CodedError("pairing.rate_limited")


def record_pairing_claim_failure(client_key: str) -> None:
    key = (client_key or "").strip() or "unknown"
    now = time.monotonic()
    with _pairing_fail_lock:
        _prune_failures(now)
        _pairing_failures[key].append(now)


def _hash_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def _new_code(existing: set[str]) -> str:
    for _ in range(32):
        code = f"{secrets.randbelow(1_000_000):06d}"
        if code not in existing:
            return code
    raise CodedError("pairing.unavailable")


@dataclass(frozen=True)
class PairingChallenge:
    pairing_id: str
    code: str
    expires_at: str
    qr: dict


def pairing_view(challenge: PairingChallenge) -> dict:
    return {
        "pairingId": challenge.pairing_id,
        "code": challenge.code,
        "expiresAt": challenge.expires_at,
        "qr": challenge.qr,
    }


def device_view(session: DeviceSession, *, push_enabled: bool = False) -> dict:
    return {
        "id": session.id,
        "label": session.label,
        "createdAt": session.created_at,
        "expiresAt": session.expires_at,
        "lastSeenAt": session.last_seen_at,
        "revoked": session.revoked,
        "pushEnabled": push_enabled,
    }


@dataclass(frozen=True)
class DeviceSession:
    id: str
    label: str
    created_at: str
    expires_at: str
    last_seen_at: str
    revoked: bool


class DeviceAuthStore:
    def __init__(self, db_path: Path):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def _connect(self) -> sqlite3.Connection:
        from ..infrastructure.migrations import configure_sqlite_connection

        con = sqlite3.connect(self.db_path, timeout=10)
        con.row_factory = sqlite3.Row
        configure_sqlite_connection(con)
        return con

    def _purge_expired(self, con: sqlite3.Connection) -> None:
        now = utc_now_iso()
        con.execute("DELETE FROM pairing_challenges WHERE expires_at < ?", (now,))
        con.execute(
            "UPDATE device_sessions SET revoked_at=? WHERE revoked_at IS NULL AND expires_at < ?",
            (now, now),
        )

    def start_pairing(self, public_host: str, port: int) -> PairingChallenge:
        from datetime import UTC, datetime, timedelta

        pairing_id = uuid.uuid4().hex
        expires = datetime.now(UTC) + timedelta(seconds=PAIRING_TTL_SECONDS)
        expires_at = expires.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        created_at = utc_now_iso()
        with self._connect() as con:
            self._purge_expired(con)
            rows = con.execute(
                "SELECT code FROM pairing_challenges WHERE expires_at >= ?",
                (created_at,),
            ).fetchall()
            code = _new_code({str(r["code"]) for r in rows})
            con.execute(
                "INSERT INTO pairing_challenges (id, code, expires_at, created_at) VALUES (?,?,?,?)",
                (pairing_id, code, expires_at, created_at),
            )
        host = (public_host or "127.0.0.1").strip() or "127.0.0.1"
        qr = {"v": 1, "pairingId": pairing_id, "host": host, "port": int(port)}
        return PairingChallenge(pairing_id=pairing_id, code=code, expires_at=expires_at, qr=qr)

    def claim_pairing(
        self, pairing_id: str, code: str, label: str = "", *, client_key: str = ""
    ) -> tuple[str, DeviceSession]:
        pairing_id = str(pairing_id or "").strip()
        code = str(code or "").strip()
        if not pairing_id or not code:
            record_pairing_claim_failure(client_key)
            raise CodedError("pairing.invalid_code")
        if len(code) != 6 or not code.isdigit():
            record_pairing_claim_failure(client_key)
            raise CodedError("pairing.invalid_code")
        check_pairing_claim_rate_limit(client_key)
        from datetime import UTC, datetime, timedelta

        now = utc_now_iso()
        device_id = uuid.uuid4().hex
        secret = secrets.token_urlsafe(32)
        secret_hash = _hash_secret(secret)
        expires = datetime.now(UTC) + timedelta(seconds=SESSION_SECONDS)
        expires_at = expires.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        clean_label = " ".join(str(label or "").split())[:80]
        with self._connect() as con:
            self._purge_expired(con)
            row = con.execute(
                "SELECT code, expires_at, failed_attempts FROM pairing_challenges WHERE id=?",
                (pairing_id,),
            ).fetchone()
            if row is None:
                record_pairing_claim_failure(client_key)
                raise CodedError("pairing.expired")
            if str(row["expires_at"]) < now:
                con.execute("DELETE FROM pairing_challenges WHERE id=?", (pairing_id,))
                con.commit()
                record_pairing_claim_failure(client_key)
                raise CodedError("pairing.expired")
            if not hmac.compare_digest(str(row["code"]), code):
                failed = int(row["failed_attempts"] or 0) + 1
                if failed >= PAIRING_MAX_FAILED_ATTEMPTS:
                    con.execute("DELETE FROM pairing_challenges WHERE id=?", (pairing_id,))
                    con.commit()
                    record_pairing_claim_failure(client_key)
                    raise CodedError("pairing.too_many_attempts")
                con.execute(
                    "UPDATE pairing_challenges SET failed_attempts=? WHERE id=?",
                    (failed, pairing_id),
                )
                con.commit()
                record_pairing_claim_failure(client_key)
                raise CodedError("pairing.invalid_code")
            con.execute("DELETE FROM pairing_challenges WHERE id=?", (pairing_id,))
            con.execute(
                "INSERT INTO device_sessions (id, label, secret_hash, created_at, expires_at, last_seen_at, revoked_at) "
                "VALUES (?,?,?,?,?,?,NULL)",
                (device_id, clean_label, secret_hash, now, expires_at, now),
            )
        token = f"{device_id}.{secret}"
        session = DeviceSession(
            id=device_id,
            label=clean_label,
            created_at=now,
            expires_at=expires_at,
            last_seen_at=now,
            revoked=False,
        )
        return token, session

    def list_devices(self) -> list[DeviceSession]:
        now = utc_now_iso()
        with self._connect() as con:
            self._purge_expired(con)
            rows = con.execute(
                "SELECT id, label, created_at, expires_at, last_seen_at, revoked_at "
                "FROM device_sessions ORDER BY created_at DESC"
            ).fetchall()
        out: list[DeviceSession] = []
        for row in rows:
            revoked = bool(row["revoked_at"]) or str(row["expires_at"]) < now
            out.append(
                DeviceSession(
                    id=str(row["id"]),
                    label=str(row["label"] or ""),
                    created_at=str(row["created_at"]),
                    expires_at=str(row["expires_at"]),
                    last_seen_at=str(row["last_seen_at"]),
                    revoked=revoked,
                )
            )
        return out

    def revoke_device(self, device_id: str) -> None:
        device_id = str(device_id or "").strip()
        if not device_id:
            raise CodedError("device.not_found")
        now = utc_now_iso()
        with self._connect() as con:
            cur = con.execute(
                "UPDATE device_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL",
                (now, device_id),
            )
            if cur.rowcount == 0:
                raise CodedError("device.not_found")
        from .web_push import PushPreferencesStore, PushSubscriptionStore

        PushSubscriptionStore(self.db_path).remove_device(device_id)
        PushPreferencesStore(self.db_path).remove_device(device_id)

    def verify_token(self, cookie_value: str) -> str | None:
        raw = str(cookie_value or "").strip()
        if "." not in raw:
            return None
        device_id, secret = raw.split(".", 1)
        if not device_id or not secret:
            return None
        now = utc_now_iso()
        with self._connect() as con:
            row = con.execute(
                "SELECT secret_hash, expires_at, revoked_at FROM device_sessions WHERE id=?",
                (device_id,),
            ).fetchone()
            if row is None:
                return None
            if row["revoked_at"] or str(row["expires_at"]) < now:
                return None
            if not hmac.compare_digest(str(row["secret_hash"]), _hash_secret(secret)):
                return None
            con.execute("UPDATE device_sessions SET last_seen_at=? WHERE id=?", (now, device_id))
        return device_id
