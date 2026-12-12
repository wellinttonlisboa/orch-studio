"""The way of a change from the merged code to production: homologação first, then production.

A developer records each deploy (orch deploy) and validates every acceptance criterion in homologação with
evidence (orch validate). The engine reads these records to know which gate is next; the release skill writes
them into release.md. Agents never deploy and never validate.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .enums import _ValueEnum

REGRESSION = "REGRESSION"


class Environment(_ValueEnum):
    HOMOLOG = "homolog"
    PRODUCTION = "production"


ENV_ALIASES = {
    "homolog": Environment.HOMOLOG,
    "homologacao": Environment.HOMOLOG,
    "homologação": Environment.HOMOLOG,
    "staging": Environment.HOMOLOG,
    "hml": Environment.HOMOLOG,
    "production": Environment.PRODUCTION,
    "producao": Environment.PRODUCTION,
    "produção": Environment.PRODUCTION,
    "prod": Environment.PRODUCTION,
}


def environment(value: str) -> Environment:
    key = str(value or "").strip().lower()
    if key not in ENV_ALIASES:
        raise ValueError(f"unknown environment '{value}': use homolog or production")
    return ENV_ALIASES[key]


@dataclass(frozen=True)
class Deployment:
    env: Environment
    version: str
    at: str
    by: str
    flag: str = ""
    rollout: str = ""  # how much of the traffic or of the users got it, e.g. 10%
    pipeline: str = ""  # link or id of the pipeline that published it

    def to_dict(self) -> dict:
        return {
            "kind": "deploy",
            "env": self.env.value,
            "version": self.version,
            "at": self.at,
            "by": self.by,
            "flag": self.flag,
            "rollout": self.rollout,
            "pipeline": self.pipeline,
        }


@dataclass(frozen=True)
class Validation:
    item: str  # CRITERION-n or REGRESSION
    ok: bool
    at: str
    by: str
    evidence: str = ""
    note: str = ""
    version: str = ""  # the homologação version it was validated on

    def to_dict(self) -> dict:
        return {
            "kind": "validation",
            "item": self.item,
            "ok": self.ok,
            "at": self.at,
            "by": self.by,
            "evidence": self.evidence,
            "note": self.note,
            "version": self.version,
        }


@dataclass(frozen=True)
class Rollout:
    deployments: tuple[Deployment, ...] = ()
    validations: tuple[Validation, ...] = ()

    @staticmethod
    def from_records(records: list[dict]) -> Rollout:
        deployments, validations = [], []
        for r in records:
            try:
                if r.get("kind") == "deploy":
                    deployments.append(
                        Deployment(
                            environment(r["env"]),
                            str(r["version"]),
                            str(r["at"]),
                            str(r.get("by", "")),
                            str(r.get("flag", "")),
                            str(r.get("rollout", "")),
                            str(r.get("pipeline", "")),
                        )
                    )
                elif r.get("kind") == "validation":
                    validations.append(
                        Validation(
                            str(r["item"]).upper(),
                            bool(r.get("ok")),
                            str(r["at"]),
                            str(r.get("by", "")),
                            str(r.get("evidence", "")),
                            str(r.get("note", "")),
                            str(r.get("version", "")),
                        )
                    )
            except (KeyError, ValueError):
                continue
        return Rollout(tuple(deployments), tuple(validations))

    def latest(self, env: Environment) -> Deployment | None:
        found = [d for d in self.deployments if d.env == env]
        return max(found, key=lambda d: d.at) if found else None

    def current_validations(self) -> dict[str, Validation]:
        """The last validation of each item made on the latest homologação deploy; older ones no longer count."""
        homolog = self.latest(Environment.HOMOLOG)
        if not homolog:
            return {}
        out: dict[str, Validation] = {}
        for v in sorted(self.validations, key=lambda v: v.at):
            if v.at >= homolog.at:
                out[v.item] = v
        return out

    def missing(self, items: list[str]) -> list[str]:
        done = self.current_validations()
        return [i for i in items if i not in done]

    def failed(self) -> list[Validation]:
        return [v for v in self.current_validations().values() if not v.ok]

    def released(self) -> Deployment | None:
        """The production deploy made after the latest homologação deploy, if any."""
        homolog, prod = self.latest(Environment.HOMOLOG), self.latest(Environment.PRODUCTION)
        return prod if prod and homolog and prod.at >= homolog.at else None


def validation_items(criteria: list[str]) -> list[str]:
    """What the developer validates in homologação: every acceptance criterion and the regression around it."""
    return [*criteria, REGRESSION]


@dataclass
class RolloutView:
    """What the release gate shows: deploys, what is validated and what is missing."""

    homolog: Deployment | None
    production: Deployment | None
    validated: dict[str, Validation] = field(default_factory=dict)
    missing: list[str] = field(default_factory=list)
