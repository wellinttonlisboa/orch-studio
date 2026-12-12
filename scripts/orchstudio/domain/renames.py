"""Names after spec-kit: skills renamed in 1.21.0, files, artifacts and gates in 1.22.0.

    specify -> clarify -> checklist -> plan -> test-design -> tasks -> prompt -> analyze -> implement -> converge
    -> review -> test-report -> signoff -> release

The skill is also the name of its stage (flows.PRODUCER), so stages follow. Since 1.22.0 the card's documents follow
spec-kit too: spec.md, plan.md (the technical analysis and the test plan, once design.md), tasks.md. The analysis
is the artifact `analysis` (once `design`); gate 1 approves `spec`, gate 2 approves `plan` (once `spec`).

`orch init --update-kit` rewrites a repository once (infrastructure/renames.py): skill folders, the skill registry,
card files, front matter, activity keys, skills and artifacts in the event logs, the model rules of the config, the
skill permissions and the kit templates.
"""
from __future__ import annotations

SKILLS: dict[str, str] = {
    "spec": "specify",
    "design": "plan",
    "critique": "analyze",
    "build": "implement",
    "sdd-answer": "clarify",
    "sdd": "orch",                 # 2.0.0: sdd-kit became Orch Studio
    "sdd-approve": "orch-approve",
    "sdd-init": "orch-init",
}

# Front matter fields renamed with their skill or artifact (design_status -> analysis_status is a prefix rule).
FIELDS: dict[str, str] = {"critique_rounds": "analyze_rounds", "design": "analysis",
                          "design_skip_reason": "analysis_skip_reason"}
FIELD_PREFIXES: dict[str, str] = {"design_": "analysis_"}

ARTIFACTS: dict[str, str] = {"design": "analysis"}
DOCUMENTS: dict[str, str] = {"design.md": "plan.md"}       # card files
TEMPLATES: dict[str, str] = {"design.md": "analysis.md"}   # .orch/templates (logical names)
# .claude/agents: 1.29.1 named after the skill's role, 2.0.0 Orch Studio
AGENTS: dict[str, str] = {"sdd-critic": "orch-analyst", "sdd-analyst": "orch-analyst", "sdd-reviewer": "orch-reviewer",
                          "sdd-auditor": "orch-auditor"}


def artifact(name: str) -> str:
    return ARTIFACTS.get(name, name)


def skill(name: str) -> str:
    return SKILLS.get(name, name)


def activity_key(key: str) -> str:
    """build:TASK-1 -> implement:TASK-1, design:design.md -> plan:plan.md, scaffold:design -> scaffold:analysis."""
    head, sep, rest = key.partition(":")
    head = skill(head)
    if head == "scaffold":
        rest = artifact(rest)
    for old, new in DOCUMENTS.items():
        rest = rest.replace(old, new)
    return head + sep + rest
