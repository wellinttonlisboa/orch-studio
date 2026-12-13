"""Telemetry: skill run events, the metrics index and the report."""

from __future__ import annotations

from ..ports import (
    Clock,
    EvalStore,
    EventLog,
    IndexSnapshot,
    MetricsStore,
    SnapshotStore,
    TaskRepository,
    VersionControl,
)


class RecordSkillRun:
    def __init__(
        self, repo: TaskRepository, events: EventLog, snapshots: SnapshotStore, clock: Clock, released_versions=None
    ):
        self._repo, self._events, self._snapshots, self._clock = repo, events, snapshots, clock
        self._released = released_versions or (lambda: {})

    def execute(
        self,
        card: str,
        skill: str,
        phase: str,
        version: str | None = None,
        artifact: str | None = None,
        step: str | None = None,
        outcome: str | None = None,
        note: str | None = None,
        tokens_in: int | None = None,
        tokens_out: int | None = None,
        cost: float | None = None,
    ) -> None:
        self._repo.load(card)
        version = version or self._released().get(skill)
        event = {
            "ts": self._clock.now(),
            "type": "skill",
            "skill": skill,
            "skill_version": version,
            "phase": phase,
            "artifact": artifact,
            "step": step,
            "outcome": outcome,
            "note": note,
            "tokens_in": tokens_in,
            "tokens_out": tokens_out,
            "cost": cost,
        }
        self._events.append(card, {k: v for k, v in event.items() if v not in (None, "")})
        if phase == "end" and artifact:
            # Snapshot of what the skill produced, used later to measure human edits before approval.
            self._snapshots.save(card, artifact, self._repo.read(card, artifact))


class RebuildIndex:
    def __init__(
        self,
        repo: TaskRepository,
        events: EventLog,
        vcs: VersionControl,
        evals: EvalStore,
        store: MetricsStore,
        journal=None,
        skills=None,
        sprints=None,
        team=None,
    ):
        self._repo, self._events, self._vcs, self._evals, self._store = repo, events, vcs, evals, store
        self._journal, self._skills, self._sprints, self._team = journal, skills, sprints, team

    def execute(self) -> int:
        tasks = [self._repo.load(c) for c in self._repo.cards()]
        commits = {}
        for t in tasks:
            commits[t.card] = self._vcs.commits([t.card], self._repo.repo_root(t.card))
        self._store.rebuild(
            IndexSnapshot(
                tasks=tasks,
                events={t.card: self._events.read(t.card) for t in tasks},
                commits=commits,
                evals=self._evals.all(),
                workflows={t.card: self._journal.read(t.card) for t in tasks} if self._journal else {},
                skills={"history": self._skills.history(), "statuses": self._skills.statuses()} if self._skills else {},
                sprints=self._sprints.load() if self._sprints else [],
                team=self._team.load() if self._team else {},
            )
        )
        return len(tasks)


class BuildReport:
    def __init__(self, rebuild: RebuildIndex, store: MetricsStore):
        self._rebuild, self._store = rebuild, store

    def execute(self, task_id: str | None, reindex: bool = True) -> dict:
        if reindex:
            self._rebuild.execute()
        return self._store.report(task_id)
