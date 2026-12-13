"""Errors raised by use cases. The interface layer turns them into messages and exit codes."""


class FlowError(Exception):
    """A rule of the flow prevents the operation."""

    exit_code = 1

    def __init__(self, message: str, details: list[str] | None = None):
        super().__init__(message)
        self.details = details or []


class NotFound(FlowError):
    pass


class Blocked(FlowError):
    """orch doctor has pending items: the studio refuses new work until they are fixed (HTTP 423)."""

    exit_code = 1

    def __init__(self, status: dict):
        super().__init__("orch is stopped until the pending items of orch doctor are fixed")
        self.status = status


class ConfigurationError(FlowError):
    exit_code = 2
