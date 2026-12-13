"""Arquivos do repositório que alimentam a projeção do studio (fingerprints para ingestão incremental)."""

from __future__ import annotations

import hashlib
from pathlib import Path


def _digest_file(path: Path) -> tuple[int, int, str]:
    stat = path.stat()
    data = path.read_bytes()
    return stat.st_mtime_ns, stat.st_size, hashlib.sha256(data).hexdigest()


def fingerprint(path: Path) -> tuple[int, int, str] | None:
    try:
        return _digest_file(path)
    except OSError:
        return None


def iter_card_files(card_dir: Path) -> list[Path]:
    out: list[Path] = []
    if not card_dir.is_dir():
        return out
    for p in sorted(card_dir.rglob("*")):
        if p.is_file():
            out.append(p)
    return out


def collect_sources(cards_dir: Path, team_path: Path) -> dict[str, tuple[int, int, str, str | None]]:
    """path relativo ao repo -> (mtime_ns, size, digest, card_id|None)."""
    repo_root = cards_dir.parent
    out: dict[str, tuple[int, int, str, str | None]] = {}

    if team_path.is_file():
        fp = fingerprint(team_path)
        if fp:
            rel = team_path.relative_to(repo_root).as_posix()
            out[rel] = (*fp, None)

    if cards_dir.is_dir():
        for card_dir in sorted(cards_dir.iterdir()):
            if not card_dir.is_dir():
                continue
            card_id = card_dir.name
            for f in iter_card_files(card_dir):
                fp = fingerprint(f)
                if not fp:
                    continue
                rel = f.relative_to(repo_root).as_posix()
                out[rel] = (*fp, card_id)

    return out


def card_ids_from_sources(sources: dict[str, tuple[int, int, str, str | None]], cards_dir: Path) -> set[str]:
    if not cards_dir.is_dir():
        return set()
    return {p.name for p in cards_dir.iterdir() if p.is_dir()}


def dirty_cards(
    stored: dict[str, tuple[int, int, str]],
    current: dict[str, tuple[int, int, str, str | None]],
    *,
    team_rel: str,
) -> set[str]:
    """Cards que precisam ser reprocessados (arquivo novo/alterado/removido ou team.json mudou)."""
    dirty: set[str] = set()
    team_changed = False
    all_paths = set(stored) | set(current)
    for path in all_paths:
        old = stored.get(path)
        new = current.get(path)
        if old is None or new is None:
            if new and new[3]:
                dirty.add(new[3])
            elif old and path.startswith("specs/"):
                parts = path.split("/")
                if len(parts) > 1:
                    dirty.add(parts[1])
            if path == team_rel:
                team_changed = True
            continue
        if old != (new[0], new[1], new[2]):
            if new[3]:
                dirty.add(new[3])
            if path == team_rel:
                team_changed = True
    if team_changed:
        return {cid for (*_, cid) in current.values() if cid}
    return dirty
