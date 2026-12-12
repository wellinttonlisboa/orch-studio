"""A chat with an agent outside the flow of skills, still traced.

Two uses: adjusting what the build left for a task before the developer commits it (the session belongs to the card and
the task, and the card's commit gate stays where it was), and a change that needs no card at all (the developer commits it
from the session, as #SESSION-n). Every turn is kept in the session; the agent never commits."""

from __future__ import annotations

from ...domain import vocabulary as voc
from ..errors import FlowError
from ..ports import AgentRequest, AgentRunner, Clock, EventLog, TaskRepository, VersionControl
from .orchestration import work_changes


def _number(value, cast=float):
    try:
        return cast(value or 0)
    except (TypeError, ValueError):
        return cast(0)


class SessionChat:
    def __init__(
        self,
        store,
        agent: AgentRunner,
        repo: TaskRepository,
        vcs: VersionControl,
        events: EventLog,
        clock: Clock,
        root,
        turn_items,
        model: str = "",
    ):
        self._store, self._agent, self._repo, self._vcs = store, agent, repo, vcs
        self._events, self._clock, self._root, self._turn_items, self._model = events, clock, root, turn_items, model

    # ------------------------------------------------------------------ lifecycle
    def open(self, title: str, developer: str, card: str | None = None, task: str | None = None) -> str:
        if card:
            loaded = self._repo.load(card)
            if task and task not in loaded.steps():
                raise FlowError(f"{task} is not a task of {card}")
        title = " ".join((title or "").split()) or (f"Ajuste de {task or card}" if card else "Sessão")
        session = self._store.create(title[:120], developer, self._clock.now(), card, task)
        if card:
            self._events.append(
                card,
                {
                    "ts": self._clock.now(),
                    "type": "session_opened",
                    "session": session,
                    "step": task,
                    "title": title,
                    "by": developer,
                },
            )
        return session

    def close(self, session: str, developer: str) -> None:
        self._store.update(session, status="closed")
        self._store.append(
            session, [{"ts": self._clock.now(), "role": "developer", "event": "closed", "by": developer}]
        )

    # ------------------------------------------------------------------ one turn
    def say(self, session: str, text: str, developer: str) -> dict:
        text = (text or "").strip()
        if not text:
            raise FlowError("what should the agent do? say it in a message")
        meta = self._store.meta(session)
        if meta.get("status") == "closed":
            raise FlowError(f"{session} is closed; open a new session")
        self._store.append(
            session, [{"ts": self._clock.now(), "role": "developer", "event": "message", "text": text, "by": developer}]
        )
        resume = str(meta.get("agent_session") or "")
        prompt = text if resume else self._first_prompt(meta, text)
        result = self._agent.run(
            AgentRequest(
                card=session,
                skill="session",
                prompt=prompt,
                cwd=self._root,
                step=meta.get("task") or None,
                model=self._model,
                resume=resume or None,
            )
        )
        items = [{**i, "role": "agent"} for i in self._turn_items(session)]
        self._store.append(
            session,
            items
            + [
                {
                    "ts": self._clock.now(),
                    "role": "agent",
                    "event": "turn_end",
                    "ok": result.ok,
                    "cost": result.cost,
                    "tokens_in": result.tokens_in,
                    "tokens_out": result.tokens_out,
                    "error": "" if result.ok else result.output[-600:],
                }
            ],
        )
        meta = self._store.update(
            session,
            agent_session=result.session_id or resume,
            turns=_number(meta.get("turns"), int) + 1,
            cost=round(_number(meta.get("cost")) + float(result.cost or 0), 4),
            tokens_in=_number(meta.get("tokens_in"), int) + int(result.tokens_in or 0),
            tokens_out=_number(meta.get("tokens_out"), int) + int(result.tokens_out or 0),
        )
        if meta.get("card"):
            self._events.append(
                meta["card"],
                {
                    "ts": self._clock.now(),
                    "type": "session_turn",
                    "session": session,
                    "step": meta.get("task") or None,
                    "ok": result.ok,
                    "cost": result.cost,
                    "by": developer,
                },
            )
        return meta

    def _first_prompt(self, meta: dict, text: str) -> str:
        changed = work_changes(self._vcs.uncommitted())
        files = "\n".join(f"- {p}" for p in changed[:40]) or "- nenhum"
        if meta.get("card"):
            card, task = meta["card"], meta.get("task") or ""
            step = self._repo.load(card).steps().get(task) if task else None
            what = f"{task}: {' '.join(str(step.title).split())}" if step else (task or "o card")
            verify = (
                f"Numa task, termine com `orch verify {card} {task} -- <comando de teste>` saindo 0."
                if task
                else "Rode os testes afetados."
            )
            return voc.SESSION_CARD_PROMPT.format(
                session=meta["id"], card=card, what=what, files=files, verify=verify, request=text
            )
        return voc.SESSION_PROMPT.format(session=meta["id"], title=meta.get("title") or "", files=files, request=text)

    # ------------------------------------------------------------------ commit (sessions without a card)
    def commit(self, session: str, developer: str, message: str) -> str:
        meta = self._store.meta(session)
        if meta.get("card"):
            raise FlowError(
                f"{session} adjusts {meta['card']}: commit it at the card's commit gate (orch commit {meta['card']})"
            )
        if not work_changes(self._vcs.uncommitted()):
            raise FlowError("nothing changed to commit")
        text = " ".join((message or "").split()) or str(meta.get("title") or "")
        if not text.startswith(f"#{session}"):
            text = f"#{session}: {text}"
        try:
            sha = self._vcs.commit_all(text)
        except RuntimeError as error:
            raise FlowError(f"git refused the commit: {error}") from error
        self.record_commit(session, sha, text, developer)
        return sha

    def record_commit(self, session: str, sha: str, message: str, developer: str) -> None:
        """A commit of this session, made here or from the Git panel (its message cites #SESSION-n)."""
        meta = self._store.meta(session)
        commits = [c for c in str(meta.get("commits") or "").split(",") if c]
        if sha in commits:
            return
        self._store.update(session, commits=",".join(commits + [sha]))
        self._store.append(
            session,
            [
                {
                    "ts": self._clock.now(),
                    "role": "developer",
                    "event": "commit",
                    "sha": sha,
                    "message": message,
                    "by": developer,
                }
            ],
        )

    # ------------------------------------------------------------------ reading
    def view(self, session: str) -> dict:
        meta = self._store.meta(session)
        return {
            **meta,
            "cost": _number(meta.get("cost")),
            "tokens_in": _number(meta.get("tokens_in"), int),
            "tokens_out": _number(meta.get("tokens_out"), int),
            "turns": _number(meta.get("turns"), int),
            "commits": [c for c in str(meta.get("commits") or "").split(",") if c],
            "chat": self._store.chat(session),
            "changed": work_changes(self._vcs.uncommitted()),
        }

    def all(self) -> list[dict]:
        return [
            {
                **m,
                "cost": _number(m.get("cost")),
                "turns": _number(m.get("turns"), int),
                "commits": [c for c in str(m.get("commits") or "").split(",") if c],
            }
            for m in self._store.all()
        ]
