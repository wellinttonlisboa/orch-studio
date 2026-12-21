#!/usr/bin/env python3
"""Builds the app icon from web/icon.svg: AppIcon.icns for the macOS app (scripts/orchstudio/interface/desktop/) and the
PNG the studio uses as favicon. Needs rsvg-convert (librsvg). Run it after changing icon.svg:  python3 web/make_icon.py"""

import struct
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SVG = HERE / "icon.svg"
DESKTOP = HERE.parent / "scripts" / "orchstudio" / "interface" / "desktop"
# icns entry type -> pixel size (all PNG-encoded; the @2x types reuse the bigger renders)
TYPES = {
    "icp4": 16,
    "icp5": 32,
    "icp6": 64,
    "ic07": 128,
    "ic08": 256,
    "ic09": 512,
    "ic10": 1024,
    "ic11": 32,
    "ic12": 64,
    "ic13": 256,
    "ic14": 512,
}


def render(size: int, out: Path) -> bytes:
    subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size), str(SVG), "-o", str(out)], check=True)
    return out.read_bytes()


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        pngs = {size: render(size, Path(tmp) / f"{size}.png") for size in sorted(set(TYPES.values()))}
    body = b"".join(kind.encode() + struct.pack(">I", 8 + len(pngs[size])) + pngs[size] for kind, size in TYPES.items())
    (DESKTOP / "AppIcon.icns").write_bytes(b"icns" + struct.pack(">I", 8 + len(body)) + body)
    (HERE / "icon-256.png").write_bytes(pngs[256])
    # the mark alone (no margin, no shadow), for the studio's own rail
    mark = (
        SVG.read_text()
        .replace(
            'viewBox="0 0 1024 1024" width="1024" height="1024"', 'viewBox="100 100 824 824" width="824" height="824"'
        )
        .replace(' filter="url(#shadow)"', "")
    )
    (HERE / "mark.svg").write_text(mark)
    print(f"wrote {DESKTOP / 'AppIcon.icns'} and {HERE / 'icon-256.png'}")


if __name__ == "__main__":
    main()
