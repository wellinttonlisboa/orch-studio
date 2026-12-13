"""File store of the developer's chat decisions: .orch/grants/ (ignored by git), written by hooks, spent by the engine."""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

from ..domain.grants import GRANT_MINUTES, SAID_MINUTES, Grant, matches, normalize

SAID_FILE = "_said.json"
SAID_KEEP = 50


def _now() -> dt.datetime:
    return dt.datetime.now().astimezone()


def _alive(record: dict) -> bool:
    try:
        return _now() <= dt.datetime.fromisoformat(record["expires"])
    except (KeyError, ValueError, TypeError):
        return False


class FileGrantStore:
    def __init__(self, root: Path):
        self._dir = root / ".orch" / "grants"

    # ---------------------------------------------------------------- grants
    def _path(self, card: str) -> Path:
        return self._dir / f"{card.upper()}.json"

    def _load(self, card: str) -> list[dict]:
        try:
            data = json.loads(self._path(card).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return []
        return [g for g in data.get("grants", []) if _alive(g)]

    def _save(self, card: str, grants: list[dict]) -> None:
        path = self._path(card)
        if not grants:
            path.unlink(missing_ok=True)
            return
        self._dir.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"grants": grants}, ensure_ascii=False), encoding="utf-8")

    def issue(self, grant: Grant, session: str = "") -> None:
        now = _now()
        record = {
            "card": grant.card,
            "action": grant.action,
            "by": grant.by,
            "targets": list(grant.targets) if grant.targets is not None else None,
            "value": grant.value,
            "session": session,
            "at": now.isoformat(timespec="seconds"),
            "expires": (now + dt.timedelta(minutes=GRANT_MINUTES)).isoformat(timespec="seconds"),
        }
        grants = [
            g
            for g in self._load(grant.card)
            if not (
                g["action"] == grant.action and g.get("value") == grant.value and g.get("targets") == record["targets"]
            )
        ]
        self._save(grant.card, grants + [record])

    def allows(self, card: str, action: str, targets: list[str] | None = None, value: str | None = None) -> bool:
        return any(matches(g, action, targets, value) for g in self._load(card))

    def take(self, card: str, action: str, targets: list[str] | None = None, value: str | None = None) -> dict | None:
        """Spends the grant that allows the action. A grant for several targets loses only the ones used."""
        grants = self._load(card)
        for i, grant in enumerate(grants):
            if not matches(grant, action, targets, value):
                continue
            left = [t for t in (grant.get("targets") or []) if t.upper() not in {x.upper() for x in targets or []}]
            if grant.get("targets") and targets and left:
                grants[i] = {**grant, "targets": left}
            else:
                grants.pop(i)
            self._save(card, grants)
            return grant
        return None

    def cards(self) -> list[str]:
        if not self._dir.is_dir():
            return []
        return [p.stem for p in self._dir.glob("*.json") if p.name != SAID_FILE and self._load(p.stem)]

    # ---------------------------------------------------------- what was said
    def said(self, text: str) -> None:
        text = str(text or "").strip()[:4000]
        if not text:
            return
        path = self._dir / SAID_FILE
        try:
            items = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            items = []
        now = _now()
        items = [i for i in items if _alive(i)][-(SAID_KEEP - 1) :]
        items.append(
            {"text": text, "expires": (now + dt.timedelta(minutes=SAID_MINUTES)).isoformat(timespec="seconds")}
        )
        self._dir.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")

    def heard(self, text: str) -> bool:
        """True when the developer chose or typed exactly this text (spacing and case aside) a moment ago."""
        try:
            items = json.loads((self._dir / SAID_FILE).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return False
        wanted = normalize(text)
        return bool(wanted) and any(_alive(i) and normalize(i.get("text")) == wanted for i in items)
