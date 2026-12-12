"""Scoring of a skill output against a reference artifact (offline evals)."""

from __future__ import annotations

import difflib
from dataclasses import asdict, dataclass

from .document import Document
from .identifiers import ids_in

WEIGHTS = {"sections": 0.4, "id_recall": 0.3, "similarity": 0.3}


@dataclass(frozen=True)
class EvalScore:
    artifact: str | None
    sections: float
    id_recall: float
    similarity: float
    score: float

    def as_dict(self) -> dict:
        return asdict(self)


def score(reference: Document, candidate: Document, headings: list[str], ref_text: str, cand_text: str) -> EvalScore:
    headings = headings or list(reference.sections)
    sections = sum(1 for h in headings if candidate.section(h)) / len(headings) if headings else 1.0
    ref_ids, cand_ids = set(ids_in(reference.body)), set(ids_in(candidate.body))
    recall = len(ref_ids & cand_ids) / len(ref_ids) if ref_ids else 1.0
    similarity = difflib.SequenceMatcher(None, ref_text, cand_text).ratio()
    total = WEIGHTS["sections"] * sections + WEIGHTS["id_recall"] * recall + WEIGHTS["similarity"] * similarity
    return EvalScore(
        artifact=candidate.get("artifact") or reference.get("artifact"),
        sections=round(sections, 3),
        id_recall=round(recall, 3),
        similarity=round(similarity, 3),
        score=round(total, 3),
    )
