"""MCP servers of a project: what the agents may use, without disk, network or processes.

A server comes from one of the places Claude Code reads (the project's .mcp.json, the developer's ~/.claude.json, a
plugin). Orch Studio keeps, per project, which servers its agents use and which tools they may call without anyone
there to approve (`--allowedTools` of a headless run). Reading tools are allowed by default; a tool that writes is
allowed only when a developer turns it on. Secrets never live in these files: a value that is a secret is a reference
to an environment variable (`${ORCH_MCP_GITHUB_TOKEN}`), which Claude Code expands when it starts the server.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

SCOPES = ("project", "local", "user", "plugin")  # .mcp.json, ~/.claude.json (this project), ~/.claude.json, plugin
TRANSPORTS = ("stdio", "http", "sse")
STATUSES = ("ok", "needs_login", "missing_key", "error", "untested", "off")

NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
ENV_REF = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}")
ENV_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

READ_VERBS = (
    "get", "list", "search", "read", "fetch", "find", "query", "describe", "show", "view", "lookup", "count",
    "explain", "check", "status", "browse", "inspect", "retrieve", "info", "whoami", "resolve", "diff", "compare",
)  # fmt: skip


@dataclass(frozen=True)
class McpTool:
    name: str
    description: str = ""
    kind: str = "write"  # read | write


@dataclass
class McpServer:
    name: str
    scope: str  # project | local | user | plugin
    transport: str  # stdio | http | sse
    command: str = ""
    args: list[str] = field(default_factory=list)
    url: str = ""
    env: dict[str, str] = field(default_factory=dict)
    headers: dict[str, str] = field(default_factory=dict)
    source: str = ""  # the file it was read from

    @property
    def editable(self) -> bool:
        return self.scope in ("project", "local", "user")

    @property
    def address(self) -> str:
        return self.url if self.transport != "stdio" else " ".join([self.command, *self.args]).strip()

    def env_refs(self) -> list[tuple[str, str]]:
        """(where, VARIABLE) for every ${VARIABLE} the server reads: env values, header values, args, url."""
        out: list[tuple[str, str]] = []
        for key, value in [*self.env.items(), *self.headers.items()]:
            out += [(key, m.group(1)) for m in ENV_REF.finditer(str(value))]
        for value in [self.url, *self.args]:
            out += [("", m.group(1)) for m in ENV_REF.finditer(str(value))]
        seen, unique = set(), []
        for where, var in out:
            if var not in seen:
                seen.add(var)
                unique.append((where, var))
        return unique


def tool_kind(name: str, annotations: dict | None = None) -> str:
    """read or write. The server's own hints win; otherwise the verb that starts the tool's name decides, and a tool
    that cannot be told apart counts as writing (the safe side: a developer turns it on)."""
    hints = annotations or {}
    if hints.get("readOnlyHint") is True:
        return "read"
    if hints.get("readOnlyHint") is False or hints.get("destructiveHint") is True:
        return "write"
    words = re.split(r"[_\-.\s]+|(?<=[a-z])(?=[A-Z])", name.strip())
    first = next((w.lower() for w in words if w), "")
    return "read" if first in READ_VERBS else "write"


def permission_name(server: str) -> str:
    """The prefix Claude Code gives the server's tools in permission rules: mcp__<server>__<tool>."""
    return "mcp__" + re.sub(r"[^A-Za-z0-9_-]", "_", server)


def tool_permission(server: str, tool: str) -> str:
    return f"{permission_name(server)}__{tool}"


@dataclass
class McpPolicy:
    """What a project lets its agents use from one server (kept in .orch/mcp.json, shared by the team)."""

    enabled: bool = True
    allow: list[str] = field(default_factory=list)  # tools allowed beyond the reading ones (writes)
    deny: list[str] = field(default_factory=list)  # reading tools turned off

    def allowed(self, tool: McpTool) -> bool:
        if tool.name in self.deny:
            return False
        return tool.kind == "read" or tool.name in self.allow

    def to_dict(self) -> dict:
        return {"enabled": self.enabled, "allow": sorted(set(self.allow)), "deny": sorted(set(self.deny))}

    @staticmethod
    def from_dict(data: dict | None) -> McpPolicy:
        data = data or {}
        return McpPolicy(
            bool(data.get("enabled", True)),
            [str(t) for t in data.get("allow") or []],
            [str(t) for t in data.get("deny") or []],
        )

    def set_tool(self, tool: McpTool, allowed: bool) -> None:
        self.allow = [t for t in self.allow if t != tool.name]
        self.deny = [t for t in self.deny if t != tool.name]
        if tool.kind == "read" and not allowed:
            self.deny.append(tool.name)
        elif tool.kind == "write" and allowed:
            self.allow.append(tool.name)


def agent_permissions(servers: list[tuple[McpServer, McpPolicy, list[McpTool], str]]) -> tuple[list[str], list[str]]:
    """(--allowedTools, --disallowedTools) for a headless agent. A server is usable when it is on and its last test
    passed; its allowed tools go in the first list. A server that is off, or a tool turned off, is denied, so the
    agent never asks for it with no one there to answer."""
    allowed: list[str] = []
    denied: list[str] = []
    for server, policy, tools, status in servers:
        if not policy.enabled:
            denied.append(permission_name(server.name))
            continue
        if status != "ok":
            for tool in tools:
                denied.append(tool_permission(server.name, tool.name))
            continue
        for tool in tools:
            if policy.allowed(tool):
                allowed.append(tool_permission(server.name, tool.name))
            else:
                denied.append(tool_permission(server.name, tool.name))
    return allowed, denied


def secret_value_fields(server: McpServer) -> dict[str, str]:
    """Every string that may hold a secret before persistence: env, headers, url, and stdio args."""
    values = {**server.env, **server.headers}
    if server.url:
        values["url"] = server.url
    for index, arg in enumerate(server.args):
        values[f"arg:{index}"] = str(arg)
    return values


def _only_env_refs(text: str) -> bool:
    """True when the string is empty or only ${VAR} references (optional Bearer prefix)."""
    stripped = text.strip()
    if not stripped:
        return True
    without_refs = ENV_REF.sub("", stripped)
    without_refs = re.sub(r"(?i)^Bearer\s+", "", without_refs).strip()
    return not without_refs


def validate_secret_free(values: dict[str, str]) -> list[str]:
    """Keys whose value looks like a secret written in plain text (tokens, passwords, URLs with a password): those must
    be a ${VARIABLE} instead. Plain settings (a region, a path, a flag) are fine."""
    bad = []
    for key, value in values.items():
        text = str(value)
        if _only_env_refs(text):
            continue
        secret_key = re.search(r"(token|secret|password|passwd|pwd|key|auth|credential|cookie|session)", key, re.I)
        url_with_password = re.search(r"://[^/\s:@]+:[^/\s@]+@", text)
        bearer = re.match(r"(?i)\s*(bearer|basic|token)\s+(?!\$\{)\S{8,}", text)
        long_opaque = re.fullmatch(r"[A-Za-z0-9_\-]{32,}", text.strip())
        if secret_key or url_with_password or bearer or long_opaque:
            bad.append(key)
    return bad


@dataclass(frozen=True)
class CatalogEntry:
    id: str
    name: str
    description: str
    category: str  # code | tasks | docs | data | monitoring
    transport: str
    url: str = ""
    command: str = ""
    args: tuple[str, ...] = ()
    env: tuple[tuple[str, str], ...] = ()  # (variable the server reads, ORCH_MCP_* it comes from)
    headers: tuple[tuple[str, str], ...] = ()
    auth: str = "oauth"  # oauth | token | url
    sensitive: bool = False


CATALOG: tuple[CatalogEntry, ...] = (
    CatalogEntry("github", "GitHub", "Issues, pull requests and code", "code", "http",
                 url="https://api.githubcopilot.com/mcp/",
                 headers=(("Authorization", "Bearer ${ORCH_MCP_GITHUB_TOKEN}"),), auth="token"),
    CatalogEntry("atlassian", "Atlassian", "Jira and Confluence", "tasks", "http",
                 url="https://mcp.atlassian.com/v2/mcp"),
    CatalogEntry("linear", "Linear", "Issues and projects", "tasks", "http", url="https://mcp.linear.app/mcp"),
    CatalogEntry("notion", "Notion", "Pages and databases", "docs", "http", url="https://mcp.notion.com/mcp"),
    CatalogEntry("sentry", "Sentry", "Errors and production events", "monitoring", "http",
                 url="https://mcp.sentry.dev/mcp"),
    CatalogEntry("postgres", "Postgres", "Read-only queries on a database", "data", "stdio", command="npx",
                 args=("-y", "@modelcontextprotocol/server-postgres", "${ORCH_MCP_POSTGRES_URL}"), auth="url",
                 sensitive=True),
)  # fmt: skip


def catalog_entry(entry_id: str) -> CatalogEntry | None:
    return next((e for e in CATALOG if e.id == entry_id), None)
