"""The MCP part of the Orch Studio API: what the screen sends, turned into registry calls."""

from __future__ import annotations

from ..application.errors import FlowError, NotFound
from ..domain.mcp import CATALOG, ENV_NAME, TRANSPORTS, CatalogEntry, McpServer, catalog_entry


def _catalog_match(registry, entry: CatalogEntry) -> tuple[str, str]:
    """Server name and status when this catalog entry is already installed (by id or address)."""
    address = entry.url or " ".join([entry.command, *entry.args]).strip()
    for server in registry.servers():
        if server.name == entry.id or server.address == address:
            return server.name, registry.status(server)
    return "", ""


def mcp_catalog_view(registry) -> dict:
    items = []
    for e in CATALOG:
        name, status = _catalog_match(registry, e)
        items.append(
            {
                "id": e.id,
                "name": e.name,
                "description": e.description,
                "category": e.category,
                "transport": e.transport,
                "auth": e.auth,
                "sensitive": e.sensitive,
                "address": e.url or " ".join([e.command, *e.args]),
                "vars": sorted(
                    {
                        v
                        for _, v in McpServer(
                            "x",
                            "project",
                            e.transport,
                            e.command,
                            list(e.args),
                            e.url,
                            dict(e.env),
                            dict(e.headers),
                        ).env_refs()
                    }
                ),
                "added": bool(name),
                "status": status,
            }
        )
    return {"items": items}


def _server_from_body(body: dict) -> McpServer:
    scope = str(body.get("scope") or "project")
    entry = catalog_entry(str(body.get("catalog") or ""))
    if entry is not None:
        return McpServer(
            str(body.get("name") or entry.id).strip(), scope, entry.transport, entry.command, list(entry.args),
            entry.url, dict(entry.env), dict(entry.headers),
        )  # fmt: skip
    transport = str(body.get("transport") or "stdio")
    if transport not in TRANSPORTS:
        raise FlowError(f"transport must be one of: {', '.join(TRANSPORTS)}")
    env = {str(k).strip(): str(v).strip() for k, v in (body.get("env") or {}).items() if str(k).strip()}
    headers = {str(k).strip(): str(v).strip() for k, v in (body.get("headers") or {}).items() if str(k).strip()}
    for key in body.get("keys") or []:  # a key the server reads, from an environment variable of the developer
        name, var = str(key.get("name") or "").strip(), str(key.get("var") or "").strip().lstrip("$").strip("{}")
        if var and not ENV_NAME.match(var):
            raise FlowError(f"invalid environment variable name: {var}")
        if name and var:
            (headers if transport != "stdio" else env)[name] = (
                f"Bearer ${{{var}}}" if transport != "stdio" and name.lower() == "authorization" else f"${{{var}}}"
            )
    command = str(body.get("command") or "").strip()
    args = [str(a) for a in body.get("args") or [] if str(a).strip()]
    if transport == "stdio" and command and not args and " " in command:
        command, *args = command.split()
    return McpServer(
        str(body.get("name") or "").strip(), scope, transport, command, args, str(body.get("url") or "").strip(),
        env, headers,
    )  # fmt: skip


def mcp_action(registry, rest: list[str], body: dict) -> dict:
    if not rest:
        server = registry.add(_server_from_body(body))
        if body.get("test"):
            registry.test(server.name)
        return {**registry.snapshot(), "added": server.name}
    if len(rest) != 2:
        raise NotFound("no MCP route")
    name, action = rest
    if action == "test":
        registry.test(name)
    elif action == "enable":
        registry.set_enabled(name, bool(body.get("enabled", True)))
    elif action == "tool":
        tool = str(body.get("tool") or "").strip()
        if not tool:
            raise FlowError("tool name is required")
        registry.set_tool(name, tool, bool(body.get("allowed")))
    elif action == "remove":
        registry.remove(name)
    else:
        raise NotFound(f"unknown MCP action {action}")
    return registry.snapshot()
