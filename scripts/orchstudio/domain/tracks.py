"""How much ceremony a task gets, by its size.

The same flow for a two-line fix and a new module wastes money on the small one: every document is written, read
again by the next skill and reviewed. The size (small, medium, large) is set by the triage or refine skill in the card's
frontmatter (`size`, with `size_reason`) and confirmed by the developer at gate 1. Developers gates never change with the
size; what changes is how many documents agents write to get there.

- small: no checklist of the requirement, no prompts (each plan step is written to be implemented from directly), no
  analyze, no technical analysis for a feature, no converge, and the engine writes the test report and the signoff from
  the evidence (test runs, findings, trace).
- medium: checklist, prompts and converge; no analyze of the prompts.
- large: everything.

A card without a size is medium.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .enums import _ValueEnum


class Size(_ValueEnum):
    SMALL = "small"
    MEDIUM = "medium"
    LARGE = "large"


@dataclass(frozen=True)
class Track:
    size: str
    prompts: bool  # one prompt per plan step, approved before implement
    analyze: bool  # a second agent analyzes the prompts together (gaps, conflicts)
    checklist: bool  # the requirement goes through the domain checklists before gate 1
    converge: bool  # after the last task, criteria are checked against code and tests before the review
    analysis: bool  # a feature gets a technical analysis (unless its spec skips it with a reason)
    engine_reports: bool  # the engine writes test-report.md and signoff.md from the evidence
    max_fix_loops: int  # review -> implement -> review rounds (and converge rounds) before a developer decides
    words: dict = field(default_factory=dict)  # soft limit of words per artifact (lint warns above it)


TRACKS: dict[str, Track] = {
    Size.SMALL.value: Track(
        "small",
        prompts=False,
        analyze=False,
        checklist=False,
        converge=False,
        analysis=False,
        engine_reports=True,
        max_fix_loops=2,
        words={"feature": 500, "bug": 600, "tasks": 450, "review": 500, "release": 250},
    ),
    Size.MEDIUM.value: Track(
        "medium",
        prompts=True,
        analyze=False,
        checklist=True,
        converge=True,
        analysis=True,
        engine_reports=False,
        max_fix_loops=3,
        words={
            "feature": 1000,
            "bug": 1000,
            "analysis": 1200,
            "tasks": 900,
            "prompt": 500,
            "review": 900,
            "signoff": 600,
            "release": 400,
        },
    ),
    Size.LARGE.value: Track(
        "large",
        prompts=True,
        analyze=True,
        checklist=True,
        converge=True,
        analysis=True,
        engine_reports=False,
        max_fix_loops=3,
    ),
}
ALIASES = {
    "s": "small",
    "p": "small",
    "pequena": "small",
    "pequeno": "small",
    "m": "medium",
    "media": "medium",
    "média": "medium",
    "medio": "medium",
    "médio": "medium",
    "l": "large",
    "g": "large",
    "grande": "large",
}


def size_of(value) -> str:
    raw = str(value or "").strip().lower()
    raw = ALIASES.get(raw, raw)
    return raw if Size.has(raw) else Size.MEDIUM.value


def track_for(value) -> Track:
    return TRACKS[size_of(value)]
