"""Sprints no banco global do terminal; migra .orch/sprints.json legado uma vez."""

from __future__ import annotations

import json
from pathlib import Path

from ..domain.sprints import Sprint
from .local_db import LocalDatabase


class GlobalSprintStore:
    def __init__(self, local_db: LocalDatabase, orch_dir: Path):
        self._db = local_db
        self._legacy = orch_dir / "sprints.json"

    def _migrate_legacy(self) -> None:
        if not self._legacy.is_file():
            return
        try:
            data = json.loads(self._legacy.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self._legacy.unlink(missing_ok=True)
            return
        items = []
        for raw in (data.get("sprints") if isinstance(data, dict) else None) or []:
            try:
                items.append(Sprint.from_dict(raw))
            except (TypeError, ValueError):
                continue
        if items:
            existing = {s.id: s for s in self._db.list_sprints()}
            for sprint in items:
                existing.setdefault(sprint.id, sprint)
            self._db.replace_sprints(list(existing.values()))
        self._legacy.unlink(missing_ok=True)

    def load(self) -> list[Sprint]:
        self._migrate_legacy()
        return self._db.list_sprints()

    def invalid(self) -> list[str]:
        if not self._legacy.is_file():
            return []
        try:
            data = json.loads(self._legacy.read_text(encoding="utf-8"))
        except (OSError, ValueError) as error:
            return [f"sprints.json: {error}"]
        bad = []
        for item in (data.get("sprints") if isinstance(data, dict) else None) or []:
            try:
                Sprint.from_dict(item)
            except (TypeError, ValueError, AttributeError) as error:
                bad.append(f"{item!r:.60}: {error}")
        return bad

    def save(self, sprints: list[Sprint]) -> None:
        self._db.replace_sprints(sprints)
        self._legacy.unlink(missing_ok=True)

    def upsert_many(self, sprints: list[Sprint]) -> None:
        if not sprints:
            return
        existing = {s.id: s for s in self._db.list_sprints()}
        for sprint in sprints:
            existing[sprint.id] = sprint
        self._db.replace_sprints(list(existing.values()))
