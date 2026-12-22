"""Read models for Orch Studio (the browser app of orch serve): the board, one card with its whole journey.

Plain dictionaries, ready to be JSON: the web app keeps its own domain model and maps from these.
"""

from __future__ import annotations

import re

from ...domain.enums import ArtifactKind as A
from ...domain.flows import DOCUMENTS
from ...domain.sprints import card_sprint

# The journey the developer sees, in order. Each phase says which artifacts belong to it.
PHASES = (
    ("specify", "Refinamento", (A.FEATURE, A.BUG)),
    ("analysis", "Análise técnica", (A.ANALYSIS,)),
    ("test-design", "Plano de testes", (A.TEST_DESIGN,)),
    ("tasks", "Plano de desenvolvimento", (A.TASKS,)),
    ("prompts", "Prompts", ()),
    ("implement", "Implementação", ()),
    ("review", "Code review e testes", (A.REVIEW, A.TEST_REPORT)),
    ("verdict", "Veredito", (A.SIGNOFF,)),
    ("homolog", "Homologação", ()),
    ("production", "Produção", (A.RELEASE, A.POSTMORTEM)),
)
PHASE_INDEX = {key: i for i, (key, _, _) in enumerate(PHASES)}
STAGE_PHASE = {
    "specify": "specify",
    "triage": "specify",
    "plan": "analysis",
    "test-design": "test-design",
    "tasks": "tasks",
    "prompt": "prompts",
    "test-report": "review",
    "implement": "implement",
    "review": "review",
    "signoff": "verdict",
    "postmortem": "production",
    "done": "production",
}


def phase_of(task, gate: str | None) -> str:
    stage = task.stage()
    if stage == "release":
        return "homolog" if gate in ("homolog", "validation") or task.rollout.released() is None else "production"
    return STAGE_PHASE.get(stage, "specify")


def words(text: str) -> int:
    return len(re.findall(r"\w+", re.sub(r"<!--.*?-->", " ", text or "", flags=re.S)))


class StudioQueries:
    def __init__(
        self,
        repo,
        describe_gate,
        workflow_status,
        questions,
        rollout,
        events,
        journal,
        projection=None,
        projection_rebuild=None,
    ):
        self._repo, self._gate, self._status = repo, describe_gate, workflow_status
        self._questions, self._rollout, self._events, self._journal = questions, rollout, events, journal
        self._projection = projection
        self._projection_rebuild = projection_rebuild

    # ---------------------------------------------------------------- board
    def board(self) -> list[dict]:
        if self._projection is not None and self._projection_rebuild is not None:
            try:
                self._projection_rebuild()
                return self._projection.list_board()
            except Exception:
                pass
        out = []
        for card in self._repo.cards():
            try:
                out.append(self.summary(card))
            except Exception as error:  # one broken card never hides the others
                out.append(
                    {
                        "id": card,
                        "title": card,
                        "error": str(error),
                        "situation": "blocked",
                        "phase": "specify",
                        "phaseIndex": 0,
                    }
                )
        return out

    def summary(self, card: str) -> dict:
        task = self._repo.load(card)
        gate = self._gate.execute(card)
        status = self._status.execute(card)
        phase = phase_of(task, gate.gate)
        entry = task.entry
        if status.status == "running":
            situation = "agent"
        elif gate.status == "done":
            situation = "done"
        elif gate.status == "blocked" or status.status == "blocked":
            situation = "blocked"
        elif gate.status == "gate":
            situation = "you"
        else:
            situation = "ready"  # the engine can go on: orch run
        events = self._events.read(card)
        owner = self._owner_email(entry, events)
        return {
            "id": card,
            "dir": self._dir(card),
            "title": (entry.get("title") if entry else None) or self._title(entry) or card,
            "type": task.type.value,
            "size": task.size,
            "stage": task.stage(),
            "phase": phase,
            "phaseIndex": PHASE_INDEX[phase],
            "situation": situation,
            "gate": {
                "name": gate.gate,
                "choice": gate.choice,
                "reason": gate.reason,
                "command": gate.command,
                "waiting": [{"target": t, "what": w} for t, w in (gate.waiting or [])],
                "openQuestions": gate.open_questions,
                "proposedVerdict": gate.proposed_verdict,
            }
            if gate.status == "gate"
            else None,
            # a new run supersedes the reason the last one stopped: while agents work, nothing is blocked
            # the gate says why; a run that stopped on its own (retries used up, the Claude limit) says it in its message
            "blocked": (gate.reason if gate.status == "blocked" else status.message or None)
            if situation == "blocked"
            else None,
            # what the last failed activity said (the Claude limit shows up here): the bell names it as the card page does
            "blockedDetail": next(
                (
                    str(a.get("error") or "")[:300]
                    for a in reversed(status.activities)
                    if a.get("ok") is False and a.get("error")
                ),
                None,
            )
            if situation == "blocked"
            else None,
            "cost": round(status.cost, 4),
            "tokens": {
                "in": status.tokens_in,
                "out": status.tokens_out,
                "cacheRead": status.cache_read,
                "cacheWrite": status.cache_write,
            },
            "runningBy": status.running_by,
            "updatedAt": self._updated(card),
            "owner": owner,
            "facts": self._facts(card, task, status, events),
        }

    @staticmethod
    def _owner_email(entry, events: list[dict]) -> str:
        from ...infrastructure.card_owner import owner_from_events, read_entry_owner

        return read_entry_owner(entry) or owner_from_events(events)

    def _dir(self, card: str) -> str:
        """The card's folder relative to the repository (specs/<card>), for links to files and the editor."""
        path = self._repo.file_path(card, "")
        try:
            return path.relative_to(self._repo.repo_root(card)).as_posix().rstrip("/")
        except Exception:
            return f"specs/{card}"

    def _facts(self, card: str, task, status, events: list[dict]) -> dict:
        """The numbers a board tile and its details show, so the board needs no second request per card."""
        steps = list(task.steps().values())
        current = next((s for s in steps if not s.done), None)
        specs, latest = task.test_case_specs(), task.latest_run_results()
        questions = self._questions.execute(card, include_answered=True)
        entry = task.entry
        owner_email = self._owner_email(entry, events)
        legacy_created_by = next((str(e.get("actor")) for e in events if e.get("actor")), "")
        try:
            r = self._rollout.status(card)
            validation = {
                "done": sum(i["state"] == "ok" for i in r.items),
                "total": len(r.items),
                "failed": sum(i["state"] == "failed" for i in r.items),
            }
            homolog = (r.homolog or {}).get("version")
            production = (r.production or {}).get("version")
            flag = (r.production or r.homolog or {}).get("flag") or None
        except Exception:
            validation, homolog, production, flag = {"done": 0, "total": 0, "failed": 0}, None, None, None
        models = sorted({str(a.get("model")) for a in status.activities if a.get("model")})
        return {
            "criteria": len(task.acceptance_criteria()),
            "tests": {
                "total": len(specs),
                "passed": sum(latest.get(t, (None,))[0] == "passed" for t in specs),
                "failed": sum(latest.get(t, (None,))[0] == "failed" for t in specs),
                "levels": self._test_levels(specs, latest),
            },
            "findingsOpen": sum(f.status == "open" for f in task.findings().values()),
            "questions": {"total": len(questions), "open": sum(q.question.status == "open" for q in questions)},
            "task": {"id": current.id, "index": steps.index(current) + 1, "total": len(steps)} if current else None,
            "tasksDone": sum(s.done for s in steps),
            "tasksTotal": len(steps),
            "activities": len(status.activities),
            "models": models,
            "createdAt": str(entry.get("created_at") or "") if entry else (events[0].get("ts") if events else ""),
            "createdBy": owner_email or legacy_created_by,
            "sprint": card_sprint(events),
            "validation": validation,
            "homolog": homolog,
            "production": production,
            "flag": flag,
            "size": self._size_decision(task, status, events),
            "refined": any(a.get("ok") and a.get("skill") in ("specify", "triage") for a in status.activities),
        }

    @staticmethod
    def _size_decision(task, status, events) -> dict:
        """Who set the card's size, when and why. Empty size: nobody yet (the flow uses medium until refinement)."""
        entry = task.entry or {}
        raw = str(entry.get("size") or "").strip()
        reason = str(entry.get("size_reason") or "").strip()
        if not raw:
            return {"set": False, "by": None, "who": "", "at": "", "reason": ""}
        if reason.lower().startswith("escolhido pel"):
            created = next((e for e in events if e.get("type") == "create"), {})
            return {
                "set": True,
                "by": "developer",
                "who": str(created.get("actor") or ""),
                "at": str(created.get("ts") or ""),
                "reason": reason,
            }
        skill = "triage" if task.type.value != "feature" else "specify"
        done = [a for a in status.activities if a.get("ok") and a.get("skill") == skill]
        if not done:  # written in the document by hand, before any agent ran
            return {"set": True, "by": "document", "who": "", "at": "", "reason": reason}
        last = done[-1]
        return {
            "set": True,
            "by": "agent",
            "who": skill,
            "at": str(last.get("ts") or ""),
            "reason": reason,
            "model": str(last.get("model") or ""),
        }

    @staticmethod
    def _title(entry) -> str | None:
        if not entry:
            return None
        for line in (entry.body or "").splitlines():
            if line.startswith("# "):
                return re.sub(r"^#\s+(\S+:\s*)?", "", line).strip()
        return None

    def _updated(self, card: str) -> str | None:
        events = self._events.read(card)
        return events[-1].get("ts") if events else None

    # ---------------------------------------------------------------- one card
    def card(self, card: str) -> dict:
        task = self._repo.load(card)
        out = self.summary(card)
        out["phases"] = self._phases(task, out)
        out["documents"] = [self._document(kind.value, doc) for kind, doc in task.documents.items()]
        out["prompts"] = [self._document(pid, doc) for pid, doc in sorted(task.prompts.items())]
        out["criteria"] = [
            {"id": cid, "text": self._clean(item.line, cid)} for cid, item in task.acceptance_criteria().items()
        ]
        out["tasks"] = [
            {
                "id": s.id,
                "title": s.title,
                "status": s.status,
                "dependsOn": list(s.depends_on),
                "criteria": list(s.criteria),
                "tests": list(s.tests),
                "prompt": str(task.prompt_for(s.id).get("id")) if task.prompt_for(s.id) else None,
                "evidence": s.id in task.passing_evidence,
            }
            for s in task.steps().values()
        ]
        latest = task.latest_run_results()
        out["tests"] = [
            {
                "id": tid,
                "criteria": list(spec.criteria),
                "level": spec.level,
                "scenario": spec.scenario,
                "automated": spec.automated,
                "result": latest.get(tid, (None,))[0],
                "suite": latest.get(tid, (None, None))[1],
            }
            for tid, spec in task.test_case_specs().items()
        ]
        out["findings"] = [
            {
                "id": f.id,
                "severity": f.severity,
                "status": f.status,
                "task": f.step,
                "kind": "config" if "[config]" in f.line else "env" if "[env]" in f.line else "code",
                "text": self._clean(f.line, f.id),
            }
            for f in task.findings().values()
        ]
        out["questions"] = [p.to_dict() for p in self._questions.execute(card, include_answered=True)]
        r = self._rollout.status(card)
        out["rollout"] = {"homolog": r.homolog, "production": r.production, "items": r.items, "missing": r.missing}
        status = self._status.execute(card)
        out["workflow"] = {
            "status": status.status,
            "message": status.message,
            "runs": status.runs,
            "tokensIn": status.tokens_in,
            "tokensOut": status.tokens_out,
            "activities": [
                {
                    k: e.get(k)
                    for k in (
                        "ts",
                        "key",
                        "kind",
                        "skill",
                        "step",
                        "ok",
                        "attempt",
                        "cost",
                        "model",
                        "error",
                        "started_at",
                    )
                }
                for e in status.activities[-60:]
            ],
        }
        out["timeline"] = [
            {k: e.get(k) for k in ("ts", "type", "artifact", "skill", "actor", "note", "via", "outcome")}
            for e in self._events.read(card)[-80:]
        ]
        signoff = task.doc(A.SIGNOFF)
        out["verdict"] = signoff.get("verdict") if signoff else None
        return out

    @staticmethod
    def _test_levels(specs: dict, latest: dict) -> dict:
        """Tests per level (unit, integration, e2e, contract, manual): how many are planned and how many pass."""
        levels: dict[str, dict] = {}
        for tid, spec in specs.items():
            level = (spec.level or "").strip().lower() or "other"
            if not spec.automated:
                level = "manual"
            entry = levels.setdefault(level, {"total": 0, "passed": 0, "failed": 0})
            entry["total"] += 1
            result = latest.get(tid, (None,))[0]
            if result in ("passed", "failed"):
                entry[result] += 1
        return levels

    @staticmethod
    def _clean(line: str, ident: str) -> str:
        text = re.sub(r"^\s*[-*|]?\s*(\*\*)?" + re.escape(ident) + r"(\*\*)?\s*[:.|-]?\s*", "", line or "")
        text = re.sub(r"\[(open|fixed|accepted|config|env|blocker|major|minor|nit)\]\s*", "", text)
        return text.strip(" |")

    def _document(self, name: str, doc) -> dict:
        return {
            "name": name,
            "file": DOCUMENTS.get(A(name), name) if name in A.values() else doc.name,
            "status": doc.get("status"),
            "approvedBy": doc.get("approved_by"),
            "approvedAt": doc.get("approved_at"),
            "skill": doc.get("skill"),
            "words": words(doc.body),
            "body": doc.body,
            "frontmatter": {k: v for k, v in (doc.frontmatter or {}).items() if isinstance(v, (str, int, float))},
        }

    def _phases(self, task, summary: dict) -> list[dict]:
        current = summary["phaseIndex"]
        done_all = summary["situation"] == "done"
        gate = (summary.get("gate") or {}).get("name")
        together = {"analysis", "test-design", "tasks"} if gate == "plan" else set()  # one gate, three documents
        out = []
        for i, (key, label, kinds) in enumerate(PHASES):
            skipped = bool(kinds) and all(k not in task.flow or task.skipped(k) for k in kinds)
            if key == "prompts":
                skipped = not task.needs_prompts
            state = "done" if done_all or i < current else "current" if i == current or key in together else "next"
            out.append({"key": key, "label": label, "state": "skipped" if skipped and state != "current" else state})
        return out
