"""Configuration: .orch/config.json merged over safe defaults."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from ..domain.models import ModelPolicy
from ..domain.orchestration import OrchestrationPolicy
from ..domain.policies import ApprovalPolicy, FlowPolicy
from ..domain.security import Redactor
from ..domain.testing import TestPolicy

DEFAULTS = {
    "cards_dir": "specs",
    "skills_dir": ".claude/skills",
    "max_build_attempts": 3,
    "postmortem_days": 5,
    "max_plan_steps": 8,
    "approvers": [],
    "bot_users": ["claude", "bot", "gitlab-ci", "project_bot"],
    "redact_patterns": [],
    "max_log_kb": 256,
    "test_suites": {},
    "code_analysis": {
        "tools": {},
        "sonarqube": {},
        "gate": {"max_blocker": 0, "max_major": 0, "require_sonar_ok": True},
    },
    "orchestrator": {
        "agent": {
            "command": [
                "claude",
                "-p",
                "{prompt}",
                "--output-format",
                "stream-json",
                "--verbose",
                "--permission-mode",
                "acceptEdits",
            ],
            "timeout": 2700,
            "env": {},
            # Which LLM runs each piece of work (domain/models.py): the most specific rule wins (activity key
            # prefix, skill, phase, default); empty = the agent's own default. Aliases or full model ids.
            "models": {
                "mode": "auto",
                "fixed": "",
                "default": "",
                "by_phase": {"planning": "opus", "implementation": "sonnet", "quality": "sonnet", "release": "haiku"},
                "by_skill": {"review": "opus"},
                "by_activity": {},
            },
            # Names the settings offer that the agent knows only by a full id (Claude Code knows haiku, sonnet and
            # opus as aliases).
            "model_ids": {"fable": "claude-fable-5-2"},
            "max_turns": None,
            # Commands a headless skill may run without asking (no one is there to approve): the stack's build and
            # test tools. Passed to claude -p as --allowedTools; add the ones of your stack.
            "allowed_tools": [
                "Read",
                "Edit",
                "Write",
                "Glob",
                "Grep",
                "Task",
                "Agent",
                "Bash(orch *)",
                "Bash(git *)",
                "Bash(java *)",
                "Bash(javac *)",
                "Bash(./mvnw *)",
                "Bash(mvn *)",
                "Bash(./gradlew *)",
                "Bash(gradle *)",
                "Bash(npm *)",
                "Bash(npx *)",
                "Bash(node *)",
                "Bash(python *)",
                "Bash(python3 *)",
                "Bash(pytest *)",
                "Bash(go *)",
                "Bash(dotnet *)",
                "Bash(make *)",
            ],
        },
        "max_parallel": 3,
        "max_attempts": 3,
        "max_repairs": 2,
        "max_fix_loops": 3,
        "max_iterations": 60,
        "backoff_seconds": [10, 60, 300],
        "budget_usd": None,
        "test_suites": None,
        "notify_webhook_env": "ORCH_NOTIFY_WEBHOOK",
    },
    "required_test_levels": TestPolicy().required_levels,
    "tracker": {
        "kind": "none",
        "url_env": "ORCH_TRACKER_URL",
        "token_env": "ORCH_TRACKER_TOKEN",
        "user_env": "ORCH_TRACKER_USER",
        "project": "",
        "card_pattern": r"(\d{2,})",
        "status_by_stage": {},
        "type_by_kind": {"Feature": "feature", "Bug": "bug", "Hotfix": "hotfix"},
    },
}


@dataclass(frozen=True)
class AppConfig:
    root: Path
    raw: dict = field(default_factory=dict)

    @property
    def orch_dir(self) -> Path:
        return self.root / ".orch"

    @property
    def cards_dir(self) -> Path:
        return self.root / self.raw["cards_dir"]

    @property
    def flow_policy(self) -> FlowPolicy:
        return FlowPolicy(
            max_build_attempts=int(self.raw["max_build_attempts"]),
            max_plan_steps=int(self.raw["max_plan_steps"]),
            postmortem_days=int(self.raw["postmortem_days"]),
            approval=ApprovalPolicy(tuple(self.raw["approvers"]), tuple(self.raw["bot_users"])),
            test=TestPolicy(required_levels=dict(self.raw["required_test_levels"])),
        )

    @property
    def orchestrator(self) -> dict:
        merged = {**DEFAULTS["orchestrator"], **self.raw.get("orchestrator", {})}
        merged["agent"] = {**DEFAULTS["orchestrator"]["agent"], **merged.get("agent", {})}
        models = (self.raw.get("orchestrator", {}).get("agent") or {}).get("models")
        if isinstance(models, dict):  # a project's rules go over Orch Studio's, one table at a time
            base = DEFAULTS["orchestrator"]["agent"]["models"]
            merged["agent"]["models"] = {
                k: ({**base[k], **(models.get(k) or {})} if isinstance(base[k], dict) else models.get(k, base[k]))
                for k in base
            }
        return merged

    @property
    def model_policy(self) -> ModelPolicy:
        return ModelPolicy.from_config(self.orchestrator["agent"].get("models"))

    @property
    def orchestration_policy(self) -> OrchestrationPolicy:
        o = self.orchestrator
        suites = o.get("test_suites")
        return OrchestrationPolicy(
            max_parallel=int(o["max_parallel"]),
            max_attempts=int(o["max_attempts"]),
            max_repairs=int(o["max_repairs"]),
            max_fix_loops=int(o["max_fix_loops"]),
            max_iterations=int(o["max_iterations"]),
            budget_usd=float(o["budget_usd"]) if o.get("budget_usd") is not None else None,
            test_suites=tuple(suites) if suites is not None else None,
            code_scan=bool(
                self.code_analysis.get("tools") or (self.code_analysis.get("sonarqube") or {}).get("project_key")
            ),
        )

    def applies(self, entry: dict) -> bool:
        """An entry with "requires" (paths such as "mvnw" or "web/package.json") applies only when all of them exist
        in the repository: Orch Studio's defaults serve several stacks and each repository uses the ones it has."""
        requires = entry.get("requires") or []
        return all((self.root / str(path)).exists() for path in ([requires] if isinstance(requires, str) else requires))

    def not_applicable(self) -> list[str]:
        """Suites and analyzers left out because the repository lacks what they require (for orch doctor)."""
        raw = {**DEFAULTS["code_analysis"], **self.raw.get("code_analysis", {})}
        out = [
            f"test suite '{n}' (needs {', '.join(map(str, s.get('requires') or []))})"
            for n, s in (self.raw.get("test_suites") or {}).items()
            if not self.applies(s)
        ]
        out += [
            f"analyzer '{n}' (needs {', '.join(map(str, t.get('requires') or []))})"
            for n, t in (raw.get("tools") or {}).items()
            if not self.applies(t)
        ]
        sonar = raw.get("sonarqube") or {}
        if sonar.get("project_key") and not self.applies(sonar):
            out.append(f"sonarqube (needs {', '.join(map(str, sonar.get('requires') or []))})")
        return out

    @property
    def code_analysis(self) -> dict:
        merged = {**DEFAULTS["code_analysis"], **self.raw.get("code_analysis", {})}
        merged["gate"] = {**DEFAULTS["code_analysis"]["gate"], **(merged.get("gate") or {})}
        merged["tools"] = {n: t for n, t in (merged.get("tools") or {}).items() if self.applies(t)}
        sonar = merged.get("sonarqube") or {}
        merged["sonarqube"] = sonar if self.applies(sonar) else {}
        return merged

    @property
    def test_suites(self) -> dict:
        return {n: s for n, s in (self.raw.get("test_suites") or {}).items() if self.applies(s)}

    @property
    def redactor(self) -> Redactor:
        return Redactor(max_chars=int(self.raw["max_log_kb"]) * 1024).with_extra(self.raw["redact_patterns"])

    @property
    def tracker(self) -> dict:
        return {**DEFAULTS["tracker"], **(self.raw.get("tracker") or {})}


def find_root(start: Path) -> Path:
    from .renames import move_repository  # 2.0.0: a repository of sdd-kit still has .sdd/

    start = start.resolve()
    for candidate in (start, *start.parents):
        if (candidate / ".orch").is_dir():
            return candidate
        if (candidate / ".sdd").is_dir() and (candidate / ".git").exists():
            move_repository(candidate)
            return candidate
    return start


def load_config(start: Path) -> AppConfig:
    root = find_root(start)
    raw = dict(DEFAULTS)
    path = root / ".orch" / "config.json"
    if path.exists():
        raw.update(json.loads(path.read_text(encoding="utf-8")))
    return AppConfig(root=root, raw=raw)


class TeamModelConfig:
    """The team's model settings: orchestrator.agent.models in .orch/config.json (in git). Writing keeps every other
    key of the file as it was."""

    def __init__(self, root: Path):
        self.path = root / ".orch" / "config.json"

    def _raw(self) -> dict:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def load(self) -> dict:
        return dict(((self._raw().get("orchestrator") or {}).get("agent") or {}).get("models") or {})

    def save(self, models: dict) -> None:
        data = self._raw()
        agent = data.setdefault("orchestrator", {}).setdefault("agent", {})
        agent["models"] = models
        self.path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
