"""Cache-Control policy for orch serve static web assets (WKWebView-safe shell)."""

from __future__ import annotations

from pathlib import Path

# Fixed bundle names: must revalidate after app upgrade (macOS WKWebView).
_NO_CACHE_EXACT = frozenset(
    {
        "/sw.js",
        "/manifest.webmanifest",
        "/assets/app.js",
        "/assets/app.css",
    }
)


def web_path_cache_control(path: str) -> dict[str, str] | None:
    """Return Cache-Control headers for a served web path, or None for default handling."""
    norm = "/" + path.lstrip("/")
    if norm in _NO_CACHE_EXACT:
        return {"Cache-Control": "no-cache"}
    if "/assets/" in norm:
        return {"Cache-Control": "public, max-age=31536000, immutable"}
    return None


def web_file_etag(target: Path) -> str:
    stat = target.stat()
    return f'W/"{stat.st_mtime_ns}-{stat.st_size}"'
