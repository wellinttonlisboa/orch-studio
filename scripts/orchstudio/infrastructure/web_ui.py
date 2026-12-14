"""Whether the bundled Orch Studio web app is present for orch serve."""

from __future__ import annotations

from pathlib import Path

WEB_UI_BUILD_FIX = "cd web && npm ci && npm run build"


def web_ui_dir() -> Path:
    return Path(__file__).resolve().parents[1] / "interface" / "web"


def web_ui_built(web_dir: Path | None = None) -> bool:
    root = web_dir or web_ui_dir()
    return (root / "index.html").is_file() and (root / "assets" / "app.js").is_file()


def web_ui_session_payload(web_dir: Path | None = None) -> dict:
    ok = web_ui_built(web_dir)
    return {"ok": ok, "fix": "" if ok else WEB_UI_BUILD_FIX}
