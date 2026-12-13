#!/usr/bin/env python3
"""Gera openapi/orch-studio.openapi.json a partir do app FastAPI (orch serve)."""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "openapi" / "orch-studio.openapi.json"
sys.path.insert(0, str(ROOT / "scripts"))


def build_schema() -> dict:
    home = tempfile.mkdtemp(prefix="orch-openapi-")
    os.environ["ORCH_HOME"] = home
    from orchstudio.interface.fastapi_app import create_app
    from orchstudio.interface.server import Studio

    studio = Studio(4317, dict(os.environ))
    return create_app(studio).openapi()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="falha se o arquivo versionado estiver desatualizado")
    args = parser.parse_args()
    schema = build_schema()
    text = json.dumps(schema, ensure_ascii=False, indent=2) + "\n"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if args.check:
        if not OUT.is_file():
            print(f"missing {OUT.relative_to(ROOT)}; run: python scripts/export_openapi.py")
            return 1
        if OUT.read_text(encoding="utf-8") != text:
            print("openapi contract is out of date; run: python scripts/export_openapi.py")
            return 1
        return 0
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
