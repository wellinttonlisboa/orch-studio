#!/usr/bin/env python3
"""Entry point: python scripts/orch.py <command>. The implementation lives in scripts/orchstudio/."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from orchstudio.interface.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
