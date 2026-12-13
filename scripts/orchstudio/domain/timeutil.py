"""Pure time helpers over ISO-8601 strings (canônico: UTC com sufixo Z)."""

from __future__ import annotations

import datetime as dt


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


def utc_now_iso(*, timespec: str = "seconds") -> str:
    text = utc_now().isoformat(timespec=timespec)
    return text.replace("+00:00", "Z")


def parse_ts(value) -> dt.datetime | None:
    if not value:
        return None
    try:
        text = str(value).strip()
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        return dt.datetime.fromisoformat(text)
    except ValueError:
        return None


def to_utc_z(value) -> str | None:
    """Normaliza para ISO 8601 UTC com sufixo Z (entrada: ISO, unix float/int ou datetime)."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        try:
            when = dt.datetime.fromtimestamp(float(value), tz=dt.UTC)
        except (OSError, OverflowError, ValueError):
            return None
        return when.replace(microsecond=0).isoformat().replace("+00:00", "Z")
    when = value if isinstance(value, dt.datetime) else parse_ts(value)
    if not when:
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=dt.UTC)
    else:
        when = when.astimezone(dt.UTC)
    return when.replace(microsecond=0).isoformat().replace("+00:00", "Z")


def hours_between(start, end) -> float | None:
    a, b = parse_ts(start), parse_ts(end)
    if not a or not b:
        return None
    if (a.tzinfo is None) != (b.tzinfo is None):
        a, b = a.replace(tzinfo=None), b.replace(tzinfo=None)
    return round((b - a).total_seconds() / 3600, 2)
