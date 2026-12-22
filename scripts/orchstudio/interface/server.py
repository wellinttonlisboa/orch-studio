"""orch serve: Orch Studio, the browser app over the same engine, on 127.0.0.1 only.

- JSON API under /api, one Container per request on the project's root, so every answer reflects the files now.
- Server-sent events (/stream) for the board and for one card: journals and the agent's live output.
- Decisions made here are the developer's (like their own terminal): the server refuses to start inside an agent
  session (ORCH_AGENT, CLAUDECODE), binds to loopback, checks the Host header and requires a per-start token that
  only travels in the link printed in the terminal (#token=...), never in a page.
- The web app (React, built into interface/web) is served from the same origin.
"""

from __future__ import annotations

import base64
import json
import os
import re
import secrets
import signal
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from .. import VERSION
from ..application.card_list import list_cards, parse_card_list_query
from ..application.errors import Blocked, CodedError, FlowError, NotFound
from ..domain.enums import ArtifactKind
from ..infrastructure import project_files, updates, workspace
from ..infrastructure.git_panel import GitError, GitPanel
from ..infrastructure.live_feed import LiveFeed, last_action
from ..infrastructure.live_feed import history as live_history
from ..infrastructure.sessions import FileSessionStore
from .container import Container
from .mcp_api import (
    mcp_action,
    mcp_catalog_icons,
    mcp_catalog_view,
    mcp_login_view,
    mcp_plugin_action,
    mcp_plugins_view,
    mcp_registry_view,
)
from .rag_api import (
    rag_add_source_view,
    rag_disable_view,
    rag_doctor_route_view,
    rag_document_upload_view,
    rag_enable_view,
    rag_expose_get_view,
    rag_expose_post_view,
    rag_gap_action_view,
    rag_gaps_view,
    rag_global_scaffold_view,
    rag_index_view,
    rag_ingest_webhook_view,
    rag_scaffold_view,
    rag_search_view,
    rag_sources_view,
    rag_status_view,
    rag_sync_view,
)

JOURNAL_LIST_PARAMS = ("project", "card", "actor")  # filters of the journal that take several values

WEB_DIR = Path(__file__).parent / "web"
AGENT_VARS = ("ORCH_AGENT", "CLAUDECODE")
VIA = "Orch Studio"
CARD_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")


KNOWLEDGE = "__knowledge__"  # the knowledge skill runs like a card of its own (log, live, stop)
INIT = "__init__"  # the init skill reading the code of a project just prepared


TOKEN_VAR = "ORCH_STUDIO_TOKEN"


class Runs:
    """orch run per card, as a child process; its output goes to .orch/cache/runs/<card>.log."""

    def __init__(self):
        self._procs: dict[tuple[str, str], subprocess.Popen] = {}
        self._lock = threading.Lock()

    def running(self, pid: str, card: str) -> bool:
        proc = self._procs.get((pid, card))
        return bool(proc and proc.poll() is None)

    def any(self) -> bool:
        return any(proc.poll() is None for proc in list(self._procs.values()))

    def start(self, pid: str, root: Path, card: str, env: dict, args: list[str] | None = None) -> None:
        with self._lock:
            if self.running(pid, card):
                raise FlowError(f"{card} is already running")
            log_dir = root / ".orch" / "cache" / "runs"
            log_dir.mkdir(parents=True, exist_ok=True)
            package_parent = str(Path(__file__).resolve().parents[2])
            child_env = {**env, "PYTHONPATH": os.pathsep.join(filter(None, [package_parent, env.get("PYTHONPATH")]))}
            code = "import sys; from orchstudio.interface.cli import main; sys.exit(main())"
            with (log_dir / f"{card}.log").open("w", encoding="utf-8") as log:
                self._procs[(pid, card)] = subprocess.Popen(
                    [sys.executable, "-c", code, *(args or ["run", card])],
                    cwd=root,
                    env=child_env,
                    stdin=subprocess.DEVNULL,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    start_new_session=True,
                )

    def stop(self, pid: str, card: str) -> bool:
        """Stops the run and the agent it started: the whole process group, not only `orch run`, or Claude keeps
        working (and spending) after the developer pressed Stop."""
        proc = self._procs.get((pid, card))
        if not proc or proc.poll() is not None:
            return False
        for sig, wait in ((signal.SIGTERM, 5), (getattr(signal, "SIGKILL", signal.SIGTERM), 5)):
            try:
                if hasattr(os, "killpg"):
                    os.killpg(proc.pid, sig)
                else:  # Windows: no process groups here; the child tree goes with taskkill
                    subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
            except (ProcessLookupError, PermissionError):
                break
            try:
                proc.wait(wait)
                break
            except subprocess.TimeoutExpired:
                continue
        return True


def _q(query: dict, key: str) -> str:
    """One value of the query string (a repeated key keeps the first)."""
    value = query.get(key)
    if isinstance(value, list):
        value = value[0] if value else ""
    return str(value or "")[:200]


class Studio:
    def __init__(self, port: int, env: dict | None = None):
        base = dict(env if env is not None else os.environ)
        # after an update the studio restarts itself with the same key, so the open page keeps working
        token = base.pop(TOKEN_VAR, "") or secrets.token_urlsafe(24)
        self.env = {k: v for k, v in base.items() if k not in AGENT_VARS}
        self.port, self.token = port, token
        self.desktop = False
        self.home = workspace.config_home(base)
        from ..infrastructure.migrations import run_migrations

        run_migrations(self.home / "orch.db")
        self.projects = workspace.ProjectRegistry(self.home, self.env)
        self.runs = Runs()
        from ..infrastructure.secrets import SecretStore
        from ..infrastructure.terminals import Terminals

        self.secrets = SecretStore(self.home, self.env)
        self.secrets.load_into(self.env)  # MCP secrets from the keychain, for terminals, agents and Claude Code
        self.terminals = Terminals(self.env, journal=self._journal_command)
        self.updater = updates.Updater(self.home, self.env, self.restart, self.runs.any)
        from .request_context import RequestLocal

        self._local = RequestLocal()

    # ---------------------------------------------------------------- helpers
    def run_env(self) -> dict:
        """The environment of a run started here: the agent narrates in the language the studio shows."""
        from .request_context import get_request_ctx

        lang = get_request_ctx().lang
        return {**self.env, "ORCH_NARRATION_LANG": lang} if lang in ("en", "es") else dict(self.env)

    def project(self, pid: str) -> workspace.Project:
        project = self.projects.get(pid)
        if not project:
            raise NotFound(f"project {pid} is not open in Orch Studio")
        return project

    def container(self, pid: str) -> Container:
        root = Path(self.project(pid).path)
        if not (root / ".orch").is_dir():
            raise FlowError("this project is not prepared for orch yet: use Prepare project (orch init)")
        return Container(root, dict(self.env))

    @staticmethod
    def card_id(card: str) -> str:
        if not CARD_ID.match(card or ""):
            raise FlowError(f"invalid card id: {card}")
        return card

    @staticmethod
    def _tracker_search(c: Container, query: str, state: str) -> list[dict]:
        tracker = c.issue_tracker()
        search = getattr(tracker, "search", None) if tracker is not None else None
        if search is None:
            return []
        open_only = state != "all"
        try:
            raw = search(query, open_only=open_only)
        except Exception:
            return []
        types = {k.lower(): v for k, v in (c.config.tracker.get("type_by_kind") or {}).items()}
        pattern = c.config.tracker.get("card_pattern") or r"(\d{2,})"
        from ..application.use_cases.integrations import card_id as extract_card_id

        out: list[dict] = []
        for item in raw:
            key = str(item.get("key") or item.get("id") or "")
            title = str(item.get("title") or "").strip()
            if not key or not title:
                continue
            kind = str(item.get("kind") or "")
            card_type = "feature"
            for label in kind.lower().split(","):
                label = label.strip()
                if label in types:
                    card_type = types[label]
                    break
            out.append(
                {
                    "id": extract_card_id(key, pattern),
                    "key": key,
                    "title": title,
                    "type": card_type,
                }
            )
        return out

    def machine_mcp(self):
        """The MCP servers of the developer, outside any project: ~/.claude.json and plugins. Tests are kept in
        ORCH_HOME; which servers and tools a project's agents use is chosen per project."""
        from ..infrastructure.mcp import McpRegistry
        from ..infrastructure.mcp_oauth import OAuthClient, OAuthStore

        oauth = OAuthClient(OAuthStore(self.home, self.env), self.env)
        return McpRegistry(self.home, dict(self.env), secrets=self.secrets, oauth=oauth)

    def mcp_plugins(self):
        from ..infrastructure.mcp_plugins import PluginMarketplaces

        return PluginMarketplaces(Path(self.env.get("HOME") or Path.home()), dict(self.env))

    def mcp_registry_client(self):
        from ..infrastructure.mcp_catalog import McpRegistryClient

        return McpRegistryClient(self.home)

    def machine_container(self) -> Container:
        """A container with no project: the machine-wide data (sprints live in this terminal's database)."""
        base = self.home / "defaults"
        base.mkdir(parents=True, exist_ok=True)
        return Container(base, dict(self.env))

    def profile_container(self, pid: str | None) -> Container:
        """The developer is read from git where the project is (its own git config wins), or from the global one."""
        if pid:
            return Container(Path(self.project(str(pid)).path), dict(self.env))
        return Container(Path.home(), dict(self.env))

    # ---------------------------------------------------------------- terminals
    def terminal_action(self, rest: list[str], body: dict) -> dict:
        from ..infrastructure.terminals import TerminalError

        try:
            if not rest:
                return self.open_terminal(body).view()
            tid, action = rest[0], (rest[1] if len(rest) > 1 else "")
            term = self.terminals.get(tid)
            if action == "input":
                self.terminals.write(tid, str(body.get("data") or ""))
            elif action == "resize":
                self.terminals.resize(term, int(body.get("cols") or 120), int(body.get("rows") or 32))
            elif action == "interrupt":
                self.terminals.interrupt(tid)
            elif action == "close":
                self.terminals.close(tid)
            else:
                raise NotFound(f"no terminal action {action}")
            return {"ok": True}
        except TerminalError as error:
            raise FlowError(str(error)) from error

    def open_terminal(self, body: dict):
        """project: the project it belongs to ("" for none); where: project (the repository), card (the card's
        folder) or home; run: claude, doctor or status (in a project)."""
        pid, where, card = (
            str(body.get("project") or ""),
            str(body.get("where") or "project"),
            str(body.get("card") or ""),
        )
        if not pid or where == "home":
            cwd, title, kind = Path.home(), "~", "home"
        else:
            root = Path(self.project(pid).path)
            cwd, title, kind = root, root.name, "project"
            if where == "card":
                self.card_id(card)
                cwd = root / self.container(pid).config.cards_dir / card
                title, kind = f"{root.name} · #{card}", "card"
        run = {"claude": "claude", "doctor": "orch doctor", "status": "orch status"}.get(str(body.get("run") or ""), "")
        if run == "claude":
            title = "Claude Code" + (f" · #{card}" if card else f" · {title}")
        elif run:
            title = f"{run} · {title}"
        return self.terminals.open(
            pid if kind != "home" else "",
            cwd,
            title,
            kind,
            card=card,
            command=run,
            cols=int(body.get("cols") or 120),
            rows=int(body.get("rows") or 32),
        )

    def _journal_command(self, term, command: str, who: str) -> None:
        try:
            me = self.profile_container(term.project or None).profile().view()
            self.terminal_journal().record_command(
                {
                    "ts": dt_now(),
                    "project": term.project or "",
                    "terminal": term.id,
                    "cwd": term.cwd,
                    "card": term.card,
                    "user": me.get("email", ""),
                    "name": me.get("name", ""),
                    "command": command,
                }
            )
        except Exception:
            pass

    def local_db(self):
        from ..infrastructure.local_db import LocalDatabase

        return LocalDatabase(self.home / "orch.db")

    def terminal_journal(self):
        from ..infrastructure.terminal_journal import TerminalJournal

        return TerminalJournal(self.local_db())

    def journal_query(self, query: dict):
        """The filters, search, sort and page of the journal from the query string (repeated keys are lists)."""
        from ..infrastructure.terminal_journal import DEFAULT_LIMIT, JournalQuery, parse_card_key

        def many(key: str) -> tuple[str, ...]:
            value = query.get(key)
            values = value if isinstance(value, list) else [value] if value is not None else []
            return tuple(dict.fromkeys(str(v) for v in values))

        def number(key: str, default: int) -> int:
            raw = query.get(key)
            try:
                return int(raw) if raw not in (None, "") else default
            except (TypeError, ValueError) as error:
                raise ValueError(f"{key} must be a number") from error

        return JournalQuery(
            visible=tuple(p.id for p in self.projects.all()),
            projects=many("project"),
            cards=tuple(parse_card_key(v) for v in many("card")),
            actors=many("actor"),
            terminal=str(query.get("terminal") or ""),
            q=str(query.get("q") or "")[:200],
            sort=str(query.get("sort") or "recent"),
            limit=number("limit", DEFAULT_LIMIT),
            offset=number("offset", 0),
        )

    def journal_view(self, query: dict) -> dict:
        """One page of what developers ran in the terminals and what the agents ran for the cards, filtered, searched
        and sorted in SQL, with the total of rows the filters keep."""
        q = self.journal_query(query)
        self.sync_journal(q.projects or q.visible)
        return self.terminal_journal().page(q)

    def journal_options(self, query: dict) -> dict:
        """The projects and cards that have rows in the journal, with their counts (cards of the chosen projects)."""
        q = self.journal_query(query)
        self.sync_journal(q.visible)
        return self.terminal_journal().options(q)

    def sync_journal(self, pids) -> None:
        """Copies into the journal the agent activities and decisions of the card files that changed since last time."""
        from ..domain import card_layout as layout
        from ..infrastructure.terminal_journal import fingerprint

        journal = self.terminal_journal()
        for p in self.projects.all():
            if p.id not in pids or not (Path(p.path) / ".orch").is_dir():
                continue
            try:
                c = self.container(p.id)
                cards = c.repo.cards()
                files = [("cards", len(cards), 0), *((f"card:{card}", 0, 0) for card in cards)]
                for card in cards:
                    for name in (layout.JOURNAL, layout.EVENTS):
                        try:
                            st = c.repo.file_path(card, name).stat()
                        except OSError:
                            continue
                        files.append((f"{card}/{name}", st.st_size, st.st_mtime_ns))
                mark = fingerprint(files)
                if journal.is_current(p.id, mark):
                    continue
                try:
                    titles = {str(b["id"]): str(b.get("title") or "") for b in c.studio().board()}
                except Exception:
                    titles = {}
                journal.replace_project(p.id, mark, self._agent_rows(p, c), titles)
            except Exception:
                continue

    def _agent_rows(self, p, c) -> list[dict]:
        """The agent activities and the decisions of every card of the project, as journal rows."""
        from .claude_mod.pane import parse_ts

        out = []
        for card in c.repo.cards():
            for i, a in enumerate(c.journal.read(card)):
                if a.get("type") != "activity_completed":
                    continue
                what = a.get("skill") or a.get("suite") or a.get("kind") or "activity"
                start, end = parse_ts(str(a.get("started_at") or "")), parse_ts(str(a.get("ts") or ""))
                out.append(
                    {
                        "source": "activity",
                        "key": f"activity:{p.id}:{card}:{i}",
                        "ts": str(a.get("ts") or ""),
                        "actor": "agent",
                        "name": a.get("model") or "",
                        "command": f"{what}{' · ' + a['step'] if a.get('step') else ''}",
                        "cwd": f"{c.config.cards_dir}/{card}",
                        "card": card,
                        "result": "ok" if a.get("ok") else "failed",
                        "seconds": round((end - start).total_seconds(), 1) if start and end else None,
                        "origin": str(a.get("kind") or "skill"),
                        "cost": a.get("cost"),
                        "detail": {
                            "started": str(a.get("started_at") or ""),
                            "step": str(a.get("step") or ""),
                            "skill": str(a.get("skill") or ""),
                            "suite": str(a.get("suite") or ""),
                            "rule": str(a.get("model_rule") or ""),
                            "tokensIn": int(a.get("tokens_in") or 0),
                            "tokensOut": int(a.get("tokens_out") or 0),
                            "cacheRead": int(a.get("cache_read") or 0),
                            "attempt": int(a.get("attempt") or 1),
                            "repairs": int(a.get("repairs") or 0),
                            "error": str(a.get("error") or "")[:600],
                            "run": str(a.get("run") or ""),
                        },
                    }
                )
            for i, e in enumerate(c.events.read(card)):
                if e.get("type") in ("approve", "reject", "decision", "commit", "deploy", "validate", "verdict"):
                    out.append(
                        {
                            "source": "decision",
                            "key": f"decision:{p.id}:{card}:{i}",
                            "ts": str(e.get("ts") or ""),
                            "actor": "developer",
                            "name": str(e.get("actor") or e.get("by") or ""),
                            "command": f"orch {e['type']} {card}",
                            "card": card,
                            "result": "ok",
                            "seconds": None,
                            "origin": "decision",
                            "detail": {
                                "decision": str(e["type"]),
                                "artifact": str(e.get("artifact") or ""),
                                "verdict": str(e.get("verdict") or ""),
                                "note": str(e.get("reason") or e.get("note") or "")[:300],
                                "environment": str(e.get("environment") or ""),
                            },
                        }
                    )
        return out

    def machine_models(self):
        """Models of this machine (~/.config/orch/models.json), with no project: the team layer is the default
        rules, and each project adds its own team rules (.orch/config.json) under this choice."""
        base = self.home / "defaults"
        base.mkdir(parents=True, exist_ok=True)
        return Container(base, dict(self.env)).model_choices()

    def health_view(self, c: Container) -> dict:
        """The gate and the latest checks of the machine and of this repository, for the studio."""
        status = c.health().status()
        latest = [c.local_db.latest("machine"), c.local_db.latest("repo", str(Path(c.config.root).resolve()))]
        checks = [{**ch, "scope": run["scope"]} for run in latest if run for ch in run["checks"]]
        suggestion = c.sprints().suggestion()
        return {**status, "checks": checks, "sprint": suggestion}

    # ---------------------------------------------------------------- routes
    def get(self, path: str, query: dict) -> object:
        parts = [unquote(p) for p in path.strip("/").split("/")][1:]  # after "api"
        if parts == ["session"]:
            from ..infrastructure.web_ui import web_ui_session_payload

            return {
                "version": VERSION,
                "port": self.port,
                "editor": self.env.get("ORCH_EDITOR", ""),
                "webUi": web_ui_session_payload(),
            }
        if parts == ["mcp"]:
            return self.machine_mcp().snapshot()
        if parts == ["mcp", "catalog"]:
            return mcp_catalog_view(self.machine_mcp())
        if parts == ["mcp", "catalog", "icons"]:
            return mcp_catalog_icons(self.mcp_registry_client())
        if parts == ["mcp", "plugins"]:
            return mcp_plugins_view(self.mcp_plugins(), _q(query, "q"), _q(query, "all") == "1")
        if parts == ["mcp", "registry"]:
            return mcp_registry_view(
                self.machine_mcp(), self.mcp_registry_client(), _q(query, "q"), _q(query, "cursor")
            )
        if len(parts) == 3 and parts[0] == "mcp" and parts[2] == "login":
            return {**self.machine_mcp().snapshot(), **mcp_login_view("machine", parts[1])}
        if parts == ["devices"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore, device_view

            store = DeviceAuthStore(self.home / "orch.db")
            from .web_push import push_enabled_device_ids

            push_on = push_enabled_device_ids(self.home / "orch.db")
            devices = [device_view(d, push_enabled=d.id in push_on) for d in store.list_devices() if not d.revoked]
            from .request_context import get_request_ctx

            cookie = cookie_value(get_request_ctx().cookie)
            current = store.verify_token(cookie) if cookie else None
            payload: dict = {"devices": devices}
            if get_request_ctx().auth == "device" and current:
                payload["currentDeviceId"] = current
            return payload
        if parts == ["attention"]:
            from .attention import attention_view

            return attention_view(self)
        if parts == ["notifications"]:
            from .notifications import notifications_view

            return notifications_view(self, query)
        if parts == ["push", "vapid-public"]:
            from .web_push import vapid_public_view

            return vapid_public_view(self.home)
        if parts == ["push", "preferences"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore
            from .request_context import get_request_ctx
            from .web_push import PushPreferencesStore, _prefs_view, preferences_view

            store = DeviceAuthStore(self.home / "orch.db")
            device_id = store.verify_token(cookie_value(get_request_ctx().cookie))
            if not device_id:
                prefs = PushPreferencesStore(self.home / "orch.db").get("")
                return _prefs_view(prefs, subscribed=False)
            return preferences_view(self, device_id)
        if parts == ["command-palette"]:
            from .command_palette import command_palette_view

            return command_palette_view(self, query)
        if parts == ["sprints"] or (len(parts) == 2 and parts[0] == "sprints"):
            # Sprints belong to the machine, not to a project: they are read with no project open.
            from .sprint_report import report

            c = self.machine_container()
            if len(parts) == 2:
                return report(c, parts[1], studio=self)
            if query.get("report"):
                return report(c, studio=self)
            return self.sprints_view(c)
        if parts == ["projects"]:
            me = self._me()
            self.projects.claim(me.get("email", ""), me.get("name", ""))
            return [self.project_view(p) for p in self.projects.all()]
        if parts == ["update"]:
            return updates.check(self.home, self.env, refresh=query.get("refresh") == "1")
        if parts == ["update", "job"]:
            return self.updater.job.view() if self.updater.job else None
        if parts == ["folders"]:
            return workspace.list_folders(query.get("path"))
        if parts == ["profile"]:
            return self.profile_container(query.get("project")).profile().view()
        if parts == ["models"]:
            return self.machine_models().view(with_stats=False)
        if parts == ["terminals"]:  # the terminals belong to the studio, not to a project
            return {"available": terminals_available(), "terminals": [t.view() for t in self.terminals.all()]}
        if parts == ["terminals", "journal"]:
            return self.journal_view(query)
        if parts == ["terminals", "journal", "options"]:
            return self.journal_options(query)
        if len(parts) == 3 and parts[0] == "terminals" and parts[2] == "read":
            data, nxt, running = self.terminals.read(
                parts[1], int(query.get("from") or 0), float(query.get("wait") or 15)
            )
            return {"data": base64.b64encode(data).decode(), "next": nxt, "running": running}
        if len(parts) >= 2 and parts[0] == "projects":
            pid, rest = parts[1], parts[2:]
            project = self.project(pid)
            root = Path(project.path)
            if not rest:
                return self.project_view(project)
            if rest == ["locate"]:
                from ..infrastructure.project_locate import locate_candidates

                return {"candidates": locate_candidates(project.path, project.name)}
            if rest == ["summary"]:
                return self.summary(pid)
            if rest == ["tree"]:
                return workspace.file_tree(root)
            if rest == ["file"]:
                return workspace.read_file(root, query.get("path", ""))
            if rest == ["board"]:  # every card of the project: the rail, the palette and the home totals read it
                board = self.container(pid).studio().board()
                for card in board:
                    if card.get("situation") == "agent":
                        card["live"] = last_action(live_history(root, card["id"], 60))
                return board
            if rest == ["cards"]:  # one page of the cards that pass the filters, with the counts of each filter
                me = self.profile_container(pid).profile().view().get("email") or ""
                page = list_cards(self.container(pid).studio().board(), parse_card_list_query(query, me))
                for card in page["items"]:
                    if card.get("situation") == "agent":
                        card["live"] = last_action(live_history(root, card["id"], 60))
                return page
            if len(rest) == 2 and rest[0] == "cards":
                card = self.card_id(rest[1])
                view = self.container(pid).studio().card(card)
                view["running"] = self.runs.running(pid, card) or view.get("situation") == "agent"
                view["adrs"] = self.container(pid).knowledge().adr_of(card)
                pending = self.container(pid).commit_changes().pending(card)
                view["commit"] = (
                    {"scope": pending.scope, "message": pending.message, "files": pending.files} if pending else None
                )
                return view
            if rest == ["sprints"]:
                if query.get("report"):
                    from .sprint_report import report

                    return report(self.container(pid), studio=self)
                return self.sprints_view(self.container(pid))
            if len(rest) == 2 and rest[0] == "sprints":
                from .sprint_report import report

                return report(self.container(pid), rest[1], studio=self)
            if rest == ["models"]:
                return self.container(pid).model_choices().view(with_stats=not query.get("light"))
            if rest == ["health"]:
                return self.health_view(self.container(pid))
            if rest == ["init"]:
                return self.init_status(pid, root)
            if rest == ["worktree"]:
                return self.worktree(root)
            if rest == ["git"]:
                panel = GitPanel(root)
                return {**panel.status(), "log": panel.log(int(query.get("limit") or 40))}
            if rest == ["git", "commit"]:
                from ..application.use_cases.dossier import describe_file

                return {
                    "files": [describe_file(p, b, a) for p, b, a in GitPanel(root).commit_files(query.get("sha", ""))]
                }
            if rest == ["sessions"]:
                return [{**s, "running": self.runs.running(pid, s["id"])} for s in self.container(pid).sessions().all()]
            if len(rest) == 2 and rest[0] == "sessions":
                return self.session_view(pid, root, rest[1].upper())
            if rest == ["knowledge"]:
                log = root / ".orch" / "cache" / "runs" / f"{KNOWLEDGE}.log"
                return {
                    **self.container(pid).knowledge().snapshot(),
                    "running": self.runs.running(pid, KNOWLEDGE),
                    "log": log.read_text(encoding="utf-8", errors="replace")[-4000:] if log.exists() else "",
                }
            if rest == ["rag"]:
                return rag_status_view(root, self.container(pid).mcp())
            if rest == ["rag", "search"]:
                return rag_search_view(root, _q(query, "q"), int(query.get("limit") or 10))
            if rest == ["rag", "sources"]:
                return rag_sources_view(root)
            if rest == ["rag", "gaps"]:
                return rag_gaps_view(root)
            if rest == ["rag", "doctor"]:
                return rag_doctor_route_view(root, self.container(pid).mcp())
            if rest == ["rag", "expose"]:
                return rag_expose_get_view(root, self.container(pid).mcp(), self.env)
            if rest == ["mcp"]:
                return self.container(pid).mcp().snapshot()
            if rest == ["mcp", "catalog"]:
                return mcp_catalog_view(self.container(pid).mcp())
            if rest == ["mcp", "plugins"]:
                return mcp_plugins_view(self.mcp_plugins(), _q(query, "q"), _q(query, "all") == "1")
            if rest == ["mcp", "registry"]:
                return mcp_registry_view(self.container(pid).mcp(), self.mcp_registry_client(), _q(query, "q"),
                                         _q(query, "cursor"))  # fmt: skip
            if len(rest) == 3 and rest[0] == "mcp" and rest[2] == "login":
                return {**self.container(pid).mcp().snapshot(), **mcp_login_view(pid, rest[1])}
            if rest == ["tracker"]:
                c = self.container(pid)
                kind = c.config.tracker.get("kind") or "none"
                q = str(query.get("q") or "").strip()
                state = str(query.get("state") or "open")
                items = self._tracker_search(c, q, state) if kind != "none" and q else []
                return {"tracker": kind, "items": items}
            if len(rest) == 2 and rest[0] == "tracker":
                c = self.container(pid)
                kind = c.config.tracker.get("kind") or "none"
                info = c.card_info(self.card_id(rest[1])) if kind != "none" else {}
                return {"tracker": kind, "found": bool(info), **info}
            if len(rest) == 3 and rest[0] == "cards" and rest[2] == "live":
                card = self.card_id(rest[1])
                return {"running": self.runs.running(pid, card), "items": live_history(root, card)}
            if len(rest) == 3 and rest[0] == "cards" and rest[2] == "review":
                return self.review(pid, rest[1])
            if len(rest) == 3 and rest[0] == "cards" and rest[2] == "log":
                log = root / ".orch" / "cache" / "runs" / f"{self.card_id(rest[1])}.log"
                return {"text": log.read_text(encoding="utf-8", errors="replace")[-20000:] if log.exists() else ""}
        raise NotFound(f"no route GET {path}")

    def post(self, path: str, body: dict) -> object:
        parts = [unquote(p) for p in path.strip("/").split("/")][1:]
        if len(parts) == 3 and parts[:2] == ["mcp", "plugins"]:
            return mcp_plugin_action(self.machine_mcp(), self.mcp_plugins(), parts[2], body, project=False)
        if parts and parts[0] == "mcp":
            return mcp_action(
                self.machine_mcp(), parts[1:], {**body, "scope": "user"} if len(parts) == 1 else body,
                secrets=self.secrets, client=self.mcp_registry_client(), envs=(self.env,), key="machine",
            )  # fmt: skip
        if parts == ["pairing", "start"]:
            from .device_auth import DeviceAuthStore, pairing_view

            public_host = str(body.get("publicHost") or body.get("host") or self.env.get("ORCH_PUBLIC_HOST") or "")
            store = DeviceAuthStore(self.home / "orch.db")
            challenge = store.start_pairing(public_host, self.port)
            return pairing_view(challenge)
        if parts == ["push", "subscribe"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore
            from .web_push import subscribe_view

            store = DeviceAuthStore(self.home / "orch.db")
            from .request_context import get_request_ctx

            device_id = store.verify_token(cookie_value(get_request_ctx().cookie))
            if not device_id:
                raise CodedError("api.error.auth.required")
            return subscribe_view(self, device_id, body)
        if parts == ["push", "unsubscribe"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore
            from .request_context import get_request_ctx
            from .web_push import unsubscribe_view

            store = DeviceAuthStore(self.home / "orch.db")
            device_id = store.verify_token(cookie_value(get_request_ctx().cookie))
            if not device_id:
                raise CodedError("api.error.auth.required")
            return unsubscribe_view(self, device_id, body)
        if parts == ["push", "preferences"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore
            from .request_context import get_request_ctx
            from .web_push import preferences_update

            store = DeviceAuthStore(self.home / "orch.db")
            device_id = store.verify_token(cookie_value(get_request_ctx().cookie))
            if not device_id:
                raise CodedError("api.error.auth.required")
            return preferences_update(self, device_id, body)
        if parts == ["pairing", "claim"]:
            from .api_auth import client_host
            from .device_auth import DeviceAuthStore, device_view
            from .request_context import get_request_ctx

            store = DeviceAuthStore(self.home / "orch.db")
            ctx = get_request_ctx()
            peer = ctx.peer
            forwarded = ctx.forwarded
            token, session = store.claim_pairing(
                str(body.get("pairingId") or ""),
                str(body.get("code") or ""),
                str(body.get("label") or ""),
                client_key=client_host(peer, forwarded),
            )
            return {"device": device_view(session), "_deviceToken": token}
        if parts == ["devices", "revoke"]:
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore

            store = DeviceAuthStore(self.home / "orch.db")
            target = str(body.get("deviceId") or "").strip()
            if not target:
                raise CodedError("api.error.generic")
            from .request_context import get_request_ctx, invoke_revoke_auth_barrier

            invoke_revoke_auth_barrier()
            ctx = get_request_ctx()
            if ctx.auth == "device":
                caller = store.verify_token(cookie_value(ctx.cookie))
                if not caller or caller != target:
                    raise CodedError("device.revoke_forbidden")
            store.revoke_device(target)
            return {"ok": True}
        if parts == ["devices", "sign-out"]:
            # Signs this paired device out: revokes its own server-side session. The response clears the cookie.
            from .api_auth import cookie_value
            from .device_auth import DeviceAuthStore
            from .request_context import get_request_ctx

            ctx = get_request_ctx()
            if ctx.auth == "device":
                store = DeviceAuthStore(self.home / "orch.db")
                current = store.verify_token(cookie_value(ctx.cookie))
                if current:
                    store.revoke_device(current)
            return {"ok": True}
        if parts == ["rag", "scaffold"]:
            return rag_global_scaffold_view(body, self)
        if parts == ["projects"]:
            me = self._me()
            return self.project_view(
                self.projects.open(str(body.get("path") or ""), me.get("email", ""), me.get("name", ""))
            )
        if parts == ["update"]:
            chosen = [self.project(str(p)) for p in body.get("projects") or []]
            try:
                job = self.updater.start(
                    [
                        {"id": p.id, "name": p.name, "path": p.path}
                        for p in chosen
                        if (Path(p.path) / ".orch").is_dir() and not project_files.is_studio_source(Path(p.path))
                    ]
                )
            except RuntimeError as error:
                raise FlowError(str(error)) from error
            return job.view()
        if parts[:1] == ["terminals"]:  # the developer's own shells: never gated, with or without a project
            return self.terminal_action(parts[1:], body)
        if parts == ["models", "check"]:
            from .cli import _probe_model

            models = self.machine_models()
            models.check(_probe_model(models._c))
            return models.view(with_stats=False)
        if parts == ["models"]:  # Settings: the developer's choice on this machine, for every project
            return self.machine_models().change(
                "mine",
                body.get("mode") or None,
                body.get("fixed") or None,
                body.get("skill") or None,
                body.get("model") or None,
                reset=bool(body.get("reset")),
            )
        if parts == ["notifications", "read"]:
            from .notifications import notifications_mark_read

            return notifications_mark_read(self, body)
        if parts == ["profile"]:
            c = self.profile_container(body.get("project"))
            name, email = body.get("name"), body.get("email")
            return c.profile().change(
                None if name is None else str(name),
                None if email is None else str(email),
                everywhere=body.get("scope") != "repo",
                avatar=body.get("avatar") or None,
                remove_avatar=bool(body.get("removeAvatar")),
            )
        if parts == ["sprints"]:
            c = self.machine_container()
            sprint = c.sprints().add(
                str(body.get("id") or "") or None,
                body.get("start") or None,
                body.get("end") or None,
                int(body["days"]) if body.get("days") else None,
                str(body.get("name") or "") or None,
                str(body.get("goal") or ""),
                [str(d) for d in body.get("off") or []],
            )
            return {**self.sprints_view(c), "created": sprint.id}
        if len(parts) >= 2 and parts[0] == "sprints":
            return self.sprint_action(None, parts[1], parts[2:], body)
        if len(parts) < 2 or parts[0] != "projects":
            raise NotFound(f"no route POST {path}")
        pid, rest = parts[1], parts[2:]
        root = Path(self.project(pid).path)
        if rest == ["health"]:
            c = self.container(pid)
            only = {str(k) for k in body.get("only") or []} or None
            accepted = {str(k) for k in body.get("accept") or []}
            c.health().check(fix=bool(body.get("fix")), confirm=lambda question: "sprint" in accepted, only=only)
            return self.health_view(self.container(pid))
        if rest not in UNGATED_POSTS and (root / ".orch").is_dir():
            blocked = self.container(pid).health().blocked()
            if blocked is not None:
                raise Blocked(blocked)
        if rest == ["forget"]:
            self.projects.forget(pid)
            return {"ok": True}
        if rest == ["relocate"]:
            path = str(body.get("path") or "")
            if not path.strip():
                raise FlowError("inform the new folder path")
            try:
                updated = self.projects.relocate(pid, path)
            except ValueError as error:
                raise FlowError(str(error)) from error
            return self.project_view(updated)
        if rest == ["editor"]:
            used = workspace.open_in_editor(root, str(body.get("path") or ""), body.get("line"), self.env)
            return {"editor": used}
        if rest == ["init"]:
            return self._init(pid, root)
        if rest == ["files"]:
            return self._update_files(pid, root)
        if rest == ["reveal"]:
            try:
                return {"opened": workspace.reveal(root)}
            except OSError as error:
                raise CodedError("project.reveal_failed") from error
        if rest == ["init", "analyze"]:
            return self._analyze(pid, root)
        if rest == ["init", "stop"]:
            self.runs.stop(pid, INIT)
            return self.init_status(pid, root)
        c = self.container(pid)
        if rest == ["rag", "index"]:
            return rag_index_view(root, self.container(pid).mcp())
        if rest == ["rag", "sync"]:
            return rag_sync_view(root, self.container(pid).mcp())
        if rest == ["rag", "documents"]:
            return rag_document_upload_view(root, body, self.container(pid).mcp())
        if rest == ["rag", "ingest"]:
            return rag_ingest_webhook_view(root, body, self.container(pid).mcp())
        if rest == ["rag", "sources"]:
            return rag_add_source_view(root, body, self.container(pid).mcp())
        if rest == ["rag", "expose"]:
            return rag_expose_post_view(
                root,
                body,
                self.secrets,
                self.container(pid).mcp(),
                self.env,
            )
        if rest == ["rag", "gaps"]:
            return rag_gap_action_view(root, body)
        if rest == ["rag", "enable"]:
            return rag_enable_view(root, self.container(pid).mcp())
        if rest == ["rag", "disable"]:
            return rag_disable_view(root, self.container(pid).mcp())
        if rest == ["rag", "scaffold"]:
            return rag_scaffold_view(root, body, container=c)
        if len(rest) == 2 and rest[0] == "knowledge":
            return self._knowledge(pid, root, c, rest[1], body)
        if len(rest) == 3 and rest[:2] == ["mcp", "plugins"]:
            return mcp_plugin_action(c.mcp(), self.mcp_plugins(), rest[2], body, project=True)
        if rest and rest[0] == "mcp":
            return mcp_action(c.mcp(), rest[1:], body, secrets=self.secrets, client=self.mcp_registry_client(),
                              envs=(self.env, c.env), key=pid)  # fmt: skip
        if rest == ["git", "message"]:
            return self._commit_message(pid, root, c, body)
        if len(rest) == 2 and rest[0] == "git":
            return self._git_action(root, rest[1], body, c)
        if rest == ["sessions"]:
            self._new_work_allowed(c)
            developer = c.vcs.user_name() or "desenvolvedor"
            first = " ".join(str(body.get("text") or "").split())
            session = c.sessions().open(
                str(body.get("title") or "") or (first[:70] + ("…" if len(first) > 70 else "")),
                developer,
                (body.get("card") or "").upper() or None,
                (body.get("task") or "").upper() or None,
            )
            if str(body.get("text") or "").strip():
                self._say(pid, root, session, str(body["text"]))
            return self.session_view(pid, root, session)
        if len(rest) == 3 and rest[0] == "sessions":
            return self._session_action(pid, root, c, rest[1].upper(), rest[2], body)
        if rest == ["models"]:
            return c.model_choices().change(
                str(body.get("scope") or "mine"),
                body.get("mode") or None,
                body.get("fixed") or None,
                body.get("skill") or None,
                body.get("model") or None,
                reset=bool(body.get("reset")),
            )
        if rest == ["models", "check"]:
            from .cli import _probe_model

            c.model_choices().check(_probe_model(c))
            return c.model_choices().view()
        if rest == ["sprints"]:
            sprint = c.sprints().add(
                str(body.get("id") or "") or None,
                body.get("start") or None,
                body.get("end") or None,
                int(body["days"]) if body.get("days") else None,
                str(body.get("name") or "") or None,
                str(body.get("goal") or ""),
                [str(d) for d in body.get("off") or []],
            )
            return {**self.sprints_view(c), "created": sprint.id}
        if len(rest) >= 2 and rest[0] == "sprints":
            return self.sprint_action(pid, rest[1], rest[2:], body)
        if rest == ["cards"]:
            self._new_work_allowed(c)
            card = self.card_id(str(body.get("id") or ""))
            files = []
            for item in body.get("attachments") or []:
                try:
                    files.append((str(item.get("name") or "attachment"), base64.b64decode(str(item.get("data") or ""))))
                except (ValueError, AttributeError) as error:
                    raise FlowError(f"attachment {item!r:.60} is not valid base64") from error
            c.create_task().execute(
                card,
                str(body.get("title") or ""),
                str(body.get("type") or "feature"),
                body.get("severity") or None,
                str(body.get("description") or ""),
                files,
                body.get("size") or None,
                str(body.get("sprint") or "") or None,
            )
            if body.get("start"):
                self.runs.start(pid, root, card, self.run_env())
            return c.studio().summary(card)
        if len(rest) != 3 or rest[0] != "cards":
            raise NotFound(f"no route POST {path}")
        card, action = self.card_id(rest[1]), rest[2]
        handler = getattr(self, f"_{action.replace('-', '_')}", None)
        if handler is None or action.startswith("_"):
            raise NotFound(f"unknown action {action}")
        handler(pid, root, c, card, body)
        return {"ok": True, "card": c.studio().summary(card) if action != "run" else None}

    # ---------------------------------------------------------------- knowledge
    def _knowledge(self, pid: str, root: Path, c: Container, action: str, body: dict) -> dict:
        """ADRs, rules and memories: a developer creates, accepts, removes; the agent only proposes (generate)."""
        kb = c.knowledge()
        developer = c.vcs.user_name() or "desenvolvedor"
        text = lambda key: str(body.get(key) or "")
        if action == "generate":
            focus = text("focus")
            self.runs.start(
                pid,
                root,
                KNOWLEDGE,
                self.run_env(),
                ["knowledge", "generate", "--no-input"] + (["--focus", focus] if focus else []),
            )
        elif action == "stop":
            self.runs.stop(pid, KNOWLEDGE)
        elif action == "add":
            kb.create(
                text("kind"),
                text("title"),
                text("text"),
                text("paths"),
                developer,
                text("context"),
                text("consequences"),
                text("alternatives"),
                text("supersedes"),
            )
        elif action == "accept":
            kb.accept(text("id"), developer)
        elif action == "discard":
            kb.discard(text("id"))
        elif action == "remove":
            kb.remove(text("kind"), text("id"))
        elif action == "status":
            kb.set_status(text("id"), text("status"))
        elif action == "promote":
            card, decision = self.card_id(text("card")), text("decision").upper()
            if decision in kb.adr_of(card):
                raise FlowError(f"{decision} is already {kb.adr_of(card)[decision]}")
            task = c.repo.load(card)
            item = task.decisions().get(decision)
            if item is None:
                raise FlowError(f"{decision} is not a decision of {card}")
            line = re.sub(r"^[-*]\s+\*\*DECISION-\d+\*\*\s*(\([^)]*\)\s*)?", "", item.line).replace("[ADR]", "").strip()
            why = re.split(r"\bMotivo\s*:\s*", line, maxsplit=1)
            decided, reason = why[0].strip(), (why[1].strip() if len(why) > 1 else "")
            title = (
                text("title") or re.split(r"(?<=[.;:])\s", re.sub(r"`", "", decided), maxsplit=1)[0].rstrip(".;:")[:90]
            )
            entry = task.entry
            context = (
                f"Veio do card {card}"
                + (f" ({entry.get('title')})" if entry and entry.get("title") else "")
                + f", {decision} da análise técnica."
            )
            analysis = task.doc(ArtifactKind.ANALYSIS)
            discarded = [
                l.strip() for l in (analysis.section("Alternativas descartadas") if analysis else []) if decision in l
            ]
            kb.create(
                "adr",
                title,
                decided,
                source=f"{card} {decision}",
                context=context,
                consequences=reason,
                alternatives="\n".join(discarded),
            )
        else:
            raise NotFound(f"unknown knowledge action {action}")
        return {"ok": True, **kb.snapshot(), "running": self.runs.running(pid, KNOWLEDGE)}

    # ---------------------------------------------------------------- actions
    ANALYZED = ("project", "architecture", "conventions")

    def _init(self, pid: str, root: Path) -> dict:
        """What orch init --claude does from a terminal: prepare the repository and link it to Claude Code now,
        then let the init skill read the code in the background (it takes minutes) and fill AGENTS.md and
        .orch/context/. The studio shows its progress; nothing waits for it."""
        package_parent = str(Path(__file__).resolve().parents[2])
        code = "import sys; from orchstudio.interface.cli import main; sys.exit(main())"
        env = {**self.env, "PYTHONPATH": package_parent}
        if not (root / ".git").exists():  # Start project on a folder without git: the developer asked for it
            git = subprocess.run(
                ["git", "init", "-q", "-b", "main"], cwd=root, capture_output=True, text=True, timeout=60
            )
            if git.returncode != 0:
                raise FlowError(git.stderr.strip() or "git init failed")
        proc = subprocess.run(
            [sys.executable, "-c", code, "init", "--claude", "--no-input", "--no-analysis"],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=300,
            env=env,
        )
        if proc.returncode != 0:
            raise FlowError((proc.stderr or proc.stdout).strip()[-2000:] or "orch init failed")
        # then what the doctor fixes alone (and the partial fixes: starting the project is the confirmation);
        # what is left shows on the project's card and in its health
        subprocess.run(
            [sys.executable, "-c", code, "doctor", "--fix", "--yes", "--no-input"],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=300,
            env=env,
        )
        status = self.init_status(pid, root)
        if status["needed"] and status["agent"]:
            self._analyze(pid, root)
            status = self.init_status(pid, root)
        return {"ok": True, "output": proc.stdout[-4000:], **status}

    def _analyze(self, pid: str, root: Path) -> dict:
        if not (root / ".orch").is_dir():
            raise CodedError("project.not_prepared")
        status = self.init_status(pid, root)
        if not status["agent"]:
            raise CodedError("project.init.claude_not_installed")
        if self.runs.running(pid, INIT):
            return {**status, "ok": True, "alreadyRunning": True}
        self.runs.start(pid, root, INIT, self.run_env(), ["init", "--claude", "--no-input"])
        return {**self.init_status(pid, root), "ok": True, "alreadyRunning": False}

    def summary(self, pid: str) -> dict:
        """The numbers of the project's card on the Projects screen. The stack is read once in 10 minutes."""
        from .project_summary import summary

        cache = self.__dict__.setdefault("_stacks", {})
        at, stack = cache.get(pid, (0.0, ""))
        fresh = time.time() - at < 600
        out = summary(self.container(pid), stack=not fresh)
        if fresh:
            out["stack"] = stack
        else:
            cache[pid] = (time.time(), out["stack"])
        return out

    @staticmethod
    def _new_work_allowed(c) -> None:
        """A new card or session waits for the project's health, the context for the agents included."""
        health = c.health()
        stopped = health.blocked()
        if stopped is not None:
            raise Blocked(stopped)
        blocked = health.blocks_work()
        if blocked is not None:
            raise CodedError("project.context.required")

    def _me(self) -> dict:
        try:
            return self.profile_container(None).profile().view()
        except Exception:
            return {}

    def project_view(self, project: workspace.Project) -> dict:
        """A project for the list: where it is, and how many Orch Studio files an update would bring."""
        view = project.to_dict()
        root = Path(project.path)
        view["files_outdated"] = len(project_files.outdated(root)) if view["initialized"] else 0
        return view

    def _update_files(self, pid: str, root: Path) -> dict:
        """orch init --update-files in one project: its skills, templates and subagents become this orch's."""
        if not (root / ".orch").is_dir():
            raise CodedError("project.not_prepared")
        code = "import sys; from orchstudio.interface.cli import main; sys.exit(main())"
        proc = subprocess.run(
            [sys.executable, "-c", code, "init", "--update-files", "--no-input"],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=300,
            env={**self.env, "ORCH_NO_INDEX": "1", "PYTHONPATH": str(Path(__file__).resolve().parents[2])},
        )
        if proc.returncode != 0:
            raise CodedError("project.update_files_failed")
        return self.project_view(self.project(pid))

    def restart(self) -> None:
        """Comes back on the code just installed: the same process, port and key (the page reconnects by itself)."""
        args = [
            sys.executable,
            "-c",
            "import sys; from orchstudio.interface.cli import main; sys.exit(main())",
            "serve",
            "--port",
            str(self.port),
            "--no-open",
        ] + (["--desktop"] if self.desktop else [])
        env = {**os.environ, TOKEN_VAR: self.token, "PYTHONPATH": updates.PACKAGE_PARENT}
        sys.stdout.flush()
        sys.stderr.flush()
        os.execve(sys.executable, args, env)

    def sprint_action(self, pid: str | None, sprint_id: str, action: list[str], body: dict) -> dict:
        """Edit (no action), remove or close a sprint. Close moves the open cards chosen to another sprint first."""
        from ..domain.sprints import card_sprint
        from .sprint_report import report

        c = self.container(pid) if pid else self.machine_container()
        cards: dict[str, list[str]] = {}
        card_home: dict[str, Container] = {}
        for project in self.projects.all():
            pc = self.container(project.id)
            for card in pc.repo.cards():
                cards.setdefault(card_sprint(pc.events.read(card)), []).append(card)
                card_home[card] = pc
        sprints = c.sprints()
        if not action:
            days = body.get("days")
            new, moved = sprints.edit(
                sprint_id,
                cards,
                name=body.get("name"),
                start=body.get("start") or None,
                end=body.get("end") or None,
                days=int(days) if days else None,
                goal=body.get("goal"),
                off=None if body.get("off") is None else [str(d) for d in body["off"]],
            )
            return {
                **report(c, studio=self),
                "moved": [{"id": a.id, "from": f"{a.start}..{a.end}", "to": f"{b.start}..{b.end}"} for a, b in moved],
            }
        if action == ["remove"]:
            sprints.remove(sprint_id, sorted(cards.get(sprint_id, [])))
            return report(c, studio=self)
        if action == ["close"]:
            target = str(body.get("to") or "")
            chosen = [str(x) for x in body.get("cards") or []]
            for card in chosen:
                if card not in cards.get(sprint_id, []):
                    raise ValueError(f"card {card} is not in sprint {sprint_id}")
                card_home[card].move_to_sprint().execute(card, target, f"sprint {sprint_id} closed")
            sprints.close(sprint_id)
            return {**report(c, studio=self), "movedCards": chosen, "to": target}
        raise NotFound(f"no sprint action {'/'.join(action)}")

    @staticmethod
    def sprints_view(c: Container) -> dict:
        from ..application.use_cases.developers import today
        from ..domain.sprints import card_sprint

        day = today(c.clock)
        calendar = c.sprints().calendar()
        cards = {card: card_sprint(c.events.read(card)) for card in c.repo.cards()}
        current = calendar.current(day)
        following = calendar.following(day)
        return {
            "current": current.id if current else None,
            "next": {"id": following[0], "start": following[1].isoformat(), "days": following[2]},
            "sprints": [
                {
                    **s.to_dict(),
                    "workingDays": s.working_days(),
                    "day": s.day_of(day),
                    "state": "current" if s.contains(day) else ("ended" if s.last < day else "planned"),
                    "cards": sorted(card for card, x in cards.items() if x == s.id),
                }
                for s in calendar.sprints
            ],
        }

    def init_status(self, pid: str, root: Path) -> dict:
        """How far the project is prepared: linked to Claude Code, the code read, what AGENTS.md still misses."""
        import shutil

        from ..infrastructure.project_scanner import FileProjectScanner

        prepared = (root / ".orch").is_dir()
        empty = [b for b in self.container(pid).agents.empty_blocks()] if prepared else []
        has_code = prepared and not FileProjectScanner(root).scan().empty
        log = root / ".orch" / "cache" / "runs" / f"{INIT}.log"
        running = self.runs.running(pid, INIT)
        needed = bool(has_code and any(b in self.ANALYZED for b in empty))
        analyzed = bool(prepared and not running and not needed)
        command = (
            (self.container(pid).config.orchestrator["agent"]["command"] or ["claude"])[0] if prepared else "claude"
        )
        return {
            "prepared": prepared,
            "claude": (root / "CLAUDE.md").exists() and (root / ".claude").is_dir(),
            "empty": empty,
            "needed": needed,
            "analyzed": analyzed,
            "agent": bool(shutil.which(command)),
            "running": running,
            "log": log.read_text(encoding="utf-8", errors="replace")[-3000:] if log.exists() else "",
        }

    def _commit(self, pid, root, c, card, body):
        c.commit_changes().execute(
            card, c.vcs.user_name() or "unknown", str(body.get("message") or "") or None, via="Orch Studio"
        )
        if body.get("continue"):
            self.runs.start(pid, root, card, self.run_env())

    def _commit_message(self, pid: str, root: Path, c: Container, body: dict) -> dict:
        """A commit message in the flow's pattern for what would be committed now (the ✨ of the commit box)."""
        from ..infrastructure import commit_message

        session = str(body.get("session") or "").upper() or None
        pending = []
        if not session:
            for card in c.studio().board():
                found = c.commit_changes().pending(str(card.get("id") or ""))
                if found:
                    pending.append(found.message)
        command = list(c.config.orchestrator["agent"]["command"] or [])
        return commit_message.suggest(
            root, command, {**self.env, **(c.config.orchestrator["agent"].get("env") or {})}, session, pending
        )

    def _git_action(self, root: Path, action: str, body: dict, c: Container | None = None) -> dict:
        """The developer's own source control actions, from the panel; nothing here runs for an agent."""
        panel, paths = GitPanel(root), [str(p) for p in body.get("paths") or []]
        try:
            if action == "stage":
                panel.stage_all() if body.get("all") else panel.stage(paths)
            elif action == "unstage":
                panel.unstage_all() if body.get("all") else panel.unstage(paths)
            elif action == "discard":
                panel.discard(paths)
            elif action == "push":
                panel.push()
            elif action == "commit":
                message = str(body.get("message") or "")
                sha = panel.commit(message, bool(body.get("all")), bool(body.get("amend")))
                if body.get("push"):
                    panel.push()
                cited = re.match(r"#(SESSION-\d+)\b", message.strip())
                if c is not None and cited:  # a session's commit made from the panel counts for the session
                    try:
                        c.sessions().record_commit(
                            cited.group(1), sha, message.strip(), c.vcs.user_name() or "desenvolvedor"
                        )
                    except (FlowError, NotFound, OSError, KeyError):
                        pass
                return {**panel.status(), "log": panel.log(40), "committed": sha}
            else:
                raise NotFound(f"unknown git action {action}")
        except GitError as error:
            raise FlowError(str(error)) from error
        return {**panel.status(), "log": panel.log(40)}

    @staticmethod
    def worktree(root: Path) -> dict:
        """What is changed and not committed, with the diff of each file and whether it is staged."""
        from ..application.use_cases.dossier import describe_file
        from ..infrastructure.change_source import GitChangeSource

        source = GitChangeSource(root)
        codes, change = source.status(), source.working_tree()
        files = [
            {**describe_file(path, before, after), "code": codes.get(path, "")}
            for path, (before, after) in change.files.items()
        ]
        return {"files": files, "binary": change.binary}

    # ---------------------------------------------------------------- sessions
    def session_view(self, pid: str, root: Path, session: str) -> dict:
        chat = self.container(pid).sessions()
        if not FileSessionStore(root).exists(session):
            raise NotFound(f"no session {session}")
        running = self.runs.running(pid, session)
        return {
            **chat.view(session),
            "running": running,
            "live": [i for i in live_history(root, session, 2000) if i.get("event") != "start"] if running else [],
        }

    def _say(self, pid: str, root: Path, session: str, text: str) -> None:
        if not text.strip():
            raise FlowError("write what the agent should do")
        self.runs.start(pid, root, session, self.run_env(), ["session", "say", session, "--text", text])

    def _session_action(self, pid: str, root: Path, c: Container, session: str, action: str, body: dict) -> dict:
        if not FileSessionStore(root).exists(session):
            raise NotFound(f"no session {session}")
        developer = c.vcs.user_name() or "desenvolvedor"
        if action == "say":
            self._say(pid, root, session, str(body.get("text") or ""))
        elif action == "stop":
            self.runs.stop(pid, session)
        elif action == "commit":
            c.sessions().commit(session, developer, str(body.get("message") or ""))
        elif action == "close":
            c.sessions().close(session, developer)
        else:
            raise NotFound(f"unknown session action {action}")
        return self.session_view(pid, root, session)

    @staticmethod
    def _model_args(card: str, body: dict) -> list[str] | None:
        """A developer's model for this run only ("auto" or nothing: the settings)."""
        model = str(body.get("model") or "")
        if not model or model == "auto":
            return None
        if model not in ("haiku", "sonnet", "opus", "fable"):
            raise FlowError("model is haiku, sonnet, opus, fable or auto")
        return ["run", card, "--model", model]

    def _run(self, pid, root, c, card, body):
        self.runs.start(pid, root, card, self.run_env(), self._model_args(card, body))

    def _retry(self, pid, root, c, card, body):
        c.control_workflow().retry(card, c.vcs.user_name() or "unknown")  # a developer looked: the failures reset
        self.runs.start(pid, root, card, self.run_env(), self._model_args(card, body))

    def _reopen(self, pid, root, c, card, body):
        c.reopen_question().execute(card, str(body.get("question") or ""), body.get("artifact") or None)

    def _cancel(self, pid, root, c, card, body):
        developer = c.vcs.user_name() or "unknown"
        control = c.control_workflow()
        control.cancel(card, developer)  # a run outside the studio stops at its next activity
        if self.runs.stop(pid, card):  # a run of the studio stops now
            control.stopped(card, developer)

    def _answer(self, pid, root, c, card, body):
        c.answer_question().execute(
            card, str(body.get("question") or ""), str(body.get("text") or ""), False, body.get("artifact") or None
        )

    def _approve(self, pid, root, c, card, body):
        targets = body.get("targets") or [body.get("target")]
        for target in targets:
            c.approve().execute(card, target or None, agent_session=False, via=VIA)

    def _reject(self, pid, root, c, card, body):
        if not str(body.get("reason") or "").strip():
            raise FlowError("say why it goes back")
        c.reject().execute(card, str(body.get("target") or ""), str(body["reason"]))

    def _reassign_owner(self, pid, root, c, card, body):
        from ..application.use_cases.card_owner import ReassignCardOwner

        email = str(body.get("email") or body.get("owner") or "").strip()
        reason = str(body.get("reason") or "")
        ReassignCardOwner(c.repo, c.events, c.vcs, c.clock).execute(card, email, reason)

    def _verdict(self, pid, root, c, card, body):
        c.decide().verdict(card, str(body.get("verdict") or ""), str(body.get("reason") or ""), VIA)

    def _accept(self, pid, root, c, card, body):
        c.decide().accept(
            card, [str(f).upper() for f in body.get("findings") or []], str(body.get("reason") or ""), VIA
        )

    def _fix(self, pid, root, c, card, body):
        c.decide().fix(
            card,
            [str(f).upper() for f in body.get("findings") or []],
            str(body.get("reason") or ""),
            c.control_workflow(),
        )

    def _deploy(self, pid, root, c, card, body):
        c.rollout().deploy(
            card,
            str(body.get("env") or ""),
            str(body.get("version") or ""),
            str(body.get("flag") or ""),
            str(body.get("rollout") or ""),
            str(body.get("pipeline") or ""),
            VIA,
        )

    def _validate(self, pid, root, c, card, body):
        c.rollout().validate(
            card,
            [str(i) for i in body.get("items") or []],
            bool(body.get("ok", True)),
            str(body.get("evidence") or ""),
            str(body.get("note") or ""),
            VIA,
        )

    # ---------------------------------------------------------------- pages
    def review(self, pid: str, card: str) -> dict:
        """The review of a card as the studio shows it: the change, its tests, findings, history and costs."""
        from ..application.use_cases.dossier import BuildDossier
        from ..infrastructure.change_source import GitChangeSource

        c = self.container(pid)
        d = BuildDossier(c.repo, GitChangeSource(c.config.root), c.clock).execute(self.card_id(card))
        keep = (
            "path",
            "status",
            "before",
            "after",
            "ops",
            "added",
            "removed",
            "steps",
            "criteria",
            "tests",
            "findings",
            "issues",
            "uncommitted",
            "in_plan",
            "commits",
        )
        economics = d["economics"]
        return {
            "how": d["how"],
            "base": d["base"],
            "head": d["head"],
            "metrics": d["metrics"],
            "commits": d["commits"],
            "binary": d["binary"],
            "uncommitted": d["uncommitted"],
            "summary": d["summary"],
            "flow": d["flow"],
            "verdict": d["verdict"],
            "files": [{k: f[k] for k in keep} for f in d["files"]],
            "steps": d["steps"],
            "criteria": d["criteria"],
            "tests": d["tests"],
            "findings": d["findings"],
            "issues": d["issues"],
            "timeline": d["timeline"],
            "prompts": [
                {k: a[k] for k in ("name", "step", "title", "status", "text")}
                for a in d["artifacts"]
                if a["kind"] == "prompt"
            ],
            "costs": {
                "summary": economics["summary"],
                "waits": economics["waits"],
                "terminal": _terminal_usage(c, self.card_id(card)),
                "activities": [
                    {
                        k: a[k]
                        for k in (
                            "key",
                            "skill",
                            "step",
                            "phase",
                            "start",
                            "end",
                            "seconds",
                            "ok",
                            "attempt",
                            "cost",
                            "tokens_in",
                            "tokens_out",
                            "rework",
                            "cause",
                            "model",
                        )
                    }
                    for a in economics["activities"]
                ],
            },
        }

    def index_html(self) -> str:
        page = WEB_DIR / "index.html"
        if not page.exists():
            return (
                "<!doctype html><meta charset=utf-8><title>Orch Studio</title><body style='font-family:system-ui;"
                "background:#09090B;color:#F4F4F5;padding:40px'><h1>Orch Studio</h1><p>The web app is not built "
                "in this install. Run <code>npm ci && npm run build</code> in web/ and reinstall orch.</p>"
            )
        return page.read_text(encoding="utf-8")  # the token arrives only in the link printed in the terminal


class StudioHTTPServer(ThreadingHTTPServer):
    """The browser drops idle keep-alive and event-stream connections all the time (tab closed, reload, sleep).
    That is normal, not an error: only real failures reach the terminal."""

    daemon_threads = True

    def handle_error(self, request, client_address):
        error = sys.exc_info()[1]
        if isinstance(error, (ConnectionResetError, BrokenPipeError, ConnectionAbortedError, TimeoutError)):
            return
        super().handle_error(request, client_address)


# What the studio may still do while orch doctor has pending items: fix them (health, init, files, sprints), and the
# housekeeping that runs no flow command.
UNGATED_POSTS = (
    ["health"],
    ["init"],
    ["init", "analyze"],
    ["init", "stop"],
    ["files"],
    ["forget"],
    ["editor"],
    ["reveal"],
    ["sprints"],
)


def make_handler(studio: Studio):

    class Handler(BaseHTTPRequestHandler):
        server_version = f"orch-studio/{VERSION}"

        def log_message(self, fmt, *args):  # quiet: the terminal shows only errors
            if str(args[1] if len(args) > 1 else "").startswith("5"):
                sys.stderr.write("orch serve: " + fmt % args + "\n")

        # ------------------------------------------------------------ plumbing
        def _send(self, status: int, body: bytes, ctype: str, extra: dict | None = None) -> None:
            headers = dict(extra or {})
            cache_control = headers.pop("Cache-Control", "no-store")
            self.send_response(status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", cache_control)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            for k, v in headers.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _json(self, status: int, data, extra: dict | None = None) -> None:
            payload = data
            headers = dict(extra or {})
            if isinstance(data, dict) and "_deviceToken" in data:
                from .api_auth import device_cookie_secure
                from .device_auth import COOKIE_NAME, SESSION_SECONDS

                token = data["_deviceToken"]
                payload = {k: v for k, v in data.items() if k != "_deviceToken"}
                secure = device_cookie_secure(
                    peer=self.client_address[0],
                    forwarded_proto=self.headers.get("X-Forwarded-Proto"),
                )
                cookie = f"{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_SECONDS}"
                if secure:
                    cookie += "; Secure"
                headers["Set-Cookie"] = cookie
            self._send(
                status,
                json.dumps(payload, ensure_ascii=False, default=str).encode(),
                "application/json",
                headers or None,
            )

        def _api_request_auth(self, path: str, query: dict) -> tuple[bool, str | None]:
            from .api_auth import AuthMode, authorize

            path_key = path.rstrip("/")
            if path_key == "/api/pairing/claim" and self.command == "POST":
                return True, None
            if path_key == "/api/push/vapid-public" and self.command == "GET":
                return True, None
            mode: AuthMode | None = authorize(
                studio,
                method=self.command,
                path=path,
                host_header=self.headers.get("Host", ""),
                peer=self.client_address[0],
                forwarded=self.headers.get("X-Forwarded-For"),
                token_header=self.headers.get("X-Orch-Token"),
                query_token=query.get("token"),
                cookie_header=self.headers.get("Cookie"),
            )
            if mode is None:
                return False, None
            return True, mode

        def _request_scope_kwargs(self, auth: str | None) -> dict:
            return {
                "lang": str(self.headers.get("X-Orch-Lang") or "").lower()[:2],
                "peer": self.client_address[0],
                "forwarded": self.headers.get("X-Forwarded-For"),
                "cookie": self.headers.get("Cookie"),
                "auth": auth,
            }

        def _query(self) -> tuple[str, dict]:
            url = urlparse(self.path)
            values = parse_qs(url.query, keep_blank_values=True)
            if url.path.rstrip("/").startswith("/api/terminals/journal"):  # repeated filters: lists
                return url.path, {k: v if k in JOURNAL_LIST_PARAMS else v[-1] for k, v in values.items()}
            return url.path, {k: v[-1] for k, v in parse_qs(url.query).items()}

        def _guarded(self, action) -> None:
            from .api_dispatch import map_api_error

            try:
                self._json(HTTPStatus.OK, action())
            except BaseException as error:
                status, payload = map_api_error(error)
                self._json(status, payload)

        # ------------------------------------------------------------ verbs
        def do_GET(self):
            from .request_context import request_scope

            path, query = self._query()
            if path.startswith("/api/"):
                ok, auth = self._api_request_auth(path, query)
                if not ok:
                    from .api_auth import forbidden_body

                    return self._json(HTTPStatus.FORBIDDEN, forbidden_body())
                with request_scope(**self._request_scope_kwargs(auth)):
                    stream = re.match(r"^/api/projects/([^/]+)/stream$", path)
                    if stream:
                        return self._stream(stream.group(1), query.get("card"))
                    return self._guarded(lambda: studio.get(path, query))
            if self.headers.get("Host", "") not in _hosts(studio):
                return self._send(HTTPStatus.FORBIDDEN, b"forbidden", "text/plain")
            self._static(path)

        def do_POST(self):
            from .request_context import request_scope

            path, query = self._query()
            if not path.startswith("/api/"):
                from .api_auth import forbidden_body

                return self._json(HTTPStatus.FORBIDDEN, forbidden_body())
            ok, auth = self._api_request_auth(path, query)
            if not ok:
                from .api_auth import forbidden_body

                return self._json(HTTPStatus.FORBIDDEN, forbidden_body())
            length = min(int(self.headers.get("Content-Length") or 0), 30_000_000)
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
            except json.JSONDecodeError:
                return self._json(HTTPStatus.BAD_REQUEST, {"error": "invalid JSON"})
            with request_scope(**self._request_scope_kwargs(auth)):
                self._guarded(lambda: studio.post(path, body if isinstance(body, dict) else {}))

        # ------------------------------------------------------------ static and stream
        def _static(self, path: str) -> None:
            from .web_cache import web_file_etag, web_path_cache_control

            norm = "/" + path.lstrip("/")
            if path in ("", "/") or "." not in path.rsplit("/", 1)[-1]:
                html = studio.index_html().encode()
                extra = {
                    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; "
                    "style-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'self'; worker-src 'self'",
                    "Cache-Control": "no-cache",
                }
                return self._send(HTTPStatus.OK, html, "text/html; charset=utf-8", extra)
            target = (WEB_DIR / path.lstrip("/")).resolve()
            if WEB_DIR.resolve() not in target.parents or not target.is_file():
                return self._send(HTTPStatus.NOT_FOUND, b"not found", "text/plain")
            types = {
                ".js": "text/javascript; charset=utf-8",
                ".css": "text/css",
                ".svg": "image/svg+xml",
                ".png": "image/png",
                ".woff2": "font/woff2",
                ".json": "application/json",
                ".ico": "image/x-icon",
                ".webmanifest": "application/manifest+json",
            }
            extra = web_path_cache_control(norm) or {}
            if extra.get("Cache-Control") == "no-cache":
                etag = web_file_etag(target)
                if_none = self.headers.get("If-None-Match")
                if if_none and if_none == etag:
                    return self._send(
                        HTTPStatus.NOT_MODIFIED,
                        b"",
                        types.get(target.suffix, "application/octet-stream"),
                        extra | {"ETag": etag},
                    )
                extra["ETag"] = etag
            self._send(
                HTTPStatus.OK,
                target.read_bytes(),
                types.get(target.suffix, "application/octet-stream"),
                extra or None,
            )

        def _stream(self, pid: str, card: str | None) -> None:
            try:
                c = studio.container(pid)
                if card:
                    studio.card_id(card)
            except (FlowError, NotFound) as error:
                return self._json(HTTPStatus.BAD_REQUEST, {"error": str(error)})
            feed = LiveFeed(c.config.root, c.config.cards_dir, card)
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            last_ping = time.time()
            try:
                self.wfile.write(b"retry: 2000\n\n")
                while True:
                    for item in feed.poll():
                        self.wfile.write(
                            f"event: {item['kind']}\ndata: {json.dumps(item, ensure_ascii=False)}\n\n".encode()
                        )
                    if time.time() - last_ping > 15:
                        self.wfile.write(b": ping\n\n")
                        last_ping = time.time()
                    self.wfile.flush()
                    time.sleep(0.5)
            except (BrokenPipeError, ConnectionResetError):
                return

    return Handler


PORT = 4317  # orch serve in the terminal
DESKTOP_PORT = 47317  # the Orch Studio app: a high port, away from the terminal one and from dev servers


def terminals_available() -> bool:
    from ..infrastructure.terminals import available

    return available()


def dt_now() -> str:
    import datetime as _dt

    return _dt.datetime.now().astimezone().isoformat(timespec="seconds")


def serve(
    port: int | None = None,
    open_browser: bool = True,
    project: Path | None = None,
    env: dict | None = None,
    desktop: bool = False,
) -> int:
    """Run Orch Studio. desktop: started by the Orch Studio app, which reads the link from stdout and shows it in its
    own window; the port is the first free one from `port` on, so the app keeps the same address between launches."""
    base = dict(env if env is not None else os.environ)
    if any(base.get(k) for k in AGENT_VARS):
        raise FlowError("orch serve is the developer's app: start it in your own terminal, not inside an agent session")
    port = port or (DESKTOP_PORT if desktop else PORT)
    studio = Studio(port, base)
    studio.desktop = desktop
    if desktop:
        print("splash-step: 1", flush=True)
    opened = None
    if project and (project / ".orch").is_dir():
        opened = studio.projects.open(str(project))
    use_legacy = str(base.get("ORCH_LEGACY_HTTP") or "").strip().lower() in ("1", "true", "yes")
    tries = 20 if desktop else 1
    updates.watch(studio.home, studio.env)
    from .web_push import watch_push_delivery

    watch_push_delivery(studio)
    from ..infrastructure.workspace import write_secret_file

    write_secret_file(studio.home / "studio-token", studio.token)
    httpd = None
    uvicorn_listener: socket.socket | None = None
    if use_legacy:
        httpd = _bind(studio, port, tries=tries)
    else:
        uvicorn_listener = _listen_for_uvicorn(studio, port, tries)
    port = studio.port
    url = f"http://127.0.0.1:{port}/" + (f"p/{opened.id}" if opened else "") + f"#token={studio.token}"
    print(f"Orch Studio {VERSION} at http://127.0.0.1:{port}/  (Ctrl+C to stop)", flush=True)
    print(f"open: {url}", flush=True)
    if open_browser and not desktop:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        if use_legacy:
            httpd.serve_forever()
        else:
            import uvicorn

            from .fastapi_app import create_app

            config = uvicorn.Config(
                create_app(studio),
                host="127.0.0.1",
                port=port,
                log_level="warning",
                access_log=False,
            )
            uvicorn.Server(config).run(sockets=[uvicorn_listener])
    except KeyboardInterrupt:
        print("\nOrch Studio stopped")
    finally:
        studio.terminals.close_all()
        if httpd is not None:
            httpd.server_close()
        if uvicorn_listener is not None:
            try:
                uvicorn_listener.close()
            except OSError:
                pass
    return 0


def _hosts(studio: Studio) -> set[str]:
    """Hosts the server answers to; read on each request, since the desktop app may move to the next free port."""
    return {f"127.0.0.1:{studio.port}", f"localhost:{studio.port}"}


def _listen_for_uvicorn(studio: Studio, port: int, tries: int) -> socket.socket:
    """Listen on the first free port before `open:` is printed (desktop WKWebView must connect immediately)."""
    last_error: OSError | None = None
    for candidate in range(port, port + tries):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("127.0.0.1", candidate))
            sock.listen(128)
        except OSError as error:
            last_error = error
            sock.close()
            continue
        studio.port = candidate
        return sock
    raise last_error or OSError(f"no free port from {port}")


def _bind(studio: Studio, port: int, tries: int) -> StudioHTTPServer:
    """The server on the first free port from `port` on (a single try outside the desktop app)."""
    for candidate in range(port, port + tries):
        try:
            httpd = StudioHTTPServer(("127.0.0.1", candidate), make_handler(studio))
        except OSError:
            if candidate == port + tries - 1:
                raise
            continue
        studio.port = candidate
        httpd.daemon_threads = True
        return httpd
    raise OSError(f"no free port from {port}")


def _terminal_usage(c, card: str) -> dict:
    """Tokens of the developer's own Claude Code turns on the card, added up by the orch-studio mod on this machine."""
    from .claude_mod import usage_of

    total = usage_of(c, card)
    return {
        "turns": int(total.get("turns") or 0),
        "tokens_in": int(total.get("tokens_in") or 0),
        "tokens_out": int(total.get("tokens_out") or 0),
        "cache_read": int(total.get("cache_read") or 0),
        "cache_write": int(total.get("cache_write") or 0),
        "ms": int(total.get("ms") or 0),
    }
