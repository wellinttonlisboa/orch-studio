"""Decisions of a developer in the chat or the terminal: the final verdict and accepting review findings."""

from __future__ import annotations

from ...domain.decisions import accept_findings, record_verdict
from ...domain.enums import ArtifactKind, FindingStatus, Verdict
from ..errors import FlowError
from ..ports import Clock, EventLog, TaskRepository, VersionControl


class Decide:
    def __init__(self, repo: TaskRepository, vcs: VersionControl, events: EventLog, clock: Clock):
        self._repo, self._vcs, self._events, self._clock = repo, vcs, events, clock

    def _developer(self) -> str:
        return self._vcs.user_name() or "unknown"

    def verdict(self, card: str, verdict: str, reason: str, via: str) -> None:
        if not Verdict.has(verdict):
            raise FlowError(f"verdict must be one of: {', '.join(Verdict.values())}")
        task = self._repo.load(card)
        doc = task.doc(ArtifactKind.SIGNOFF)
        if doc is None:
            raise FlowError(f"{card} has no signoff yet; run: orch run {card}")
        if doc.is_approved:
            raise FlowError(
                f'the signoff is already approved; send it back first: orch reject {card} signoff --reason "..."'
            )
        now, developer = self._clock.now(), self._developer()
        self._repo.write(
            card,
            self._repo.target_file(card, "signoff"),
            record_verdict(self._repo.read(card, "signoff"), verdict, developer, now[:10], reason),
        )
        self._repo.update_frontmatter(card, "signoff", {"verdict": verdict})
        self._events.append(
            card,
            {
                "ts": now,
                "type": "verdict",
                "artifact": "signoff",
                "verdict": verdict,
                "proposed": doc.get("verdict"),
                "actor": developer,
                "via": via,
            },
        )

    def fix(self, card: str, ids: list[str], reason: str, control) -> list[str]:
        """A developer sends findings to the build, minor and nit included; fix rounds start over for them."""
        findings = self._repo.load(card).findings()
        not_open = [f for f in ids if f not in findings or findings[f].status != FindingStatus.OPEN.value]
        if not_open:
            raise FlowError(f"not open in the review of {card}: {', '.join(not_open)}")
        self._events.append(
            card,
            {
                "ts": self._clock.now(),
                "type": "fix_requested",
                "findings": ids,
                "note": reason,
                "actor": self._developer(),
            },
        )
        control.retry(card, self._developer())
        return ids

    def accept(self, card: str, ids: list[str], reason: str, via: str) -> list[str]:
        task = self._repo.load(card)
        findings = task.findings()
        missing = [f for f in ids if f not in findings]
        if missing:
            raise FlowError(f"not in the review of {card}: {', '.join(missing)}")
        closed = [f for f in ids if findings[f].status != FindingStatus.OPEN.value]
        if closed:
            raise FlowError(f"not open: {', '.join(closed)}")
        now, developer = self._clock.now(), self._developer()
        try:
            text = accept_findings(self._repo.read(card, "review"), ids, developer, now[:10], reason)
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._repo.write(card, self._repo.target_file(card, "review"), text)
        for fid in ids:
            self._events.append(
                card,
                {
                    "ts": now,
                    "type": "finding_accepted",
                    "artifact": "review",
                    "finding": fid,
                    "actor": developer,
                    "via": via,
                },
            )
        return ids
