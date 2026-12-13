"""Where the developer, the team and the sprints are kept.

identity.json  in the developer's orch folder (~/.config/orch): this machine's developer and client; never in git.
.orch/team.json in the project (in git): every developer and client that has worked on it, for names in metrics.
sprints no banco global do terminal (~/.config/orch/orch.db); referências nos cards (git).
"""

from __future__ import annotations

import getpass
import json
import os
import socket
import uuid
from pathlib import Path

from ..domain.identity import Identity
from ..domain.sprints import Sprint


def _read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default
    except (OSError, ValueError):
        return default


def _write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


class FileIdentityStore:
    def __init__(self, home: Path):
        from .local_db import LocalDatabase
        from .machine_settings import MachineSettingsStore

        self._settings = MachineSettingsStore(LocalDatabase(home / "orch.db"))

    def load(self) -> Identity | None:
        data = self._settings.load("identity")
        if not isinstance(data, dict) or not data.get("client"):
            return None
        return Identity.from_dict(data)

    def save(self, identity: Identity) -> None:
        self._settings.save("identity", identity.to_dict())


class SystemFacts:
    """The operating-system account and the machine name, and new client ids."""

    def login(self) -> str:
        try:
            return getpass.getuser()
        except (OSError, KeyError, ImportError):
            return os.environ.get("USER") or os.environ.get("USERNAME") or ""

    def host(self) -> str:
        return socket.gethostname().split(".")[0]

    def new_id(self) -> str:
        return uuid.uuid4().hex


class JsonTeamFile:
    def __init__(self, orch_dir: Path):
        self._orch_dir = orch_dir
        self.path = orch_dir / "team.json"

    def available(self) -> bool:
        from .project_files import is_studio_source

        # only inside a project with orch: Orch Studio itself (where its skills are released) is not one
        return self._orch_dir.is_dir() and not is_studio_source(self._orch_dir.parent)

    def load(self) -> dict:
        data = _read_json(self.path, {})
        return data if isinstance(data, dict) else {}

    def save(self, team: dict) -> None:
        _write_json(self.path, team)


class JsonSprintStore:
    def __init__(self, orch_dir: Path):
        self.path = orch_dir / "sprints.json"

    def load(self) -> list[Sprint]:
        data = _read_json(self.path, {})
        out = []
        for item in (data.get("sprints") if isinstance(data, dict) else None) or []:
            try:
                out.append(Sprint.from_dict(item))
            except (TypeError, ValueError):
                continue  # a hand-edited entry that is not valid is skipped; orch doctor names it
        return out

    def invalid(self) -> list[str]:
        data = _read_json(self.path, {})
        bad = []
        for item in (data.get("sprints") if isinstance(data, dict) else None) or []:
            try:
                Sprint.from_dict(item)
            except (TypeError, ValueError, AttributeError) as error:
                bad.append(f"{item!r:.60}: {error}")
        return bad

    def save(self, sprints: list[Sprint]) -> None:
        _write_json(self.path, {"sprints": [s.to_dict() for s in sprints]})


class JsonModelSettings:
    """Model settings of this machine in ~/.config/orch/orch.db (key models / models_available)."""

    def __init__(self, home: Path):
        from .local_db import LocalDatabase
        from .machine_settings import MachineSettingsStore

        self._settings = MachineSettingsStore(LocalDatabase(home / "orch.db"))

    def load(self) -> dict:
        data = self._settings.load("models")
        return data if isinstance(data, dict) else {}

    def save(self, data: dict) -> None:
        self._settings.save("models", data)

    def choice(self):
        from ..domain.models import Choice

        return Choice.from_dict(self.load())

    def available(self) -> dict:
        data = self._settings.load("models_available")
        return data if isinstance(data, dict) else {}

    def save_available(self, data: dict) -> None:
        self._settings.save("models_available", data)
