"""Pure time helpers over ISO-8601 strings."""

from __future__ import annotations

import datetime as dt


def parse_ts(value) -> dt.datetime | None:
    if not value:
        return None
    try:
        return dt.datetime.fromisoformat(str(value))
    except ValueError:
        return None


def hours_between(start, end) -> float | None:
    a, b = parse_ts(start), parse_ts(end)
    if not a or not b:
        return None
    if (a.tzinfo is None) != (b.tzinfo is None):
        a, b = a.replace(tzinfo=None), b.replace(tzinfo=None)
    return round((b - a).total_seconds() / 3600, 2)
