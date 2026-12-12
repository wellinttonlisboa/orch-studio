"""Skill versions under process control: status, the CI check and releases made by developers."""
from __future__ import annotations

from ...domain.policies import ApprovalPolicy
from ...domain.skills import SkillRelease, SkillStatus, next_release, status_of
from ..errors import FlowError
from ..ports import Clock, VersionControl


class SkillVersions:
    """Read side: status of every skill and the version currently released for each one."""

    def __init__(self, catalog, registry):
        self._catalog, self._registry = catalog, registry

    def statuses(self) -> list[SkillStatus]:
        registered = self._registry.load()
        names = sorted(set(self._catalog.names()) | set(registered))
        return [status_of(self._catalog.files(n), registered.get(n), n) for n in names]

    def released(self) -> dict[str, str]:
        return {n: s.current.version for n, s in self._registry.load().items() if s.current}

    def released_versions(self) -> dict[str, set[str]]:
        return {n: s.versions() for n, s in self._registry.load().items()}

    def history(self) -> dict:
        return self._registry.load()

    def check(self) -> list[str]:
        problems = []
        for s in self.statuses():
            if s.ok:
                continue
            hint = {
                "changed": f"instructions changed after {s.released_version}; release it: "
                           f"orch skills release {s.name} --note \"...\" (or every changed skill: orch skills release)",
                "version_mismatch": f"version {s.disk_version} on disk but {s.released_version} released; "
                                    f"versions change only through orch skills release",
                "unregistered": f"new skill never released: orch skills release {s.name} --note \"...\"",
                "missing": f"released as {s.released_version} but the folder is gone",
            }[s.state.value]
            problems.append(f"ERROR  skills/{s.name}: {hint}")
        return problems


class ReleaseSkill:
    """A developer releases a new version of a skill: version in SKILL.md, changelog and registry, all together."""

    def __init__(self, catalog, registry, vcs: VersionControl, clock: Clock, policy: ApprovalPolicy):
        self._catalog, self._registry, self._vcs, self._clock, self._policy = catalog, registry, vcs, clock, policy

    def execute(self, name: str, bump: str, note: str, agent_session: bool) -> SkillRelease:
        if agent_session:
            raise FlowError("agents do not release skills: this session runs an agent (ORCH_AGENT or Claude Code); "
                            "release in your own terminal")
        who = self._vcs.user_name()
        if not self._policy.can_approve(who, self._vcs.user_email()):
            raise FlowError(f"'{who}' cannot release skills (bot or not in the approvers list)")
        files = self._catalog.files(name)
        if files is None:
            raise FlowError(f"skill {name} not found")
        try:
            release = next_release(files, self._registry.load().get(name), bump, note, self._clock.now(), who,
                                   self._vcs.head())
        except ValueError as error:
            raise FlowError(str(error)) from error
        self._catalog.set_version(name, release.version)
        self._catalog.add_changelog(name, release)
        self._registry.save(name, release)
        return release

    def pending(self) -> list[str]:
        """The skills a release would take: changed since their last release, or new and never released."""
        statuses = SkillVersions(self._catalog, self._registry).statuses()
        return [s.name for s in statuses if s.state.value in ("changed", "unregistered")]

    def execute_all(self, bump: str, note: str, agent_session: bool) -> list[tuple[str, SkillRelease]]:
        """One release for every pending skill, with the same bump and note: a change that touches many skills
        (a word replaced in all of them) is one decision of the developer, not one per skill."""
        names = self.pending()
        if not names:
            raise FlowError("nothing to release: every skill change is already released")
        return [(name, self.execute(name, bump, note, agent_session)) for name in names]
