"""Terminals of Orch Studio: real shells (a pseudo-terminal each) that the studio opens in the project, in the
worktree of a card or in the developer's home folder, and that keep running while the developer moves between screens.

The output is kept in a buffer (the last BUFFER bytes); the browser reads it from an offset and waits for more, so a
screen opened later shows what already happened. Input goes in as bytes. The developer's commands are written to the
journal of the machine (local database) when they press Enter: who, what, where and in which terminal."""

from __future__ import annotations

import os
import re
import shutil
import signal
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

BUFFER = 2_000_000

# Escape sequences in the input are keys (arrows, function keys) and the terminal's replies to the shell's queries
# (device attributes, cursor position, colours): none of them is part of the command line the journal keeps.
_ESCAPES = re.compile(r"\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|P[^\x1b]*\x1b\\|O.|.)", re.S)


class TerminalError(RuntimeError):
    pass


@dataclass
class Terminal:
    id: str
    project: str
    cwd: str
    title: str
    kind: str  # project, worktree, home
    card: str = ""
    started: float = field(default_factory=time.time)
    pid: int = 0
    fd: int = -1
    data: bytearray = field(default_factory=bytearray)
    base: int = 0  # offset of data[0] in the whole output
    exit_code: int | None = None
    line: str = ""  # what the developer typed since the last Enter (for the journal)
    lock: threading.Condition = field(default_factory=threading.Condition)

    @property
    def end(self) -> int:
        return self.base + len(self.data)

    def view(self) -> dict:
        return {
            "id": self.id,
            "project": self.project,
            "cwd": self.cwd,
            "title": self.title,
            "kind": self.kind,
            "card": self.card,
            "started": self.started,
            "running": self.exit_code is None,
            "exit": self.exit_code,
        }


def available() -> bool:
    try:
        import pty  # noqa: F401

        return os.name == "posix"
    except ImportError:
        return False


def _shell(env: dict) -> list[str]:
    shell = env.get("SHELL") or shutil.which("zsh") or shutil.which("bash") or "/bin/sh"
    return [shell, "-l"] if Path(shell).name in ("zsh", "bash", "fish") else [shell]


class Terminals:
    """Every terminal of this studio, by id. Threads read each pseudo-terminal into its buffer."""

    def __init__(self, env: dict, journal=None):
        self.env, self.journal = dict(env), journal
        self.items: dict[str, Terminal] = {}
        self._lock = threading.Lock()

    def all(self, project: str | None = None) -> list[Terminal]:
        with self._lock:
            return [t for t in self.items.values() if project is None or t.project == project]

    def get(self, tid: str) -> Terminal:
        term = self.items.get(tid)
        if not term:
            raise TerminalError(f"no terminal {tid}")
        return term

    def open(
        self,
        project: str,
        cwd: Path,
        title: str,
        kind: str,
        card: str = "",
        command: str = "",
        cols: int = 120,
        rows: int = 32,
    ) -> Terminal:
        if not available():
            raise TerminalError("the terminal needs macOS or Linux")
        import pty

        cwd = Path(cwd)
        if not cwd.is_dir():
            raise TerminalError(f"folder not found: {cwd}")
        env = {k: v for k, v in self.env.items() if k not in ("ORCH_AGENT", "CLAUDECODE")}
        env.update({"TERM": "xterm-256color", "COLORTERM": "truecolor", "ORCH_TERMINAL": "1"})
        argv = _shell(env)
        program = shutil.which(argv[0], path=env.get("PATH")) or argv[0]
        folder = str(cwd)
        pid, fd = pty.fork()
        if pid == 0:  # the child: only system calls until exec (the studio has other threads)
            try:
                os.chdir(folder)
                os.execve(program, argv, env)
            finally:
                os._exit(127)
        term = Terminal(
            id=uuid.uuid4().hex[:8], project=project, cwd=str(cwd), title=title, kind=kind, card=card, pid=pid, fd=fd
        )
        self.resize(term, cols, rows)
        with self._lock:
            self.items[term.id] = term
        threading.Thread(target=self._read, args=(term,), daemon=True, name=f"terminal-{term.id}").start()
        if command:
            self.write(term.id, command + "\r")
        return term

    def _read(self, term: Terminal) -> None:
        while True:
            try:
                chunk = os.read(term.fd, 65536)
            except OSError:
                chunk = b""
            if not chunk:
                break
            with term.lock:
                term.data += chunk
                if len(term.data) > BUFFER:
                    cut = len(term.data) - BUFFER
                    del term.data[:cut]
                    term.base += cut
                term.lock.notify_all()
        try:
            _, status = os.waitpid(term.pid, 0)
            code = os.waitstatus_to_exitcode(status)
        except (ChildProcessError, OSError):
            code = -1
        with term.lock:
            term.exit_code = code
            term.lock.notify_all()
        try:
            os.close(term.fd)
        except OSError:
            pass

    def read(self, tid: str, offset: int, wait: float = 15.0) -> tuple[bytes, int, bool]:
        """What came out from `offset` on (waiting up to `wait` seconds for something new), the next offset, and
        whether the shell is still running."""
        term = self.get(tid)
        with term.lock:
            if offset >= term.end and term.exit_code is None:
                term.lock.wait(wait)
            start = max(offset, term.base)
            out = bytes(term.data[start - term.base :])
            return out, term.end, term.exit_code is None

    def write(self, tid: str, data: str, who: str = "") -> None:
        term = self.get(tid)
        if term.exit_code is not None:
            raise TerminalError("this terminal has ended")
        self._remember(term, data, who)
        os.write(term.fd, data.encode("utf-8", "surrogateescape"))

    def _remember(self, term: Terminal, data: str, who: str) -> None:
        """The journal keeps the lines the developer sends with Enter (typed or pasted), as typed."""
        for ch in _ESCAPES.sub("", data):
            if ch in "\r\n":
                command = term.line.strip()
                term.line = ""
                if command and self.journal:
                    self.journal(term, command, who)
            elif ch in ("\x7f", "\b"):
                term.line = term.line[:-1]
            elif ch == "\x03" or ch == "\x15":  # Ctrl+C, Ctrl+U: the line is gone
                term.line = ""
            elif ch == "\x1b" or ord(ch) < 32:
                continue
            else:
                term.line += ch

    def resize(self, term: Terminal, cols: int, rows: int) -> None:
        import fcntl
        import struct
        import termios

        cols, rows = max(20, min(int(cols), 500)), max(5, min(int(rows), 200))
        try:
            fcntl.ioctl(term.fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
        except OSError:
            pass

    def interrupt(self, tid: str) -> None:
        self.write(tid, "\x03")

    def close(self, tid: str) -> None:
        term = self.get(tid)
        if term.exit_code is None:
            try:
                os.killpg(os.getpgid(term.pid), signal.SIGHUP)
            except (ProcessLookupError, PermissionError, OSError):
                try:
                    os.kill(term.pid, signal.SIGHUP)
                except OSError:
                    pass
        with self._lock:
            self.items.pop(tid, None)

    def close_all(self) -> None:
        for term in self.all():
            self.close(term.id)
