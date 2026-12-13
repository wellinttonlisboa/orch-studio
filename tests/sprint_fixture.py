"""Every card needs a sprint: test repositories get one around today (como orch sprint add no banco global)."""

import datetime as dt
import json
from pathlib import Path


def open_sprint(root: Path, sprint_id: str = "1", *, home: Path | None = None) -> None:
    today = dt.date.today()
    sprint = {
        "id": sprint_id,
        "name": f"Sprint {sprint_id}",
        "start": (today - dt.timedelta(days=60)).isoformat(),
        "end": (today + dt.timedelta(days=60)).isoformat(),
        "created_by": "ana@example.com",
        "created_at": "",
    }
    if home is not None:
        from orchstudio.domain.sprints import Sprint
        from orchstudio.infrastructure.local_db import LocalDatabase
        from orchstudio.infrastructure.migrations import run_migrations

        db_path = home / "orch.db"
        run_migrations(db_path)
        LocalDatabase(db_path).replace_sprints([Sprint.from_dict(sprint)])
        return
    path = Path(root) / ".orch" / "sprints.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"sprints": [sprint]}), encoding="utf-8")


def pass_doctor(root: Path, env: dict | None = None) -> str:
    """orch doctor --fix once, as after an install: until it passes, orch runs no command but itself."""
    import os
    import subprocess
    import sys

    repo = Path(__file__).resolve().parents[1]
    proc = subprocess.run(
        [sys.executable, str(repo / "scripts" / "orch.py"), "doctor", "--fix", "--yes", "--no-input"],
        cwd=root,
        capture_output=True,
        text=True,
        env=env or dict(os.environ),
        stdin=subprocess.DEVNULL,
        timeout=120,
    )
    return proc.stdout + proc.stderr


def analyzed(root: Path) -> None:
    """The project's context for the agents, as the init skill leaves it: without it no card and no session starts."""
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    from orchstudio.infrastructure.agents_file import put_block

    path = Path(root) / "AGENTS.md"
    text = path.read_text(encoding="utf-8") if path.is_file() else ""
    for name, content in (
        ("project", "A shop that sells books."),
        ("architecture", "One Python package, layered."),
        ("conventions", "Tests next to the code; English names."),
    ):
        if f"<!-- orch:begin:{name} -->" not in text:
            text += f"\n<!-- orch:begin:{name} -->\n<!-- orch:end:{name} -->\n"
        text = put_block(text, name, content)
    path.write_text(text, encoding="utf-8")
