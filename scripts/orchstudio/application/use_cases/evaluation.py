"""Offline evaluation of skill versions against reference artifacts."""

from __future__ import annotations

import statistics
from pathlib import Path

from ...domain.evaluation import score
from ...domain.flows import ARTIFACT_FILES, artifact_kind
from ..errors import FlowError
from ..ports import Clock, DocumentParser, EvalStore, TemplateCatalog


class CompareWithReference:
    def __init__(self, parser: DocumentParser, templates: TemplateCatalog, store: EvalStore, clock: Clock):
        self._parser, self._templates, self._store, self._clock = parser, templates, store, clock

    def execute(self, reference: Path, candidate: Path, skill: str, version: str, case: str | None) -> dict:
        if not reference.exists() or not candidate.exists():
            raise FlowError("reference and candidate files must exist")
        ref, cand = self._parser.parse_file(reference), self._parser.parse_file(candidate)
        kind = artifact_kind(str(cand.get("artifact") or ref.get("artifact") or ""))
        headings = self._templates.headings().get(ARTIFACT_FILES[kind], []) if kind else []
        result = score(
            ref,
            cand,
            headings,
            self._parser.body_without_comments(reference),
            self._parser.body_without_comments(candidate),
        )
        record = {
            "ts": self._clock.now(),
            "case": case or reference.parent.name,
            "skill": skill,
            "skill_version": version,
            **result.as_dict(),
        }
        self._store.append(record)
        return record


class SummarizeEvals:
    def __init__(self, store: EvalStore):
        self._store = store

    def execute(self) -> list[tuple[str, str, int, float]]:
        groups: dict[tuple[str, str], list[float]] = {}
        for r in self._store.all():
            groups.setdefault((r["skill"], r["skill_version"]), []).append(r["score"])
        return [(s, v, len(xs), round(statistics.mean(xs), 3)) for (s, v), xs in sorted(groups.items())]
