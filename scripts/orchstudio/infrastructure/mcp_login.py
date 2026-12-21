"""Signing in to an MCP server through Claude Code, so the agents (claude -p) find the token where they look for it.

Orch Studio never handles the OAuth token: it runs `claude mcp login <name>`, which opens the browser and receives the
browser's return itself. For a sign-in on another computer it runs `claude mcp login <name> --no-browser`, shows the
link Claude Code prints and types back the address the other browser ended on. The connection state and the tools come
from Claude Code too (`claude mcp get`, and the init event of a `claude -p` run that stops right there).
"""

from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

from ..application.errors import FlowError
from ..domain.mcp import tool_kind

URL = re.compile(r"https://[^\s\"'<>]+")
LOGIN_TIMEOUT = 600


def claude_bin(env: dict) -> str:
    found = env.get("ORCH_CLAUDE_BIN") or shutil.which("claude", path=env.get("PATH"))
    if not found:
        raise FlowError("Claude Code (claude) is not installed or not on PATH")
    return found


def _clean(text: str) -> str:
    return re.sub(r"\x1b\[[0-9;?]*[A-Za-z]|\r", "", text)


def parse_status(text: str) -> str:
    """What `claude mcp get` / `claude mcp list` says about a server, in Orch Studio's words."""
    low = _clean(text).lower()
    if "needs authentication" in low or "not authenticated" in low or "needs auth" in low:
        return "needs_login"
    if "failed" in low or "✘" in low:
        return "error"
    if "connected" in low or "✔" in low or "✓" in low:
        return "ok"
    return ""


def claude_status(name: str, cwd: Path, env: dict, timeout: float = 45) -> str:
    try:
        done = subprocess.run([claude_bin(env), "mcp", "get", name], cwd=cwd, env=env, capture_output=True,
                              text=True, timeout=timeout)  # fmt: skip
    except (FlowError, OSError, subprocess.TimeoutExpired):
        return ""
    return parse_status(done.stdout + "\n" + done.stderr)


def claude_add_registered(server, client_id: str, secret: str, port: int, cwd: Path, env: dict) -> None:
    """claude mcp add with a pre-registered OAuth app; the secret goes through MCP_CLIENT_SECRET, never argv."""
    argv = [claude_bin(env), "mcp", "add", "--transport", "http" if server.transport == "http" else "sse",
            "--client-id", client_id, "--client-secret", "-s", server.scope]  # fmt: skip
    if port:
        argv += ["--callback-port", str(port)]
    argv += [server.name, server.url]
    try:
        done = subprocess.run(argv, cwd=cwd, env={**env, "MCP_CLIENT_SECRET": secret}, stdin=subprocess.DEVNULL,
                              capture_output=True, text=True, timeout=60)  # fmt: skip
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise FlowError(f"claude mcp add did not finish: {exc}") from exc
    if done.returncode != 0:
        raise FlowError(f"claude mcp add refused {server.name}: {_clean(done.stderr or done.stdout).strip()[:300]}")


def claude_tools(name: str, cwd: Path, env: dict, timeout: float = 60) -> list[dict] | None:
    """The tools Claude Code loaded from this server, read from the init event of a headless run that is stopped as
    soon as it says what it has (before the model answers)."""
    try:
        argv = [claude_bin(env), "-p", "ok", "--output-format", "stream-json", "--verbose", "--max-turns", "1"]
    except FlowError:
        return None
    try:
        proc = subprocess.Popen(argv, cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, text=True, start_new_session=True)  # fmt: skip
    except OSError:
        return None
    prefix = f"mcp__{name}__"
    found: list[dict] | None = None
    deadline = time.monotonic() + timeout
    try:
        for line in proc.stdout:  # type: ignore[union-attr]
            if time.monotonic() > deadline:
                break
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if event.get("type") == "system" and event.get("subtype") == "init":
                found = [
                    {"name": t[len(prefix):], "description": "", "kind": tool_kind(t[len(prefix):])}
                    for t in event.get("tools") or [] if isinstance(t, str) and t.startswith(prefix)
                ]  # fmt: skip
                break
    finally:
        _stop(proc)
    return found


def _stop(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    try:
        if sys.platform == "win32":
            proc.kill()
        else:
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait(timeout=5)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


# ---------------------------------------------------------------------------------------------- sign-in jobs
PASTE_PROMPT = re.compile(r"paste|redirect url|callback url", re.I)
PASTE_AGAIN = "again"  # the hint when Claude Code asks for the address once more; the screen words it


@dataclass
class LoginJob:
    name: str
    mode: str  # browser | link
    state: str = "starting"  # starting | waiting | checking | done | failed | cancelled
    link: str = ""
    error: str = ""
    hint: str = ""  # what Claude Code said after a pasted address, while it still waits
    pasted_at: int = -1
    output: list[str] = field(default_factory=list)
    started: float = field(default_factory=time.time)
    proc: subprocess.Popen | None = None
    fd: int | None = None

    def view(self) -> dict:
        return {"name": self.name, "mode": self.mode, "state": self.state, "link": self.link, "error": self.error,
                "hint": self.hint}  # fmt: skip


class LoginJobs:
    """One sign-in at a time per server; the screen polls its state."""

    def __init__(self):
        self._jobs: dict[tuple[str, str], LoginJob] = {}
        self._lock = threading.Lock()

    def get(self, key: str, name: str) -> LoginJob | None:
        return self._jobs.get((key, name))

    def start(self, key: str, name: str, cwd: Path, env: dict, mode: str, on_done) -> LoginJob:
        with self._lock:
            old = self._jobs.get((key, name))
            if old and old.state in ("starting", "waiting", "checking"):
                self._cancel(old)
            job = LoginJob(name, "link" if mode == "link" else "browser")
            self._jobs[(key, name)] = job
        argv = [claude_bin(env), "mcp", "login", name] + (["--no-browser"] if job.mode == "link" else [])
        threading.Thread(target=self._run, args=(job, argv, cwd, env, on_done), daemon=True).start()
        return job

    def _run(self, job: LoginJob, argv: list[str], cwd: Path, env: dict, on_done) -> None:
        try:
            if sys.platform == "win32":
                job.proc = subprocess.Popen(argv, cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                            stderr=subprocess.STDOUT, text=True)  # fmt: skip
                reader = job.proc.stdout
                read = lambda: reader.readline()
            else:
                import pty

                master, slave = pty.openpty()
                job.fd = master
                job.proc = subprocess.Popen(argv, cwd=cwd, env={**env, "TERM": "dumb"}, stdin=slave, stdout=slave,
                                            stderr=slave, start_new_session=True, close_fds=True)  # fmt: skip
                os.close(slave)

                def read() -> str:
                    try:
                        return os.read(master, 4096).decode("utf-8", errors="replace")
                    except OSError:
                        return ""

            job.state = "waiting"
            deadline = time.monotonic() + LOGIN_TIMEOUT
            while time.monotonic() < deadline:
                chunk = read()
                if not chunk:
                    break
                text = _clean(chunk)
                job.output.append(text)
                if job.pasted_at >= 0:
                    after = [ln.strip() for ln in "".join(job.output[job.pasted_at :]).splitlines() if ln.strip()]
                    said = [ln for ln in after if not ln.startswith("http")]
                    # Claude Code asking for the address again means it did not take the one pasted.
                    told = [ln for ln in said if not PASTE_PROMPT.search(ln)]
                    if told:
                        job.hint = told[-1][:200]
                    elif said:
                        job.hint = PASTE_AGAIN
                if not job.link and (m := URL.search("".join(job.output))):
                    job.link = m.group(0).rstrip(".,)")
            code = job.proc.poll()
            if code is None and time.monotonic() < deadline:
                try:
                    code = job.proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    code = None
            if code is None:
                _stop(job.proc)
                if job.state != "cancelled":
                    job.state, job.error = "failed", "the sign-in took longer than 10 minutes"
                return
            if job.state == "cancelled":
                return
            if code != 0:
                job.state = "failed"
                job.error = " ".join("".join(job.output).split())[-300:] or f"claude mcp login exited with {code}"
                return
            job.state = "checking"
            on_done()
            job.state = "done"
        except Exception as exc:
            if job.state != "cancelled":
                job.state, job.error = "failed", str(exc)[:300]
        finally:
            if job.fd is not None:
                try:
                    os.close(job.fd)
                except OSError:
                    pass
                job.fd = None

    def paste(self, key: str, name: str, address: str) -> LoginJob:
        job = self._jobs.get((key, name))
        if job is None or job.state != "waiting":
            raise FlowError("there is no sign-in waiting for this server")
        if not re.match(r"^https?://", address.strip()):
            raise FlowError("paste the whole address the other browser ended on (it starts with http)")
        line = address.strip() + "\n"
        job.pasted_at, job.hint = len(job.output), ""
        if job.fd is not None:
            os.write(job.fd, line.encode())
        elif job.proc and job.proc.stdin:
            job.proc.stdin.write(line)
            job.proc.stdin.flush()
        return job

    def cancel(self, key: str, name: str) -> LoginJob | None:
        job = self._jobs.get((key, name))
        if job is not None:
            self._cancel(job)
        return job

    @staticmethod
    def _cancel(job: LoginJob) -> None:
        job.state = "cancelled"
        if job.proc is not None:
            _stop(job.proc)


JOBS = LoginJobs()
