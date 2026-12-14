#!/usr/bin/env python3
"""Fails when a pull request changes the app without raising its version.

The version has one source, VERSION in scripts/orchstudio/__init__.py; web/package.json repeats it and must match.
Usage: python scripts/check_version_bump.py <base ref>   (for example origin/main)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION_FILE = "scripts/orchstudio/__init__.py"
APP_PATHS = ("scripts/", "web/src/", "web/index.html", "web/package.json", "web/vite.config.ts")
NOT_APP = ("scripts/check_version_bump.py",)


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def version_in(text: str) -> tuple[int, ...]:
    match = re.search(r'^VERSION = "([^"]+)"', text, re.M)
    return tuple(int(n) for n in re.findall(r"\d+", match.group(1))) if match else (0,)


def main() -> int:
    base = sys.argv[1] if len(sys.argv) > 1 else "origin/main"
    current_text = (ROOT / VERSION_FILE).read_text(encoding="utf-8")
    current = version_in(current_text)
    web = json.loads((ROOT / "web" / "package.json").read_text(encoding="utf-8"))["version"]
    shown = ".".join(map(str, current))
    if web != shown:
        print(f"web/package.json says {web}, {VERSION_FILE} says {shown}: they must be the same version")
        return 1
    merge_base = git("merge-base", base, "HEAD").strip()
    changed = [f for f in git("diff", "--name-only", merge_base, "HEAD").splitlines() if f]
    app_changed = [f for f in changed if f.startswith(APP_PATHS) and f not in NOT_APP]
    if not app_changed:
        return 0
    before = version_in(git("show", f"{merge_base}:{VERSION_FILE}"))
    if current <= before:
        print(
            f"this change touches the app ({app_changed[0]}{', ...' if len(app_changed) > 1 else ''}) but the version "
            f"is still {'.'.join(map(str, before))}: raise VERSION in {VERSION_FILE} and version in web/package.json"
        )
        return 1
    print(f"version {'.'.join(map(str, before))} -> {shown}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
