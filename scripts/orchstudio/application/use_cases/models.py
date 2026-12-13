"""The model of each step, as the settings show and change it: the team's (in git), the developer's own (this machine)
and one run's; which models this Claude Code can use; and how each model did in each step lately."""

from __future__ import annotations

import datetime as dt
from concurrent.futures import ThreadPoolExecutor

from ...domain.models import CATALOG, MODES, NAMES, PARTS, STEPS, Choice, ModelPolicy, phase_of
from ...domain.timeutil import parse_ts
from ..errors import FlowError

DEFAULT_RULES = {
    "by_phase": {"planning": "opus", "implementation": "sonnet", "quality": "sonnet", "release": "haiku"},
    "by_skill": {"review": "opus"},
}


def _name(model: str) -> str:
    """The catalog name of what a run recorded (an alias or a full id such as claude-fable-5-2)."""
    text = str(model or "").lower()
    return next((n for n in NAMES if n in text), text or "agent default")


class ModelSettings:
    def __init__(self, c, personal):
        self._c, self._personal = c, personal

    # ------------------------------------------------------------------ reading
    def view(self, with_stats: bool = True) -> dict:
        from ...infrastructure.config import TeamModelConfig

        team_raw = TeamModelConfig(self._c.config.root).load()
        team_choice = Choice.from_dict(team_raw)
        mine_raw = self._personal.load()
        mine = Choice.from_dict(mine_raw)
        layers = self._c.model_policy
        auto = ModelPolicy.from_config(
            {**DEFAULT_RULES, **{k: team_raw.get(k) for k in ("by_phase", "by_activity") if team_raw.get(k)}}
        )
        team_policy = self._c.config.model_policy
        stats = self.stats() if with_stats else {}
        steps = []
        for skill, part in STEPS:
            team_step = team_policy.by_skill.get(skill, "") if skill in (team_raw.get("by_skill") or {}) else ""
            chosen = layers.name_of(skill, skill)
            team_effective = (
                team_choice.fixed if team_choice.mode == "fixed" else team_policy.choose(skill, skill).model
            )
            steps.append(
                {
                    "skill": skill,
                    "part": PARTS[part],
                    "phase": phase_of(skill),
                    "auto": auto.choose(skill, skill).model,
                    "team": team_step,
                    "teamEffective": team_effective,
                    "mine": mine.by_skill.get(skill, ""),
                    "effective": chosen.model,
                    "rule": chosen.rule,
                    "stats": stats.get(skill, {}),
                }
            )
        return {
            "team": {"mode": team_choice.mode, "fixed": team_choice.fixed},
            "mine": {
                "mode": mine.mode,
                "fixed": mine.fixed,
                "changes": (len(mine.by_skill) if mine.mode == "custom" else 0) + (mine.mode != "auto"),
            },
            "steps": steps,
            "catalog": list(CATALOG),
            "available": self._personal.available(),
        }

    def stats(self, days: int = 30) -> dict:
        """By step and model, in the last `days`: how many artifacts the developer approved the first time over how many
        were decided, and the average cost of a run of the step."""
        since = dt.datetime.now().astimezone() - dt.timedelta(days=days)
        out: dict = {}
        for card in self._c.repo.cards():
            journal = self._c.journal.read(card)
            events = self._c.events.read(card)
            done = [e for e in journal if e.get("type") == "activity_completed" and e.get("skill")]
            for a in done:
                when = parse_ts(a.get("ts"))
                if not when or (when.tzinfo and when < since):
                    continue
                cell = out.setdefault(a["skill"], {}).setdefault(
                    _name(a.get("model")), {"runs": 0, "cost": 0.0, "first": 0, "decided": 0}
                )
                cell["runs"] += 1
                cell["cost"] += float(a.get("cost") or 0)
            decided: set = set()
            for e in events:
                if e.get("type") not in ("approve", "reject") or not e.get("artifact"):
                    continue
                artifact = str(e["artifact"])
                if artifact in decided:
                    continue
                decided.add(artifact)
                producer = next(
                    (
                        a
                        for a in reversed(done)
                        if str(a.get("ts")) <= str(e.get("ts"))
                        and (a.get("artifact") == artifact or self._makes(a.get("skill"), artifact))
                    ),
                    None,
                )
                if not producer:
                    continue
                cell = out.setdefault(producer["skill"], {}).setdefault(
                    _name(producer.get("model")), {"runs": 0, "cost": 0.0, "first": 0, "decided": 0}
                )
                cell["decided"] += 1
                cell["first"] += e.get("type") == "approve"
        for skill in out.values():
            for cell in skill.values():
                cell["cost"] = round(cell["cost"] / cell["runs"], 4) if cell["runs"] else 0.0
        return out

    PRODUCES = {
        "specify": ("feature", "spec"),
        "triage": ("bug", "spec"),
        "plan": ("analysis", "plan"),
        "test-design": ("test-design", "plan"),
        "tasks": ("tasks", "plan"),
        "prompt": ("PROMPT-",),
        "review": ("review",),
        "test-report": ("test-report",),
        "signoff": ("signoff",),
        "release": ("release",),
    }

    @classmethod
    def _makes(cls, skill, artifact: str) -> bool:
        return any(artifact.startswith(prefix) for prefix in cls.PRODUCES.get(str(skill), ()))

    # ------------------------------------------------------------------ changing
    def change(
        self,
        scope: str,
        mode: str | None = None,
        fixed: str | None = None,
        skill: str | None = None,
        model: str | None = None,
        reset: bool = False,
    ) -> dict:
        """scope "mine" (this machine) or "team" (.orch/config.json, a change to commit). model "auto" drops the step's
        own choice, so it follows the layer below."""
        from ...infrastructure.config import TeamModelConfig

        for value in (fixed, None if model in (None, "auto") else model):
            if value is not None and value not in NAMES:
                raise FlowError(f"unknown model {value}: use {', '.join(NAMES)} or auto")
        if mode is not None and mode not in MODES:
            raise FlowError("mode is auto, fixed or custom")
        if skill is not None and skill not in dict(STEPS):
            raise FlowError(f"unknown step {skill}: {', '.join(s for s, _ in STEPS)}")
        if scope == "mine":
            data = {} if reset else self._personal.load()
        elif scope == "team":
            store = TeamModelConfig(self._c.config.root)
            data = dict(DEFAULT_RULES, mode="auto", fixed="", default="", by_activity={}) if reset else store.load()
        else:
            raise FlowError("scope is mine or team")
        if mode is not None:
            data["mode"] = mode
            if mode == "auto":
                data["fixed"] = ""
        if fixed is not None:
            data["fixed"] = fixed
            data["mode"] = "fixed"
        if data.get("mode") == "fixed" and not data.get("fixed"):
            raise FlowError("fixed needs a model: --fixed sonnet")
        if skill is not None:
            steps = dict(data.get("by_skill") or {})
            if model in (None, "auto"):
                steps.pop(skill, None)
            else:
                steps[skill] = model
            data["by_skill"] = steps
            if model not in (None, "auto") and data.get("mode") != "custom":
                data["mode"], data["fixed"] = "custom", ""  # choosing a step's model is choosing step by step
        data.pop("ask_each_run", None)  # retired: the mode in Settings decides every run
        if scope == "mine":
            self._personal.save(data)
        else:
            store.save(data)
        self._c.__dict__.pop("model_settings", None)
        return self.view(with_stats=False)

    # ------------------------------------------------------------------ which ones this Claude Code can use
    def check(self, run) -> dict:
        """Asks each model for one word (a minimal call): the ones that answer are the ones this Claude Code may
        use. `run(name, agent_id)` returns (ok, error)."""
        ids = dict(self._c.config.orchestrator["agent"].get("model_ids") or {})

        def probe(name: str) -> tuple[str, dict]:
            try:
                ok, error = run(name, ids.get(name, name))
            except Exception as failure:
                ok, error = False, str(failure)
            return name, {"ok": bool(ok), "error": str(error or "")[:300]}

        with ThreadPoolExecutor(max_workers=len(NAMES)) as pool:
            models = dict(pool.map(probe, NAMES))
        from ...domain.timeutil import utc_now_iso

        data = {"checked_at": utc_now_iso(), "models": models}
        self._personal.save_available(data)
        return data
