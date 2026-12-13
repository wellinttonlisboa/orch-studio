"""Which LLM runs each piece of work.

The strongest model goes where a mistake costs the most (planning, the review); a cheaper one where the work is
mechanical (the release notes). The choice is configuration (`orchestrator.agent.models` in `.orch/config.json`):

    {"default": "", "by_phase": {"planning": "opus", ...}, "by_skill": {"review": "opus"},
     "by_activity": {"implement:fix-review": "sonnet"}}

The most specific rule wins: activity key prefix, then skill, then phase, then default. An empty result means "the
agent's own default". Names are passed to the agent as they are: aliases (opus, sonnet, haiku) or full model ids.
"""

from __future__ import annotations

from dataclasses import dataclass, field

PHASES = ("planning", "implementation", "quality", "release")
PHASE_OF_SKILL = {
    "specify": "planning",
    "clarify": "planning",
    "checklist": "planning",
    "triage": "planning",
    "plan": "planning",
    "test-design": "planning",
    "tasks": "planning",
    "prompt": "planning",
    "analyze": "planning",
    "implement": "implementation",
    "converge": "implementation",
    "code-scan": "quality",
    "review": "quality",
    "scaffold": "quality",
    "test-run": "quality",
    "test-report": "quality",
    "signoff": "quality",
    "release": "release",
    "postmortem": "release",
    "report": "quality",
    "knowledge": "release",
    "retro": "release",
}


def phase_of(key: str) -> str:
    head = key.split(":", 1)[0]
    return PHASE_OF_SKILL.get(head, "quality" if head.startswith("test") else "other")


@dataclass(frozen=True)
class ModelChoice:
    model: str  # "" = the agent's default
    rule: str  # what decided it: activity:<prefix>, skill:<name>, phase:<name>, default or agent


@dataclass(frozen=True)
class ModelPolicy:
    default: str = ""
    by_phase: dict = field(default_factory=dict)
    by_skill: dict = field(default_factory=dict)
    by_activity: dict = field(default_factory=dict)

    @classmethod
    def from_config(cls, raw: dict | None) -> ModelPolicy:
        raw = raw or {}
        clean = lambda d: {str(k): str(v) for k, v in (d or {}).items() if v}
        return cls(
            str(raw.get("default") or ""),
            clean(raw.get("by_phase")),
            clean(raw.get("by_skill")),
            clean(raw.get("by_activity")),
        )

    def choose(self, key: str, skill: str | None = None) -> ModelChoice:
        matches = [p for p in self.by_activity if key == p or key.startswith(p.rstrip(":") + ":")]
        if matches:
            best = max(matches, key=len)
            return ModelChoice(self.by_activity[best], f"activity:{best}")
        skill = skill or key.split(":", 1)[0]
        if skill in self.by_skill:
            return ModelChoice(self.by_skill[skill], f"skill:{skill}")
        phase = phase_of(key)
        if phase in self.by_phase:
            return ModelChoice(self.by_phase[phase], f"phase:{phase}")
        if self.default:
            return ModelChoice(self.default, "default")
        return ModelChoice("", "agent")


# ------------------------------------------------------------------------------------------ who chooses, in layers
# The models a developer can pick (Claude Code aliases); how each costs relative to the others, 1 (cheapest) to 4.
CATALOG = (
    {"name": "haiku", "label": "Haiku", "cost": 1, "for": "rápido e barato"},
    {"name": "sonnet", "label": "Sonnet", "cost": 2, "for": "código do dia a dia"},
    {"name": "opus", "label": "Opus", "cost": 3, "for": "raciocínio difícil"},
    {"name": "fable", "label": "Fable", "cost": 4, "for": "o mais capaz"},
)
NAMES = tuple(m["name"] for m in CATALOG)
# The steps an agent runs (the skills of Orch Studio that run on a card or on the project), in the order of the journey,
# each in its part. The skills a developer runs in the chat (orch, orch-approve, orch-init, init) have no model here.
PARTS = ("Refine", "Plan", "Build", "Ship", "Learn")
STEPS = (
    ("specify", 0),
    ("triage", 0),
    ("checklist", 0),
    ("plan", 1),
    ("test-design", 1),
    ("tasks", 1),
    ("prompt", 1),
    ("analyze", 1),
    ("implement", 2),
    ("converge", 2),
    ("review", 3),
    ("test-report", 3),
    ("signoff", 3),
    ("release", 3),
    ("knowledge", 4),
    ("retro", 4),
)
MODES = ("auto", "fixed", "custom")


@dataclass(frozen=True)
class Choice:
    """A layer above the team's rules, in one of three modes: auto (the studio picks the model of each step when it
    runs, by the rules, and the card records which one ran), fixed (one model for everything) and custom (a model
    chosen for each step; a step without one follows the rules). The steps chosen one by one are kept in every mode,
    so going back to custom finds them, but only custom uses them."""

    mode: str = "auto"
    fixed: str = ""
    by_skill: dict = field(default_factory=dict)

    @classmethod
    def from_dict(cls, raw: dict | None) -> Choice:
        raw = raw or {}
        mode = str(raw.get("mode") or "auto")
        mode = mode if mode in MODES and (mode != "fixed" or raw.get("fixed")) else "auto"
        steps = {str(k): str(v) for k, v in (raw.get("by_skill") or {}).items() if v and str(v) != "auto"}
        return cls(mode, str(raw.get("fixed") or "") if mode == "fixed" else "", steps)

    def to_dict(self) -> dict:
        return {"mode": self.mode, "fixed": self.fixed, "by_skill": dict(self.by_skill)}

    def pick(self, skill: str) -> tuple[str, str] | None:
        if self.mode == "fixed" and self.fixed:
            return self.fixed, "fixed"
        if self.mode == "custom" and skill in self.by_skill:
            return self.by_skill[skill], f"skill:{skill}"
        return None


@dataclass(frozen=True)
class ModelLayers:
    """Who chooses, most specific first: this run (a developer's one-off choice), the developer's own settings (this
    machine), the team's mode and steps, then the team's rules (ModelPolicy). `ids` turns a name into what the agent
    takes (an alias, or a full id for a name the agent does not know as an alias)."""

    team: ModelPolicy = field(default_factory=ModelPolicy)
    team_choice: Choice = field(default_factory=Choice)
    mine: Choice = field(default_factory=Choice)
    run: str = ""
    ids: dict = field(default_factory=dict)

    def for_run(self, model: str) -> ModelLayers:
        return ModelLayers(self.team, self.team_choice, self.mine, model or "", self.ids)

    def name_of(self, key: str, skill: str | None = None) -> ModelChoice:
        skill = skill or key.split(":", 1)[0]
        if self.run and self.run != "auto":
            return ModelChoice(self.run, "run")
        for layer, choice in (("mine", self.mine), ("team", self.team_choice)):
            found = choice.pick(skill)
            if found:
                return ModelChoice(found[0], f"{layer}:{found[1]}")
        return self.team.choose(key, skill)

    def choose(self, key: str, skill: str | None = None) -> ModelChoice:
        """The name that runs (what the journal, the run log and the stats show)."""
        return self.name_of(key, skill)

    def agent_id(self, name: str) -> str:
        """What the agent takes for a name: the name itself (an alias) or the id it maps to (model_ids)."""
        return self.ids.get(name, name)

    # what the old ModelPolicy offered (orch models, doctor)
    @property
    def by_activity(self) -> dict:
        return self.team.by_activity

    @property
    def by_phase(self) -> dict:
        return self.team.by_phase

    @property
    def by_skill(self) -> dict:
        return self.team.by_skill

    @property
    def default(self) -> str:
        return self.team.default
