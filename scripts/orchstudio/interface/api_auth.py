"""API authentication: studio token on loopback, device cookie when remote."""

from __future__ import annotations

import secrets
from typing import TYPE_CHECKING, Literal

from .device_auth import COOKIE_NAME, DeviceAuthStore

if TYPE_CHECKING:
    from .server import Studio

AuthMode = Literal["studio", "device"]
_LOCAL_CLIENTS = frozenset({"127.0.0.1", "::1", "testclient"})
_LOCAL_ONLY_PATHS = frozenset({("/api/pairing/start", "POST")})


def _hosts(studio: Studio) -> set[str]:
    return {f"127.0.0.1:{studio.port}", f"localhost:{studio.port}"}


def _peer_addr(peer: str | None) -> str:
    return (peer or "").strip() or "127.0.0.1"


def is_loopback_peer(peer: str | None) -> bool:
    host = _peer_addr(peer)
    return host in _LOCAL_CLIENTS or host.startswith("127.")


def client_host(peer: str | None, forwarded: str | None) -> str:
    """Client IP for rate limits. X-Forwarded-For is only trusted from a loopback TCP peer."""
    p = _peer_addr(peer)
    if is_loopback_peer(p) and forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return p


def host_ok(studio: Studio, host_header: str) -> bool:
    return host_header in _hosts(studio)


def is_direct_local_access(
    studio: Studio,
    peer: str | None,
    forwarded: str | None,
    host_header: str,
) -> bool:
    """Direct orch serve on loopback (studio token). Proxied traffic (XFF) is always remote."""
    if not is_loopback_peer(peer):
        return False
    if forwarded and forwarded.strip():
        return False
    return host_ok(studio, host_header)


def device_cookie_secure(*, peer: str | None, forwarded_proto: str | None, scheme: str = "http") -> bool:
    if str(scheme or "").lower() == "https":
        return True
    if is_loopback_peer(peer) and forwarded_proto:
        first = forwarded_proto.split(",")[0].strip().lower()
        if first == "https":
            return True
    return False


def studio_token_ok(studio: Studio, token_header: str | None, query_token: str | None) -> bool:
    token = token_header or query_token or ""
    return bool(token) and secrets.compare_digest(str(token), studio.token)


def cookie_value(cookie_header: str | None, name: str = COOKIE_NAME) -> str:
    raw = cookie_header or ""
    for part in raw.split(";"):
        key, _, value = part.strip().partition("=")
        if key == name:
            return value.strip()
    return ""


def authorize(
    studio: Studio,
    *,
    method: str,
    path: str,
    host_header: str,
    peer: str | None,
    forwarded: str | None,
    token_header: str | None,
    query_token: str | None,
    cookie_header: str | None,
) -> AuthMode | None:
    path = path.split("?", 1)[0]
    method = method.upper()
    local = is_direct_local_access(studio, peer, forwarded, host_header)

    path_key = path.rstrip("/") or path

    if (path_key, method) in _LOCAL_ONLY_PATHS:
        if local and studio_token_ok(studio, token_header, query_token):
            return "studio"
        return None

    if path_key == "/api/devices" and method == "GET":
        if local and studio_token_ok(studio, token_header, query_token):
            return "studio"
        store = DeviceAuthStore(studio.home / "orch.db")
        device_cookie = cookie_value(cookie_header)
        if device_cookie and store.verify_token(device_cookie):
            return "device"
        return None

    if path_key in ("/api/devices/revoke", "/api/devices/sign-out") and method == "POST":
        if local and studio_token_ok(studio, token_header, query_token):
            return "studio"
        store = DeviceAuthStore(studio.home / "orch.db")
        device_cookie = cookie_value(cookie_header)
        if device_cookie and store.verify_token(device_cookie):
            return "device"
        return None

    if local and studio_token_ok(studio, token_header, query_token):
        return "studio"

    store = DeviceAuthStore(studio.home / "orch.db")
    device_cookie = cookie_value(cookie_header)
    if device_cookie and store.verify_token(device_cookie):
        return "device"

    return None


def forbidden_body() -> dict:
    return {"error": {"code": "api.error.auth.required", "params": {}}}
