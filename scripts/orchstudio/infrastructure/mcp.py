"""MCP servers in the files Claude Code reads, the project's policy for its agents, and the connection test.

- Servers: the project's .mcp.json (shared by the team), ~/.claude.json (the developer's own, for every project or
  only this one) and installed plugins (read only). Adding or removing writes the same files Claude Code writes.
- Policy: .orch/mcp.json, versioned: which servers the agents of this project use and which tools they may call.
- Test: starts the server (stdio) or calls it (HTTP), asks for its tools and keeps the answer in .orch/cache/mcp/, so
  the list and the agents never start servers by themselves. Secrets are only checked for presence, never read.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from .. import VERSION
from ..application.errors import FlowError
from ..domain.mcp import (
    ENV_REF,
    NAME,
    McpPolicy,
    McpServer,
    McpTool,
    agent_permissions,
    secret_value_fields,
    tool_kind,
    validate_secret_free,
)
from ..domain.timeutil import utc_now_iso

PROTOCOL = "2025-06-18"
STDIO_TIMEOUT = 45  # npx may download the server the first time
HTTP_TIMEOUT = 20


def _read_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _server(name: str, data: dict, scope: str, source: str) -> McpServer | None:
    if not isinstance(data, dict):
        return None
    kind = str(data.get("type") or ("stdio" if data.get("command") else "http")).lower()
    transport = "sse" if kind == "sse" else "http" if kind in ("http", "streamable-http") else "stdio"
    return McpServer(
        name,
        scope,
        transport,
        str(data.get("command") or ""),
        [str(a) for a in data.get("args") or []],
        str(data.get("url") or ""),
        {str(k): str(v) for k, v in (data.get("env") or {}).items()},
        {str(k): str(v) for k, v in (data.get("headers") or {}).items()},
        source,
        str(data.get("headersHelper") or ""),
    )


def _entry(server: McpServer) -> dict:
    if server.transport == "stdio":
        out: dict = {"command": server.command, "args": list(server.args)}
        if server.env:
            out["env"] = dict(server.env)
        return out
    out = {"type": server.transport, "url": server.url}
    if server.headers:
        out["headers"] = dict(server.headers)
    if server.headers_helper:
        out["headersHelper"] = server.headers_helper
    return out


def helper_command(url: str, env: dict | None = None) -> str:
    """The headersHelper Claude Code runs to get Orch Studio's token for a server: `orch mcp token <url>`."""
    import shlex
    import shutil
    import sys

    env = env if env is not None else os.environ
    orch = str(env.get("ORCH_BIN") or "")
    if not orch:
        found = shutil.which("orch", path=env.get("PATH"))
        orch = "orch" if found else f"{shlex.quote(sys.executable)} -m orchstudio"
    return f"{orch} mcp token {shlex.quote(url)}"


def is_orch_helper(server: McpServer) -> bool:
    return " mcp token " in f" {server.headers_helper} "


class McpRegistry:
    POLICY = Path(".orch") / "mcp.json"
    CACHE = Path(".orch") / "cache" / "mcp"

    def __init__(self, root: Path, env: dict | None = None, clock=None, secrets=None, claude=None, shared=None,
                 oauth=None):  # fmt: skip
        self._root = root
        self._env = dict(env if env is not None else os.environ)
        home = self._env.get("HOME") or str(Path.home())
        self._home = Path(home)
        self._clock = clock
        self._secrets = secrets  # SecretStore: values the developer keeps in the system keychain
        self._claude = claude or ClaudeCode()
        self._shared = (
            shared  # where the developer's own servers (user, plugins) keep their last test, for every project
        )
        self._scopes: dict[str, str] = {}
        self._oauth = oauth  # OAuthClient: Orch Studio's own sign-in (mcp_oauth)

    @property
    def oauth(self):
        return self._oauth

    @property
    def root(self) -> Path:
        return self._root

    @property
    def environ(self) -> dict:
        return self._env

    def env(self) -> dict:
        """The environment a server, Claude Code or an agent sees: orch serve's plus the keychain secrets."""
        stored = self._secrets.values() if self._secrets is not None else {}
        return {**stored, **{k: v for k, v in self._env.items() if v}}

    def _now(self) -> str:
        return self._clock.now() if self._clock else utc_now_iso()

    # ------------------------------------------------------------------ where servers come from
    @property
    def project_file(self) -> Path:
        return self._root / ".mcp.json"

    @property
    def user_file(self) -> Path:
        return self._home / ".claude.json"

    def servers(self) -> list[McpServer]:
        out: dict[str, McpServer] = {}
        for name, data in (_read_json(self.project_file).get("mcpServers") or {}).items():
            if (s := _server(name, data, "project", ".mcp.json")) is not None:
                out.setdefault(name, s)
        user = _read_json(self.user_file)
        local = ((user.get("projects") or {}).get(str(self._root)) or {}).get("mcpServers") or {}
        for name, data in local.items():
            if (s := _server(name, data, "local", "~/.claude.json")) is not None:
                out.setdefault(name, s)
        for name, data in (user.get("mcpServers") or {}).items():
            if (s := _server(name, data, "user", "~/.claude.json")) is not None:
                out.setdefault(name, s)
        for s in self._plugin_servers():
            out.setdefault(s.name, s)
        self._scopes = {name: s.scope for name, s in out.items()}
        return list(out.values())

    def _plugin_servers(self) -> list[McpServer]:
        installed = _read_json(self._home / ".claude" / "plugins" / "installed_plugins.json").get("plugins") or {}
        out = []
        for key, installs in installed.items():
            plugin = str(key).split("@", 1)[0]
            for install in installs if isinstance(installs, list) else [installs]:
                path = Path(str((install or {}).get("installPath") or ""))
                if not path.is_dir():
                    continue
                manifest = _read_json(path / ".claude-plugin" / "plugin.json").get("mcpServers")
                servers = manifest if isinstance(manifest, dict) else _read_json(path / ".mcp.json").get("mcpServers")
                for name, data in (servers or {}).items():
                    if (s := _server(f"plugin:{plugin}:{name}", data, "plugin", str(path))) is not None:
                        out.append(s)
                break
        return out

    def server(self, name: str) -> McpServer:
        found = next((s for s in self.servers() if s.name == name), None)
        if found is None:
            raise FlowError(f"MCP server {name} not found")
        return found

    # ------------------------------------------------------------------ policy and last test
    def policies(self) -> dict[str, McpPolicy]:
        data = _read_json(self._root / self.POLICY).get("servers") or {}
        return {str(k): McpPolicy.from_dict(v) for k, v in data.items()}

    def policy(self, name: str) -> McpPolicy:
        return self.policies().get(name) or McpPolicy()

    def _save_policy(self, name: str, policy: McpPolicy | None) -> None:
        path = self._root / self.POLICY
        data = _read_json(path)
        servers = dict(data.get("servers") or {})
        if policy is None:
            servers.pop(name, None)
        else:
            servers[name] = policy.to_dict()
        _write_json(path, {**data, "servers": dict(sorted(servers.items()))})

    def _cache_path(self, name: str) -> Path:
        if not self._scopes:
            self.servers()
        own = self._shared is not None and self._scopes.get(name) in ("user", "plugin")
        folder = self._shared if own else self._root / self.CACHE
        return folder / (re.sub(r"[^A-Za-z0-9_.-]", "_", name) + ".json")

    def last_test(self, name: str) -> dict:
        return _read_json(self._cache_path(name))

    def tools(self, name: str) -> list[McpTool]:
        return [
            McpTool(str(t.get("name") or ""), str(t.get("description") or ""), str(t.get("kind") or "write"))
            for t in self.last_test(name).get("tools") or []
            if t.get("name")
        ]

    def has_var(self, var: str) -> bool:
        return bool(self._env.get(var)) or (self._secrets is not None and var in self._secrets.names())

    def missing_vars(self, server: McpServer) -> list[str]:
        return [var for _, var in server.env_refs() if not self.has_var(var)]

    def status(self, server: McpServer) -> str:
        if not self.policy(server.name).enabled:
            return "off"
        if self.missing_vars(server):
            return "missing_key"
        return str(self.last_test(server.name).get("status") or "untested")

    # ------------------------------------------------------------------ changes by a developer
    def add(self, server: McpServer) -> McpServer:
        if not NAME.match(server.name):
            raise FlowError("the name takes letters, digits, '-', '_' and '.' (up to 64)")
        if server.scope not in ("project", "local", "user"):
            raise FlowError("a server is added to the project (.mcp.json), to this project only for you, or to you")
        if any(s.name == server.name for s in self.servers()):
            raise FlowError(f"there is already an MCP server named {server.name}")
        if server.transport == "stdio" and not server.command:
            raise FlowError("a local server needs the command that starts it")
        if server.transport != "stdio" and not re.match(r"^https?://", server.url):
            raise FlowError("a remote server needs its http(s) address")
        plain = validate_secret_free(secret_value_fields(server))
        if plain:
            raise FlowError(
                f"{', '.join(plain)}: write ${{ORCH_MCP_...}} and keep the value in an environment variable; "
                "secrets never go into the repository"
            )
        self._write_server(server)
        self._save_policy(server.name, McpPolicy())
        if server.scope == "project":
            self._trust_project_server(server.name, True)
        return self.server(server.name)

    def _write_server(self, server: McpServer, remove: bool = False) -> None:
        if server.scope == "project":
            path = self.project_file
            data = _read_json(path)
            servers = dict(data.get("mcpServers") or {})
            servers.pop(server.name, None) if remove else servers.__setitem__(server.name, _entry(server))
            _write_json(path, {**data, "mcpServers": servers})
            return
        path = self.user_file
        data = _read_json(path)
        if server.scope == "user":
            servers = dict(data.get("mcpServers") or {})
            servers.pop(server.name, None) if remove else servers.__setitem__(server.name, _entry(server))
            data["mcpServers"] = servers
        else:
            projects = dict(data.get("projects") or {})
            project = dict(projects.get(str(self._root)) or {})
            servers = dict(project.get("mcpServers") or {})
            servers.pop(server.name, None) if remove else servers.__setitem__(server.name, _entry(server))
            project["mcpServers"] = servers
            projects[str(self._root)] = project
            data["projects"] = projects
        _write_json(path, data)

    def remove(self, name: str) -> None:
        server = self.server(name)
        if not server.editable:
            raise FlowError(f"{name} comes from a plugin: remove the plugin in Claude Code")
        self._write_server(server, remove=True)
        if (
            self._oauth is not None
            and server.transport != "stdio"
            and not any(s.url == server.url for s in self.servers())
        ):
            self._oauth.sign_out(server.url)  # no other server reads that sign-in
        self._save_policy(name, None)
        self._cache_path(name).unlink(missing_ok=True)
        if server.scope == "project":
            self._trust_project_server(name, None)

    def set_enabled(self, name: str, enabled: bool) -> None:
        server = self.server(name)
        policy = self.policy(name)
        policy.enabled = enabled
        self._save_policy(name, policy)
        if server.scope == "project":
            self._trust_project_server(name, enabled)

    def set_tool(self, name: str, tool: str, allowed: bool) -> None:
        found = next((t for t in self.tools(name) if t.name == tool), None)
        if found is None:
            raise FlowError(f"{name} has no tool {tool} in its last test: test the server first")
        policy = self.policy(name)
        policy.set_tool(found, allowed)
        self._save_policy(name, policy)

    def _trust_project_server(self, name: str, enabled: bool | None) -> None:
        """Claude Code asks before it starts a server of the project's .mcp.json; a headless agent has no one to ask,
        so the developer's choice goes into .claude/settings.local.json (not versioned, like Claude Code does)."""
        path = self._root / ".claude" / "settings.local.json"
        data = _read_json(path)
        on = [s for s in data.get("enabledMcpjsonServers") or [] if s != name]
        off = [s for s in data.get("disabledMcpjsonServers") or [] if s != name]
        if enabled is True:
            on.append(name)
        elif enabled is False:
            off.append(name)
        data["enabledMcpjsonServers"], data["disabledMcpjsonServers"] = sorted(on), sorted(off)
        if not data["enabledMcpjsonServers"]:
            data.pop("enabledMcpjsonServers")
        if not data["disabledMcpjsonServers"]:
            data.pop("disabledMcpjsonServers")
        _write_json(path, data)

    # ------------------------------------------------------------------ test
    def test(self, name: str) -> dict:
        server = self.server(name)
        missing = self.missing_vars(server)
        if missing:
            result = {"status": "missing_key", "error": f"not set: {', '.join(missing)}", "tools": []}
        elif self._signed_by_orch(server):
            token = self._oauth.token(server.url)
            if token:
                headers = {**server.headers, "Authorization": f"Bearer {token}"}
                probe = McpServer(server.name, server.scope, server.transport, url=server.url, headers=headers)
                result = {**McpProbe(self.env(), self._root).probe(probe), "via": "orch"}
            else:
                result = {
                    "status": "needs_login",
                    "error": "sign in again: Orch Studio has no valid token",
                    "tools": [],
                }
        else:
            env = self.env()
            result = McpProbe(env, self._root).probe(server)
            # The token of a sign-in, if any, is Claude Code's: ask it, and take the tools it loaded.
            remote = server.transport != "stdio"
            if result["status"] == "needs_login" and remote and self._claude.status(name, self._root, env) == "ok":
                # Claude Code can say Connected for a moment around a sign-in it has not finished: only the tools it
                # actually loaded prove the server answers.
                tools = self._claude.tools(name, self._root, env)
                if tools:
                    result = {"status": "ok", "error": "", "via": "claude", "tools": tools}
        previous = self.last_test(name)
        if result["status"] != "ok" and previous.get("tools") and not result.get("tools"):
            result["tools"] = previous["tools"]  # keep what we knew, so the policy still shows the tools
        result["checkedAt"] = self._now()
        _write_json(self._cache_path(name), result)
        return result

    # ------------------------------------------------------------------ Orch Studio's own sign-in
    def _signed_by_orch(self, server: McpServer) -> bool:
        if self._oauth is None or server.transport == "stdio":
            return False
        return is_orch_helper(server) or self._oauth.store.session(server.url) is not None

    def use_orch_sign_in(self, name: str) -> McpServer:
        """After Orch Studio signed in: Claude Code gets the token from `orch mcp token` on every connection."""
        server = self.server(name)
        if not server.editable:
            return server  # a plugin's server stays as the plugin wrote it
        if not is_orch_helper(server):
            server.headers_helper = helper_command(server.url, self._env)
            self._write_server(server)
        return self.server(name)

    def sign_out(self, name: str) -> None:
        server = self.server(name)
        if self._oauth is not None and server.transport != "stdio":
            self._oauth.sign_out(server.url)
        last = self.last_test(name)
        if last:
            _write_json(self._cache_path(name), {**last, "status": "needs_login", "error": "signed out"})

    def auth_view(self, server: McpServer) -> dict | None:
        if server.transport == "stdio":
            return None
        if self._oauth is not None:
            found = self._oauth.view(server.url)
            if found:
                return found
        if self.last_test(server.name).get("via") == "claude":
            return {"by": "claude", "issuer": "", "expiresAt": 0, "signedInAt": 0, "renews": True}
        return None

    # ------------------------------------------------------------------ what Orch Studio shows
    def view(self, server: McpServer) -> dict:
        policy = self.policy(server.name)
        last = self.last_test(server.name)
        tools = self.tools(server.name)
        refs = server.env_refs()
        return {
            "name": server.name,
            "scope": server.scope,
            "source": server.source,
            "transport": server.transport,
            "address": server.address,
            "editable": server.editable,
            "enabled": policy.enabled,
            "status": self.status(server),
            "error": str(last.get("error") or ""),
            "checkedAt": str(last.get("checkedAt") or ""),
            "keys": [self._key(where, var) for where, var in refs],
            "login": server.transport != "stdio",
            "auth": self.auth_view(server),
            "tools": [
                {"name": t.name, "description": t.description, "kind": t.kind, "allowed": policy.allowed(t)}
                for t in tools
            ],
        }

    def _key(self, where: str, var: str) -> dict:
        stored = self._secrets is not None and var in self._secrets.names()
        return {"name": where, "var": var, "set": self.has_var(var), "stored": stored}

    def snapshot(self) -> dict:
        servers = [self.view(s) for s in self.servers()]
        attention = {"needs_login", "missing_key", "untested"}
        return {
            "servers": servers,
            "counts": {
                "all": len(servers),
                "you": sum(1 for s in servers if s["status"] in attention),
                "bad": sum(1 for s in servers if s["status"] == "error"),
                "ok": sum(1 for s in servers if s["status"] == "ok"),
                "off": sum(1 for s in servers if s["status"] == "off"),
            },
        }

    # ------------------------------------------------------------------ what the agents get
    def agent_permissions(self) -> tuple[list[str], list[str]]:
        policies = self.policies()
        rows = []
        for server in self.servers():
            policy = policies.get(server.name) or McpPolicy()
            rows.append((server, policy, self.tools(server.name), self.status(server)))
        return agent_permissions(rows)


class ClaudeCode:
    """What Orch Studio asks Claude Code about a server (see mcp_login); a fake replaces it in tests."""

    def status(self, name: str, cwd: Path, env: dict) -> str:
        from .mcp_login import claude_status

        return claude_status(name, cwd, env)

    def tools(self, name: str, cwd: Path, env: dict) -> list[dict] | None:
        from .mcp_login import claude_tools

        return claude_tools(name, cwd, env)


class McpProbe:
    """Speaks just enough MCP to ask a server for its tools: initialize, then tools/list."""

    def __init__(self, env: dict, cwd: Path):
        self._env, self._cwd = env, cwd

    def _expand(self, text: str) -> str:
        def sub(m: re.Match) -> str:
            raw = m.group(0)
            default = raw[raw.index(":-") + 2 : -1] if ":-" in raw else ""
            return self._env.get(m.group(1)) or default

        return ENV_REF.sub(sub, text)

    def probe(self, server: McpServer) -> dict:
        try:
            tools = self._stdio(server) if server.transport == "stdio" else self._http(server)
        except _NeedsLogin as error:
            return {"status": "needs_login", "error": str(error), "tools": []}
        except Exception as error:
            return {"status": "error", "error": str(error)[:500] or type(error).__name__, "tools": []}
        return {"status": "ok", "error": "", "tools": tools}

    @staticmethod
    def _tools(result: dict) -> list[dict]:
        return [
            {
                "name": str(t.get("name")),
                "description": " ".join(str(t.get("description") or "").split())[:300],
                "kind": tool_kind(str(t.get("name")), t.get("annotations")),
            }
            for t in result.get("tools") or []
            if isinstance(t, dict) and t.get("name")
        ]

    @staticmethod
    def _initialize(rid: int) -> dict:
        return {
            "jsonrpc": "2.0",
            "id": rid,
            "method": "initialize",
            "params": {
                "protocolVersion": PROTOCOL,
                "capabilities": {},
                "clientInfo": {"name": "orch-studio", "version": VERSION},
            },
        }

    # -- stdio
    def _stdio(self, server: McpServer) -> list[dict]:
        env = {**os.environ, **self._env, **{k: self._expand(v) for k, v in server.env.items()}}
        argv = [self._expand(server.command), *[self._expand(a) for a in server.args]]
        proc = subprocess.Popen(
            argv, cwd=self._cwd, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, bufsize=1,
        )  # fmt: skip
        lines: list[str] = []
        errors: list[str] = []
        ready = threading.Condition()

        def pump(stream, sink):
            for line in stream:
                with ready:
                    sink.append(line)
                    ready.notify_all()

        threading.Thread(target=pump, args=(proc.stdout, lines), daemon=True).start()
        threading.Thread(target=pump, args=(proc.stderr, errors), daemon=True).start()
        deadline = time.monotonic() + STDIO_TIMEOUT

        def send(message: dict) -> None:
            assert proc.stdin is not None
            proc.stdin.write(json.dumps(message) + "\n")
            proc.stdin.flush()

        def wait(rid: int) -> dict:
            seen = 0
            with ready:
                while True:
                    for line in lines[seen:]:
                        seen += 1
                        try:
                            msg = json.loads(line)
                        except ValueError:
                            continue
                        if isinstance(msg, dict) and msg.get("id") == rid:
                            if msg.get("error"):
                                raise RuntimeError(str(msg["error"].get("message") or msg["error"]))
                            return msg.get("result") or {}
                    if proc.poll() is not None and seen >= len(lines):
                        tail = "".join(errors[-5:]).strip()
                        raise RuntimeError(f"the server stopped (exit {proc.returncode}){': ' + tail if tail else ''}")
                    left = deadline - time.monotonic()
                    if left <= 0:
                        raise TimeoutError(f"no answer in {STDIO_TIMEOUT}s")
                    ready.wait(min(left, 0.5))

        try:
            send(self._initialize(1))
            wait(1)
            send({"jsonrpc": "2.0", "method": "notifications/initialized"})
            tools: list[dict] = []
            cursor, rid = None, 2
            while True:
                send(
                    {
                        "jsonrpc": "2.0",
                        "id": rid,
                        "method": "tools/list",
                        "params": {"cursor": cursor} if cursor else {},
                    }
                )
                result = wait(rid)
                tools += self._tools(result)
                cursor = result.get("nextCursor")
                rid += 1
                if not cursor or rid > 20:
                    return tools
        finally:
            try:
                if proc.stdin:
                    proc.stdin.close()
                proc.kill()
                proc.communicate(timeout=1)
            except (OSError, subprocess.TimeoutExpired, ValueError):
                pass

    # -- http
    def _http(self, server: McpServer) -> list[dict]:
        headers = {k: self._expand(v) for k, v in server.headers.items()}
        url = self._expand(server.url)
        session: dict[str, str] = {}

        def call(message: dict) -> dict:
            data = json.dumps(message).encode()
            request = urllib.request.Request(url, data=data, method="POST")
            request.add_header("Content-Type", "application/json")
            request.add_header("Accept", "application/json, text/event-stream")
            request.add_header("MCP-Protocol-Version", PROTOCOL)
            for key, value in {**headers, **session}.items():
                request.add_header(key, value)
            try:
                with urllib.request.urlopen(request, timeout=HTTP_TIMEOUT) as response:
                    if response.headers.get("Mcp-Session-Id"):
                        session["Mcp-Session-Id"] = response.headers["Mcp-Session-Id"]
                    body = response.read().decode("utf-8", errors="replace")
                    kind = response.headers.get("Content-Type", "")
            except urllib.error.HTTPError as error:
                if error.code in (401, 403):
                    raise _NeedsLogin(f"HTTP {error.code}: the server asks you to sign in") from None
                raise RuntimeError(f"HTTP {error.code} from {url}") from None
            if "id" not in message:
                return {}
            payloads = (
                [line[5:].strip() for line in body.splitlines() if line.startswith("data:")]
                if "event-stream" in kind
                else [body]
            )
            for payload in payloads:
                try:
                    msg = json.loads(payload)
                except ValueError:
                    continue
                if isinstance(msg, dict) and msg.get("id") == message["id"]:
                    if msg.get("error"):
                        raise RuntimeError(str(msg["error"].get("message") or msg["error"]))
                    return msg.get("result") or {}
            raise RuntimeError("the server did not answer the request")

        call(self._initialize(1))
        call({"jsonrpc": "2.0", "method": "notifications/initialized"})
        tools: list[dict] = []
        cursor, rid = None, 2
        while True:
            result = call(
                {"jsonrpc": "2.0", "id": rid, "method": "tools/list", "params": {"cursor": cursor} if cursor else {}}
            )
            tools += self._tools(result)
            cursor = result.get("nextCursor")
            rid += 1
            if not cursor or rid > 20:
                return tools

    def call_tool(self, server: McpServer, tool: str, arguments: dict | None = None) -> object:
        """Invoke tools/call over stdio or HTTP (for RAG MCP sources and tests)."""
        arguments = arguments or {}
        if server.transport == "stdio":
            return self._call_stdio(server, tool, arguments)
        return self._call_http(server, tool, arguments)

    def _call_stdio(self, server: McpServer, tool: str, arguments: dict) -> object:
        env = {**os.environ, **self._env, **{k: self._expand(v) for k, v in server.env.items()}}
        argv = [self._expand(server.command), *[self._expand(a) for a in server.args]]
        proc = subprocess.Popen(
            argv,
            cwd=self._cwd,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
        )
        lines: list[str] = []
        errors: list[str] = []
        ready = threading.Condition()

        def pump(stream, sink):
            for line in stream:
                with ready:
                    sink.append(line)
                    ready.notify_all()

        threading.Thread(target=pump, args=(proc.stdout, lines), daemon=True).start()
        threading.Thread(target=pump, args=(proc.stderr, errors), daemon=True).start()
        deadline = time.monotonic() + STDIO_TIMEOUT

        def send(message: dict) -> None:
            assert proc.stdin is not None
            proc.stdin.write(json.dumps(message) + "\n")
            proc.stdin.flush()

        def wait(rid: int) -> dict:
            seen = 0
            with ready:
                while True:
                    for line in lines[seen:]:
                        seen += 1
                        try:
                            msg = json.loads(line)
                        except ValueError:
                            continue
                        if isinstance(msg, dict) and msg.get("id") == rid:
                            if msg.get("error"):
                                raise RuntimeError(str(msg["error"].get("message") or msg["error"]))
                            return msg.get("result") or {}
                    if proc.poll() is not None and seen >= len(lines):
                        tail = "".join(errors[-5:]).strip()
                        raise RuntimeError(f"the server stopped (exit {proc.returncode}){': ' + tail if tail else ''}")
                    left = deadline - time.monotonic()
                    if left <= 0:
                        raise TimeoutError(f"no answer in {STDIO_TIMEOUT}s")
                    ready.wait(min(left, 0.5))

        try:
            send(self._initialize(1))
            wait(1)
            send({"jsonrpc": "2.0", "method": "notifications/initialized"})
            send(
                {
                    "jsonrpc": "2.0",
                    "id": 2,
                    "method": "tools/call",
                    "params": {"name": tool, "arguments": arguments},
                }
            )
            result = wait(2)
            return _tool_call_content(result)
        finally:
            try:
                if proc.stdin:
                    proc.stdin.close()
                proc.kill()
                proc.communicate(timeout=1)
            except (OSError, subprocess.TimeoutExpired, ValueError):
                pass

    def _call_http(self, server: McpServer, tool: str, arguments: dict) -> object:
        headers = {k: self._expand(v) for k, v in server.headers.items()}
        url = self._expand(server.url)
        session: dict[str, str] = {}

        def call(message: dict) -> dict:
            data = json.dumps(message).encode()
            request = urllib.request.Request(url, data=data, method="POST")
            request.add_header("Content-Type", "application/json")
            request.add_header("Accept", "application/json, text/event-stream")
            request.add_header("MCP-Protocol-Version", PROTOCOL)
            for key, value in {**headers, **session}.items():
                request.add_header(key, value)
            try:
                with urllib.request.urlopen(request, timeout=HTTP_TIMEOUT) as response:
                    if response.headers.get("Mcp-Session-Id"):
                        session["Mcp-Session-Id"] = response.headers["Mcp-Session-Id"]
                    body = response.read().decode("utf-8", errors="replace")
                    kind = response.headers.get("Content-Type", "")
            except urllib.error.HTTPError as error:
                if error.code in (401, 403):
                    raise _NeedsLogin(f"HTTP {error.code}: the server asks you to sign in") from None
                raise RuntimeError(f"HTTP {error.code} from {url}") from None
            if "id" not in message:
                return {}
            payloads = (
                [line[5:].strip() for line in body.splitlines() if line.startswith("data:")]
                if "event-stream" in kind
                else [body]
            )
            for payload in payloads:
                try:
                    msg = json.loads(payload)
                except ValueError:
                    continue
                if isinstance(msg, dict) and msg.get("id") == message["id"]:
                    if msg.get("error"):
                        raise RuntimeError(str(msg["error"].get("message") or msg["error"]))
                    return msg.get("result") or {}
            raise RuntimeError("the server did not answer the request")

        call(self._initialize(1))
        call({"jsonrpc": "2.0", "method": "notifications/initialized"})
        result = call(
            {
                "jsonrpc": "2.0",
                "id": 2,
                "method": "tools/call",
                "params": {"name": tool, "arguments": arguments},
            }
        )
        return _tool_call_content(result)


def _tool_call_content(result: dict) -> object:
    if not isinstance(result, dict):
        return result
    if "structuredContent" in result:
        return result["structuredContent"]
    blocks = result.get("content") or []
    texts = []
    for block in blocks:
        if isinstance(block, dict) and block.get("type") == "text":
            texts.append(str(block.get("text") or ""))
    if len(texts) == 1:
        raw = texts[0]
        try:
            return json.loads(raw)
        except ValueError:
            return raw
    return "\n".join(texts) if texts else result


class _NeedsLogin(Exception):
    pass
