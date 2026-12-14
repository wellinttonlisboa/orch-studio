"""Per-request API context (lang, peer, cookie, auth) safe under asyncio and threaded HTTP."""

from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar, Token
from dataclasses import dataclass
from typing import Callable, Iterator

from .api_auth import AuthMode

_TEST_REVOKE_AUTH_BARRIER: Callable[[], None] | None = None


@dataclass(frozen=True, slots=True)
class RequestContext:
    lang: str = ""
    peer: str | None = None
    forwarded: str | None = None
    cookie: str | None = None
    auth: AuthMode | None = None


_request_ctx: ContextVar[RequestContext | None] = ContextVar("orch_request_ctx", default=None)


def get_request_ctx() -> RequestContext:
    return _request_ctx.get() or RequestContext()


def update_request_ctx(**kwargs: object) -> None:
    cur = get_request_ctx()
    _request_ctx.set(
        RequestContext(
            lang=str(kwargs["lang"])[:2] if "lang" in kwargs else cur.lang,
            peer=kwargs["peer"] if "peer" in kwargs else cur.peer,
            forwarded=kwargs["forwarded"] if "forwarded" in kwargs else cur.forwarded,
            cookie=kwargs["cookie"] if "cookie" in kwargs else cur.cookie,
            auth=kwargs["auth"] if "auth" in kwargs else cur.auth,
        )
    )


@contextmanager
def request_scope(
    *,
    lang: str = "",
    peer: str | None = None,
    forwarded: str | None = None,
    cookie: str | None = None,
    auth: AuthMode | None = None,
) -> Iterator[None]:
    token: Token = _request_ctx.set(
        RequestContext(
            lang=str(lang or "")[:2],
            peer=peer,
            forwarded=forwarded,
            cookie=cookie,
            auth=auth,
        )
    )
    try:
        yield
    finally:
        _request_ctx.reset(token)


class RequestLocal:
    """Attribute-style access to the current task's :func:`get_request_ctx`."""

    @property
    def lang(self) -> str:
        return get_request_ctx().lang

    @lang.setter
    def lang(self, value: str) -> None:
        update_request_ctx(lang=str(value or "")[:2])

    @property
    def peer(self) -> str | None:
        return get_request_ctx().peer

    @peer.setter
    def peer(self, value: str | None) -> None:
        update_request_ctx(peer=value)

    @property
    def forwarded(self) -> str | None:
        return get_request_ctx().forwarded

    @forwarded.setter
    def forwarded(self, value: str | None) -> None:
        update_request_ctx(forwarded=value)

    @property
    def cookie(self) -> str | None:
        return get_request_ctx().cookie

    @cookie.setter
    def cookie(self, value: str | None) -> None:
        update_request_ctx(cookie=value)

    @property
    def auth(self) -> AuthMode | None:
        return get_request_ctx().auth

    @auth.setter
    def auth(self, value: AuthMode | None) -> None:
        update_request_ctx(auth=value)


def set_revoke_auth_barrier(callback: Callable[[], None] | None) -> None:
    global _TEST_REVOKE_AUTH_BARRIER
    _TEST_REVOKE_AUTH_BARRIER = callback


def invoke_revoke_auth_barrier() -> None:
    if _TEST_REVOKE_AUTH_BARRIER is not None:
        _TEST_REVOKE_AUTH_BARRIER()