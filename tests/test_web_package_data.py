"""Packaged web UI must ship PWA assets and index must reference served paths."""

from __future__ import annotations

import fnmatch
import tomllib
from pathlib import Path

from orchstudio.interface.server import WEB_DIR


def _web_package_patterns() -> list[str]:
    root = Path(__file__).resolve().parents[1]
    data = tomllib.loads(root.joinpath("pyproject.toml").read_text(encoding="utf-8"))
    return data["tool"]["setuptools"]["package-data"]["orchstudio.interface.web"]


def test_web_package_data_includes_service_worker_and_manifest() -> None:
    web = Path(WEB_DIR)
    for name in ("sw.js", "manifest.webmanifest"):
        assert (web / name).is_file(), f"missing built file {name}"
        patterns = _web_package_patterns()
        assert any(fnmatch.fnmatch(name, pattern) for pattern in patterns), (
            f"{name} not covered by setuptools package-data patterns: {patterns}"
        )


def test_built_index_links_root_manifest() -> None:
    html = Path(WEB_DIR, "index.html").read_text(encoding="utf-8")
    assert 'rel="manifest" href="/manifest.webmanifest"' in html
    assert "/assets/manifest.webmanifest" not in html
