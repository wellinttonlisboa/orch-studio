"""Adapters of the orchestrator: workflow journal, lease lock, coding agent, notifications."""

from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

from ..application.ports import AgentRequest, AgentResult
from ..domain import card_layout as layout
from .filesystem import stamped

TRANSIENT = re.compile(r"(?i)rate.?limit|overloaded|timed? ?out|429|503|ECONNRESET|temporar")


class JsonlWorkflowJournal:
    """specs/<card>/.state/workflow.jsonl: one event per line, numbered, append-only."""

    FILE = layout.JOURNAL

    def __init__(self, repo, clock, stamp=None):
        self._repo, self._clock, self._stamp = repo, clock, stamp
        self._mutex = threading.Lock()

    def _path(self, card: str) -> Path:
        return self._repo.file_path(card, self.FILE)

    def append(self, card: str, event: dict) -> dict:
        with self._mutex:
            path = self._path(card)
            path.parent.mkdir(parents=True, exist_ok=True)
            seq = len(self.read(card)) + 1
            record = stamped(
                {
                    "seq": seq,
                    "ts": self._clock.now(),
                    **{k: v for k, v in event.items() if v not in (None, "", [], 0) or k in ("ok", "cost")},
                },
                self._stamp,
            )
            with path.open("a", encoding="utf-8") as handle:
                handle.write(json.dumps(record, ensure_ascii=False) + "\n")
            return record

    def read(self, card: str) -> list[dict]:
        path = self._path(card)
        if not path.exists():
            return []
        out = []
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                try:
                    out.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
        return out


class FileWorkflowLock:
    """A lease: specs/<card>/.state/workflow.lock holds the owner and when the lease expires. Created atomically."""

    FILE = layout.LOCK

    def __init__(self, repo):
        self._repo = repo

    def _path(self, card: str) -> Path:
        return self._repo.file_path(card, self.FILE)

    def holder(self, card: str) -> dict | None:
        path = self._path(card)
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        return data if float(data.get("expires", 0)) > time.time() else None

    def acquire(self, card: str, owner: str, lease_seconds: int) -> bool:
        path = self._path(card)
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and self.holder(card) is None:
            path.unlink(missing_ok=True)  # expired lease of a run that died
        try:
            fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            return False
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump({"owner": owner, "expires": time.time() + lease_seconds}, handle)
        return True

    def renew(self, card: str, owner: str, lease_seconds: int) -> None:
        current = self.holder(card)
        if current and current.get("owner") == owner:
            self._path(card).write_text(
                json.dumps({"owner": owner, "expires": time.time() + lease_seconds}), encoding="utf-8"
            )

    def release(self, card: str, owner: str) -> None:
        current = self.holder(card)
        if current is None or current.get("owner") == owner:
            self._path(card).unlink(missing_ok=True)

    def force_release(self, card: str) -> bool:
        path = self._path(card)
        existed = path.exists()
        path.unlink(missing_ok=True)
        return existed


class CommandAgentRunner:
    """Runs the coding agent headless. Default: Claude Code `claude -p` with stream-json output.

    With a live folder, the output goes line by line to <live>/<card>.jsonl while the agent works (the first line
    says which activity it is), so `orch serve` streams what the agent does to the browser as it happens.

    The command comes from `.orch/config.json` (orchestrator.agent.command); {prompt}, {skill}, {card}, {step},
    {mode} and {model} are replaced. The agent always runs with ORCH_AGENT=1, so the engine refuses its approvals.
    """

    def __init__(
        self,
        command: list[str],
        timeout: int,
        env: dict | None = None,
        max_turns: int | None = None,
        allowed_tools: list[str] | None = None,
        live_dir: Path | None = None,
        model_ids: dict | None = None,
        disallowed_tools: list[str] | None = None,
    ):
        self._command, self._timeout, self._env = command, timeout, env or {}
        self._disallowed_tools = list(disallowed_tools or [])
        self._live_dir = live_dir
        self._max_turns = max_turns
        self._allowed_tools = list(allowed_tools or [])
        self._model_ids = dict(model_ids or {})  # a name Claude Code does not take as an alias -> its full id

    NARRATION = {
        "en": "English",
        "es": "Spanish",
    }

    def narration(self) -> str:
        """Who watches the run in Orch Studio may read another language: the agent talks to them in it, while the
        documents and files it writes keep the language of the project's templates and skills."""
        lang = str(self._env.get("ORCH_NARRATION_LANG") or os.environ.get("ORCH_NARRATION_LANG") or "").lower()[:2]
        name = self.NARRATION.get(lang)
        if not name:
            return ""
        return (
            f"Write every message you send while you work (narration, status updates and the final summary) in "
            f"{name}. Keep the documents, artifacts and code comments you write in the language their templates "
            f"and skills use."
        )

    def argv(self, request: AgentRequest) -> list[str]:
        """The command line. For Claude Code, the chosen model and the turn limit are added as flags."""
        narration = self.narration()
        values = {
            "prompt": request.prompt if not narration or self._is_claude() else f"{request.prompt}\n\n{narration}",
            "skill": request.skill,
            "card": request.card,
            "step": request.step or "",
            "mode": request.mode or "",
            "model": request.model,
        }
        uses_model = any("{model}" in part for part in self._command)
        argv = [part.format(**values) for part in self._command]
        if argv and Path(argv[0]).name == "claude":
            if request.model and not uses_model and "--model" not in argv:
                argv += ["--model", self._model_ids.get(request.model, request.model)]
            if self._max_turns and "--max-turns" not in argv:
                argv += ["--max-turns", str(self._max_turns)]
            if self._allowed_tools and "--allowedTools" not in argv:
                argv += ["--allowedTools", *self._allowed_tools]
            if self._disallowed_tools and "--disallowedTools" not in argv:
                argv += ["--disallowedTools", *self._disallowed_tools]
            if narration and "--append-system-prompt" not in argv:
                argv += ["--append-system-prompt", narration]
            if request.resume and "--resume" not in argv:
                argv += ["--resume", request.resume]
        return argv

    def _is_claude(self) -> bool:
        return bool(self._command) and Path(self._command[0]).name == "claude"

    def run(self, request: AgentRequest) -> AgentResult:
        argv = self.argv(request)
        env = {
            **os.environ,
            **self._env,
            "ORCH_AGENT": "1",
            "ORCH_CARD": request.card,
            "ORCH_SKILL": request.skill,
            "ORCH_TASK": request.step or "",
            "ORCH_MODE": request.mode or "",
            "ORCH_PROMPT": request.prompt,
            "ORCH_MODEL": request.model,
        }
        with self._output(request) as out, tempfile.TemporaryFile("w+") as err:
            try:
                proc = subprocess.Popen(
                    argv,
                    cwd=request.cwd,
                    env=env,
                    stdin=subprocess.DEVNULL,
                    stdout=out,
                    stderr=err,
                    start_new_session=True,
                )
            except FileNotFoundError as exc:
                return AgentResult(127, f"agent command not found: {exc}")
            try:
                code = proc.wait(timeout=self._timeout)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except OSError:
                    proc.kill()
                proc.wait()
                return AgentResult(124, f"agent timed out after {self._timeout}s", transient=True)
            out.seek(0)
            err.seek(0)
            stdout, stderr = out.read(), err.read()
        return self._parse(code, stdout, stderr, request.model)

    def _output(self, request: AgentRequest):
        if not self._live_dir:
            return tempfile.TemporaryFile("w+")
        self._live_dir.mkdir(parents=True, exist_ok=True)
        handle = (self._live_dir / f"{request.card}.jsonl").open("w+", encoding="utf-8")
        handle.write(
            json.dumps(
                {
                    "type": "orch_activity",
                    "card": request.card,
                    "skill": request.skill,
                    "task": request.step,
                    "mode": request.mode,
                    "artifact": request.artifact,
                    "model": request.model,
                    "started": time.time(),
                }
            )
            + "\n"
        )
        handle.flush()
        return handle

    @staticmethod
    def _parse(code: int, stdout: str, stderr: str, requested: str = "") -> AgentResult:
        text = (stdout + "\n" + stderr).strip()
        cost = tokens_in = tokens_out = cache_read = cache_write = None
        models: dict = {}
        payload = None
        for line in reversed(stdout.strip().splitlines()):
            try:
                payload = json.loads(line)
                break
            except json.JSONDecodeError:
                continue
        if isinstance(payload, dict):
            cost = payload.get("total_cost_usd", payload.get("cost_usd"))
            usage = payload.get("usage") or {}
            tokens_in = usage.get("input_tokens")
            tokens_out = usage.get("output_tokens")
            cache_read = usage.get("cache_read_input_tokens")
            cache_write = usage.get("cache_creation_input_tokens")
            for name, used in (payload.get("modelUsage") or {}).items():
                if isinstance(used, dict):
                    models[str(name)] = {
                        "cost": float(used.get("costUSD") or 0),
                        "tokens_in": int(used.get("inputTokens") or 0),
                        "tokens_out": int(used.get("outputTokens") or 0),
                        "cache_read": int(used.get("cacheReadInputTokens") or 0),
                        "cache_write": int(used.get("cacheCreationInputTokens") or 0),
                    }
            if not models and cost:
                # No per-model breakdown: the whole run goes to the model the engine asked for.
                models[str(payload.get("model") or requested or "unrecorded")] = {
                    "cost": float(cost),
                    "tokens_in": int(tokens_in or 0),
                    "tokens_out": int(tokens_out or 0),
                    "cache_read": int(cache_read or 0),
                    "cache_write": int(cache_write or 0),
                }
            if payload.get("is_error") and code == 0:
                code = 1
            text = str(payload.get("result") or text)
        transient = code != 0 and bool(TRANSIENT.search(text))
        session = str(payload.get("session_id") or "") if isinstance(payload, dict) else ""
        return AgentResult(
            code, text[-4000:], cost, tokens_in, tokens_out, transient, cache_read, cache_write, models, session
        )


class TimeSleeper:
    def sleep(self, seconds: float) -> None:
        if seconds > 0:
            time.sleep(seconds)


class ConsoleNotifier:
    def notify(self, card: str, status: str, message: str, command: str | None = None) -> None:
        pass  # the CLI prints the outcome; kept as a seam for other channels


class WebhookNotifier:
    """Posts a short JSON message (Slack/Teams/Google Chat incoming webhook compatible: field 'text')."""

    def __init__(self, url: str):
        self._url = url

    def notify(self, card: str, status: str, message: str, command: str | None = None) -> None:
        text = f"[orch] card {card}: {status}. {message}" + (f" Next: {command}" if command else "")
        data = json.dumps({"text": text, "card": card, "status": status, "command": command}).encode()
        request = urllib.request.Request(self._url, data, {"Content-Type": "application/json"}, method="POST")
        try:
            urllib.request.urlopen(request, timeout=10).close()
        except OSError:
            pass  # a notification never breaks the workflow
