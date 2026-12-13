"""Configurações da máquina no SQLite global (~/.config/orch/orch.db)."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ..domain.timeutil import utc_now_iso

if TYPE_CHECKING:
    from .local_db import LocalDatabase


class MachineSettingsStore:
    def __init__(self, db: LocalDatabase):
        self._db = db

    def load(self, key: str) -> dict:
        raw = self._db.get_setting(key)
        return raw if isinstance(raw, dict) else {}

    def save(self, key: str, data: dict) -> None:
        self._db.set_setting(key, data, utc_now_iso())

    def load_json(self, key: str) -> str | None:
        return self._db.get_setting_raw(key)
