"""Shared JSON API dispatch and error mapping for orch serve (legacy HTTP and FastAPI)."""

from __future__ import annotations

import traceback
from collections.abc import Callable
from http import HTTPStatus
from typing import TYPE_CHECKING, Any

from ..application.errors import Blocked, CodedError, FlowError, NotFound

if TYPE_CHECKING:
    from .server import Studio


def dispatch_get(studio: Studio, path: str, query: dict[str, str | list[str]]) -> Any:
    return studio.get(path, query)


def request_lang(studio: Studio) -> str:
    """Language from middleware (`X-Orch-Lang`) for this API request."""
    from .request_context import get_request_ctx

    return str(get_request_ctx().lang or "")[:2]


def dispatch_post(studio: Studio, path: str, body: dict[str, Any], lang: str | None = None) -> Any:
    if lang is None or lang == "":
        studio._local.lang = request_lang(studio)
    else:
        studio._local.lang = lang[:2]
    return studio.post(path, body if isinstance(body, dict) else {})


def _coded(code: str, params: dict | None = None, detail: list | None = None) -> dict:
    return {"error": {"code": code, "params": params or {}}, "detail": detail or []}


def map_api_error(error: BaseException) -> tuple[int, dict]:
    if isinstance(error, CodedError):
        return HTTPStatus.BAD_REQUEST, _coded(error.code, error.params, error.details)
    if isinstance(error, NotFound):
        return HTTPStatus.NOT_FOUND, _coded("api.error.not_found")
    if isinstance(error, Blocked):
        return HTTPStatus.LOCKED, {**_coded("project.health.blocked"), "health": error.status}
    if isinstance(error, (FlowError, ValueError)):
        report = getattr(error, "report", None)
        detail = (report.errors + report.warnings) if report is not None else []
        return HTTPStatus.BAD_REQUEST, _coded("api.error.generic", None, detail)
    traceback.print_exc()
    return HTTPStatus.INTERNAL_SERVER_ERROR, _coded("api.error.internal")


def guarded(studio: Studio, action: Callable[[], Any]) -> tuple[int, Any]:
    try:
        return HTTPStatus.OK, action()
    except BaseException as error:
        status, payload = map_api_error(error)
        return status, payload
