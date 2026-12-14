"""API authentication: studio token on loopback, device cookie when remote."""

from __future__ import annotations

import secrets
from typing import TYPE_CHECKING, Literal

from .device_auth import COOKIE_NAME, DeviceAuthStore

if TYPE_CHECKING:
    from .server import Studio

AuthMode = Literal["studio", "device"]
_LOCAL_CLIENTS = frozenset({"127.0.0.1", "::1", "testclient"})
_LOCAL_ONLY_PATHS = frozenset({("/api/pairing/start", "POST"), ("/api/devices", "GET"), ("/api/devices/revoke", "POST")})


def _hosts(studio: Studio) -> set[str]:
    return {f"127.0.0.1:{studio.port}", f"localhost:{studio.port}"}


def client_host(peer: str | None, forwarded: str | None) -> str:
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    return (peer or "").strip() or "127.0.0.1"


def host_ok(studio: Studio, host_header: str) -> bool:
    return host_header in _hosts(studio)


def is_local_peer(peer: str | None, forwarded: str | None) -> bool:
    host = client_host(peer, forwarded)
    if host in _LOCAL_CLIENTS:
        return True
    if host.startswith("127."):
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
    local = is_local_peer(peer, forwarded) and host_ok(studio, host_header)

    if (path, method) in _LOCAL_ONLY_PATHS:
        if local and studio_token_ok(studio, token_header, query_token):
            return "studio"
        return None

    if local and studio_token_ok(studio, token_header, query_token):
        return "studio"

    store = DeviceAuthStore(studio.home / "orch.db")
    device_cookie = cookie_value(cookie_header)
    if device_cookie and store.verify_token(device_cookie):
        return "device"

    if local:
        return None
    return None


def forbidden_body() -> dict:
    return {"error": {"code": "api.error.auth.required", "params": {}}}