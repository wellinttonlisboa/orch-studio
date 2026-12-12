"""orch doctor as a gate: every run is kept in this terminal's database, and while the latest run of this machine or of
this repository has a pending item (a required check that failed), or no run covers this version of orch, the
developer's git user or Python, orch runs no command. The way out is orch doctor (and orch doctor --fix, which solves what
it can: by itself when it is safe, after a confirmation when it suggests something, such as the first sprint).
"""

from __future__ import annotations

import sys
from collections.abc import Callable
from pathlib import Path

from ...domain.health import WORK_CHECKS, Check, pending, warnings


class Health:
    def __init__(self, container, db, version: str):
        self._c, self._db, self._version = container, db, version

    # --------------------------------------------------------------- state
    def _machine_fingerprint(self) -> str:
        """A new orch or a new Python asks for a new check. The git user is checked live by the gate instead: the
        developer follows git, so changing it needs no new check, only an e-mail and a name."""
        return f"{self._version}|{'.'.join(map(str, sys.version_info[:2]))}"

    def _repo_fingerprint(self) -> str:
        return f"{self._version}|{self._root()}"

    def _root(self) -> str:
        return str(Path(self._c.config.root).resolve())

    def _in_repo(self) -> bool:
        return self._c.config.orch_dir.is_dir()

    def status(self) -> dict:
        """What the gate sees: the latest runs and, when orch must not run, why and what is pending."""
        machine = self._db.latest("machine")
        repo = self._db.latest("repo", self._root()) if self._in_repo() else None
        reasons: list[str] = []
        items: list[dict] = []
        if machine is None or (repo is None and self._in_repo()):
            reasons.append("never")
        elif machine["fingerprint"] != self._machine_fingerprint() or (
            repo is not None and repo["fingerprint"] != self._repo_fingerprint()
        ):
            reasons.append("stale")
        for run in (machine, repo):
            if run:
                items += [{**ch, "scope": run["scope"]} for ch in run["checks"] if not ch["ok"] and ch["required"]]
        if not any(i["key"] == "git-user" for i in items):
            vcs = self._c.vcs
            missing = [
                k for k, v in (("user.name", vcs.user_name()), ("user.email", vcs.user_email())) if not v.strip()
            ]
            if missing:
                items.append(
                    {
                        "key": "git-user",
                        "name": "git user",
                        "ok": False,
                        "required": True,
                        "scope": "machine",
                        "detail": f"{', '.join(missing)} not set",
                        "how": "manual",
                        "fix": " && ".join(f'git config --global {k} "..."' for k in missing),
                        "fixed": "",
                    }
                )
        if items:
            reasons.append("pending")
        checked = max((r["ts"] for r in (machine, repo) if r), default="")
        warns = [
            {**ch, "scope": r["scope"]}
            for r in (machine, repo)
            if r
            for ch in r["checks"]
            if not ch["ok"] and not ch["required"]
        ]
        return {
            "ok": not reasons,
            "reasons": reasons,
            "pending": items,
            "warnings": warns,
            "checked": checked,
            "version": self._version,
        }

    def blocked(self) -> dict | None:
        status = self.status()
        return None if status["ok"] else status

    def blocks_work(self) -> dict | None:
        """What stops a new card or a new session: anything that stops orch, and the checks of WORK_CHECKS (the
        project's context for the agents), which do not stop the rest."""
        status = self.status()
        work = [w for w in status["warnings"] if w["key"] in WORK_CHECKS]
        if status["ok"] and not work:
            return None
        return {
            **status,
            "ok": False,
            "reasons": [*status["reasons"], *(["work"] if work else [])],
            "pending": [*status["pending"], *work],
        }

    # --------------------------------------------------------------- doctor
    def check(
        self, fix: bool = False, confirm: Callable[[str], bool] = lambda question: False, only: set[str] | None = None
    ) -> dict:
        """Runs every check, fixes what it may (only: just these keys), runs the checks again and keeps both
        scopes in the database."""
        from ...infrastructure.doctor import FIXES, run_doctor

        checks = run_doctor(self._c)
        notes: dict[str, str] = {}
        if fix:
            done: dict = {}
            for ch in checks:
                fixer = FIXES.get(ch.key)
                if ch.ok or fixer is None or ch.how not in ("auto", "partial") or (only and ch.key not in only):
                    continue
                if fixer in done:
                    notes[ch.key] = done[fixer]
                    continue
                try:
                    note = fixer(self._c, confirm)
                except Exception as error:  # a fix that fails leaves the item pending, with the reason
                    note = f"failed: {error}"
                if note:
                    notes[ch.key] = done[fixer] = note
            if notes:
                self._c.__dict__.pop("model_settings", None)
                checks = run_doctor(self._c)
        checks = [ch.with_fix(notes[ch.key]) if ch.key in notes else ch for ch in checks]
        self._save(checks)
        return self.report(checks)

    def report(self, checks: list[Check]) -> dict:
        return {
            "checks": [ch.to_dict() for ch in checks],
            "pending": [ch.to_dict() for ch in pending(checks)],
            "warnings": [ch.to_dict() for ch in warnings(checks)],
            "ok": not pending(checks),
            "version": self._version,
        }

    def _save(self, checks: list[Check]) -> None:
        me = self._c.resolve_identity().current()
        now = self._c.clock.now()
        for scope in ("machine", "repo"):
            mine = [ch for ch in checks if ch.scope == scope]
            if scope == "repo" and not self._in_repo():
                continue
            self._db.save_run(
                {
                    "ts": now,
                    "scope": scope,
                    "root": self._root() if scope == "repo" else "",
                    "version": self._version,
                    "fingerprint": self._machine_fingerprint() if scope == "machine" else self._repo_fingerprint(),
                    "user": me.user,
                    "client": me.client,
                    "blocking": len(pending(mine)),
                    "warnings": len(warnings(mine)),
                    "fixed": sum(1 for ch in mine if ch.fixed and not ch.fixed.startswith("failed")),
                },
                [ch.to_dict() for ch in mine],
            )
