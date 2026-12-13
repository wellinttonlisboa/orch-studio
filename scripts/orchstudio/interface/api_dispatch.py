"""Shared JSON API dispatch and error mapping for orch serve (legacy HTTP and FastAPI)."""

from __future__ import annotations

import traceback
from collections.abc import Callable
from http import HTTPStatus
from typing import TYPE_CHECKING, Any

from ..application.errors import Blocked, FlowError, NotFound

if TYPE_CHECKING:
    from .server import Studio


def dispatch_get(studio: Studio, path: str, query: dict[str, str]) -> Any:
    return studio.get(path, query)


def dispatch_post(studio: Studio, path: str, body: dict[str, Any], lang: str = "") -> Any:
    studio._local.lang = (lang or "")[:2]
    return studio.post(path, body if isinstance(body, dict) else {})


def map_api_error(error: BaseException) -> tuple[int, dict]:
    if isinstance(error, NotFound):
        return HTTPStatus.NOT_FOUND, {"error": str(error)}
    if isinstance(error, Blocked):
        return HTTPStatus.LOCKED, {"error": str(error), "health": error.status}
    if isinstance(error, (FlowError, ValueError)):
        report = getattr(error, "report", None)
        detail = (report.errors + report.warnings) if report is not None else []
        return HTTPStatus.BAD_REQUEST, {"error": str(error), "detail": detail}
    traceback.print_exc()
    return HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"{type(error).__name__}: {error}"}


def guarded(studio: Studio, action: Callable[[], Any]) -> tuple[int, Any]:
    try:
        return HTTPStatus.OK, action()
    except BaseException as error:
        status, payload = map_api_error(error)
        return status, payload
