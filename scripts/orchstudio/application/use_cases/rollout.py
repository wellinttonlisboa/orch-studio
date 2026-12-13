"""A developer records the way of a change to production: the deploys and the validation in homologação."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from ...domain.enums import ArtifactKind
from ...domain.rollout import REGRESSION, Deployment, Environment, Validation, environment
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl


@dataclass(frozen=True)
class RolloutStatus:
    card: str
    homolog: dict | None
    production: dict | None
    items: list[dict]  # one per validation item: item, text, state (pending, ok, failed), evidence...
    missing: list[str]


class RecordRollout:
    def __init__(self, repo: TaskRepository, vcs: VersionControl, events: EventLog, clock: Clock):
        self._repo, self._vcs, self._events, self._clock = repo, vcs, events, clock

    def _developer(self) -> str:
        return self._vcs.user_name() or "unknown"

    def _ready(self, card: str):
        task = self._repo.load(card)
        signoff = task.doc(ArtifactKind.SIGNOFF)
        if signoff is None or not signoff.is_approved:
            raise FlowError(f"{card} has no approved signoff yet: the change reaches homologação after the verdict")
        return task

    def deploy(
        self,
        card: str,
        env: str,
        version: str,
        flag: str = "",
        rollout: str = "",
        pipeline: str = "",
        via: str = "terminal",
    ) -> Deployment:
        task = self._ready(card)
        target = self._env(env)
        if not str(version or "").strip():
            raise FlowError("which version was published? --version v1.3.0-rc.1")
        if target == Environment.PRODUCTION:
            homolog = task.rollout.latest(Environment.HOMOLOG)
            if homolog is None:
                raise FlowError(f"{card} was never published in homologação: orch deploy {card} --env homolog ...")
            missing, failed = task.rollout.missing(task.validation_items()), task.rollout.failed()
            if failed or missing:
                pending = ", ".join([v.item for v in failed] + missing)
                raise FlowError(
                    f"homologação {homolog.version} is not validated yet ({pending}): "
                    f"orch validate {card} <item> --evidence <arquivo>"
                )
        deployment = Deployment(
            target,
            str(version).strip(),
            self._clock.now(),
            self._developer(),
            flag.strip(),
            rollout.strip(),
            pipeline.strip(),
        )
        self._repo.record_rollout(card, deployment.to_dict())
        self._events.append(
            card,
            {
                "ts": deployment.at,
                "type": "deploy",
                "artifact": target.value,
                "version": deployment.version,
                "actor": deployment.by,
                "via": via,
            },
        )
        return deployment

    def validate(
        self, card: str, items: list[str], ok: bool = True, evidence: str = "", note: str = "", via: str = "terminal"
    ) -> list[Validation]:
        task = self._ready(card)
        homolog = task.rollout.latest(Environment.HOMOLOG)
        if homolog is None:
            raise FlowError(f"publish in homologação first: orch deploy {card} --env homolog --version <versão>")
        known = task.validation_items()
        wanted = [
            REGRESSION if i.strip().lower() in ("regression", "regressao", "regressão") else i.strip().upper()
            for i in items
            if i.strip()
        ]
        if not wanted:
            raise FlowError(f"what was validated? one or more of: {', '.join(known)}")
        unknown = [i for i in wanted if i not in known]
        if unknown:
            raise FlowError(f"not a validation item of {card}: {', '.join(unknown)} (items: {', '.join(known)})")
        if evidence and not Path(evidence).expanduser().exists() and not evidence.startswith(("http://", "https://")):
            raise FlowError(f"evidence not found: {evidence}")
        if not ok and not note.strip():
            raise FlowError('say what failed: --note "..."')
        now, developer = self._clock.now(), self._developer()
        out = []
        for item in wanted:
            validation = Validation(item, ok, now, developer, evidence, note.strip(), homolog.version)
            self._repo.record_rollout(card, validation.to_dict())
            out.append(validation)
        self._events.append(
            card,
            {
                "ts": now,
                "type": "validate",
                "artifact": ",".join(wanted),
                "ok": ok,
                "version": homolog.version,
                "actor": developer,
                "via": via,
                "note": note.strip(),
            },
        )
        return out

    def status(self, card: str) -> RolloutStatus:
        task = self._repo.load(card)
        rollout = task.rollout
        criteria = task.acceptance_criteria()
        current = rollout.current_validations()
        items = []
        for item in task.validation_items():
            v = current.get(item)
            text = (
                re.sub(r"^[-*\s]*(\*\*)?" + item + r"(\*\*)?[:.\s]*", "", criteria[item].line).strip()
                if item in criteria
                else "Fluxos vizinhos continuam funcionando"
            )
            items.append(
                {
                    "item": item,
                    "text": text,
                    "state": "pending" if v is None else ("ok" if v.ok else "failed"),
                    "evidence": v.evidence if v else "",
                    "note": v.note if v else "",
                    "by": v.by if v else "",
                    "at": v.at if v else "",
                }
            )
        homolog, prod = rollout.latest(Environment.HOMOLOG), rollout.released()
        return RolloutStatus(
            card,
            homolog.to_dict() if homolog else None,
            prod.to_dict() if prod else None,
            items,
            rollout.missing(task.validation_items()),
        )

    @staticmethod
    def _env(value: str) -> Environment:
        try:
            return environment(value)
        except ValueError as error:
            raise FlowError(str(error)) from error
