"""Normaliza timestamps em arquivos JSONL do repositório para UTC (sufixo Z)."""

from __future__ import annotations

import json
from pathlib import Path

from ..domain.timeutil import to_utc_z

_TS_KEYS = ("ts", "started_at", "ended_at", "created_at", "closed_at", "updatedAt", "checked_at", "since_ts")


def _normalize_obj(obj: dict) -> tuple[dict, bool]:
    changed = False
    out = dict(obj)
    for key in _TS_KEYS:
        if key not in out:
            continue
        norm = to_utc_z(out[key])
        if norm and norm != out[key]:
            out[key] = norm
            changed = True
    return out, changed


def _rewrite_jsonl(path: Path) -> bool:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return False
    out_lines: list[str] = []
    touched = False
    for line in lines:
        if not line.strip():
            out_lines.append(line)
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            out_lines.append(line)
            continue
        if not isinstance(obj, dict):
            out_lines.append(line)
            continue
        normalized, changed = _normalize_obj(obj)
        if changed:
            touched = True
        out_lines.append(json.dumps(normalized, ensure_ascii=False))
    if touched:
        path.write_text("\n".join(out_lines) + ("\n" if out_lines else ""), encoding="utf-8")
    return touched


def migrate_repo_timestamps(repo_root: Path, cards_dir: Path) -> int:
    """Reescreve linhas JSONL com ts em UTC Z. Retorna quantidade de arquivos alterados."""
    count = 0
    for path in sorted(cards_dir.glob("*/.state/*.jsonl")):
        if _rewrite_jsonl(path):
            count += 1
    team = repo_root / ".orch" / "team.json"
    if team.is_file():
        try:
            data = json.loads(team.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = None
        if isinstance(data, dict):
            norm, changed = _normalize_obj(data)
            if changed:
                team.write_text(json.dumps(norm, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                count += 1
    return count
