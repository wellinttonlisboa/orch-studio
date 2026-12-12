"""Team policies loaded from configuration. Pure values with behavior; no I/O."""
from __future__ import annotations

from dataclasses import dataclass, field

from .testing import TestPolicy


@dataclass(frozen=True)
class ApprovalPolicy:
    approvers: tuple[str, ...] = ()
    bot_users: tuple[str, ...] = ("claude", "bot", "gitlab-ci", "project_bot")

    def is_bot(self, name) -> bool:
        n = str(name or "").lower()
        return any(b.lower() in n for b in self.bot_users if b)

    def is_approver(self, *names) -> bool:
        if not self.approvers:
            return True
        allowed = {a.lower() for a in self.approvers}
        return any(str(n or "").lower() in allowed for n in names)

    def can_approve(self, *names) -> bool:
        return not any(self.is_bot(n) for n in names) and self.is_approver(*names)


@dataclass(frozen=True)
class FlowPolicy:
    max_build_attempts: int = 3
    max_plan_steps: int = 8          # more steps than this in plan.md: the lint suggests splitting the card
    postmortem_days: int = 5
    approval: ApprovalPolicy = field(default_factory=ApprovalPolicy)
    test: TestPolicy = field(default_factory=TestPolicy)

