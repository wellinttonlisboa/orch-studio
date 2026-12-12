"""Errors raised by use cases. The interface layer turns them into messages and exit codes."""


class FlowError(Exception):
    """A rule of the flow prevents the operation."""

    exit_code = 1

    def __init__(self, message: str, details: list[str] | None = None):
        super().__init__(message)
        self.details = details or []


class NotFound(FlowError):
    pass


class ConfigurationError(FlowError):
    exit_code = 2
