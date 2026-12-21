"""The MCP part of the Orch Studio API: what the screen sends, turned into registry calls.

Adding follows what the entry declares: nothing to ask, values to ask (secrets go to the system keychain, plain values
into the config) or a sign-in through Claude Code."""

from __future__ import annotations

from ..application.errors import FlowError, NotFound
from ..domain.mcp import ENV_NAME, TRANSPORTS, CatalogEntry, McpServer
from ..infrastructure.mcp_catalog import catalog_entry, load_catalog
from ..infrastructure.mcp_login import JOBS


def _name(e: CatalogEntry) -> str:
    return e.id.split("/")[-1].split(":")[-1].lower().replace(" ", "-")[:64]


def _catalog_match(registry, entry: CatalogEntry) -> tuple[str, str]:
    """Server name and status when this catalog entry is already installed (by id or address)."""
    address = entry.address
    for server in registry.servers():
        if server.name == entry.id or server.name == _name(entry) or server.address == address:
            return server.name, registry.status(server)
    return "", ""


def _entry_view(registry, e: CatalogEntry, icon_data: str = "", redirect: str = "") -> dict:
    refs = e.server("x", "user").env_refs()
    name, status = _catalog_match(registry, e)
    return {
        "id": e.id,
        "name": e.name,
        "description": e.description,
        "category": e.category,
        "publisher": e.publisher,
        "website": e.website,
        "icon": e.icon if e.source == "catalog" else "",
        "iconData": icon_data,
        "official": e.official,
        "source": e.source,
        "version": e.version,
        "transport": e.transport,
        "address": e.address,
        "oauth": e.oauth,
        "oauthClient": e.oauth_client,
        "redirect": redirect if e.oauth_client else "",
        "setupUrl": e.setup_url,
        "inputs": [{"id": i.id, "prompt": i.prompt, "type": i.type, "required": i.required} for i in e.inputs],
        "vars": sorted({v for _, v in refs}),
        "added": bool(name),
        "status": status,
    }


def mcp_catalog_view(registry) -> dict:
<<<<<<< HEAD
    return {"items": [_entry_view(registry, e) for e in load_catalog()]}
=======
    have = _have(registry)
    redirect = registry.oauth.redirect if registry.oauth is not None else ""
    return {"items": [_entry_view(e, have, redirect=redirect) for e in load_catalog()]}
>>>>>>> c9cb7b6 (feat(mcp): Orch Studio signs in to MCP servers itself, as Orch Studio (2.17.0))


def mcp_catalog_icons(client) -> dict:
    return {"icons": client.catalog_icons(load_catalog())}


def mcp_registry_view(registry, client, query: str, cursor: str = "") -> dict:
    if not query.strip():
        return {"items": [], "next": ""}
    found = client.search(query, cursor)
    return {"items": [_entry_view(registry, e, icon) for e, icon in found["items"]], "next": found["next"]}


def _manual_server(body: dict) -> McpServer:
    scope = str(body.get("scope") or "project")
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


def _entry_from_body(body: dict, client) -> CatalogEntry | None:
    if body.get("catalog"):
        entry = catalog_entry(str(body["catalog"]))
        if entry is None:
            raise FlowError(f"{body['catalog']} is not in the catalog")
        return entry
    if body.get("registry"):
        if client is None:
            raise FlowError("the MCP registry is not available here")
        return client.entry(str(body["registry"]))
    return None


def _apply_values(entry: CatalogEntry, values: dict, secrets, envs: tuple) -> tuple[dict[str, str], set[str]]:
    """Secrets go to the keychain (and the running environment); plain values come back to fill {{id}}. An optional
    secret left empty comes back too, so the config does not ask for a variable nobody will set."""
    plain: dict[str, str] = {}
    skipped: set[str] = set()
    for item in entry.inputs:
        value = str(values.get(item.id) or "").strip()
        if not value:
            if item.required:
                raise FlowError(f"{item.prompt}: required")
            if item.type == "secret" and item.env:
                skipped.add(item.env)
            continue
        if item.type == "secret":
            if secrets is None:
                raise FlowError("no place to keep secrets here")
            secrets.set(item.env, value)
            secrets.export(item.env, value, *envs)
        else:
            plain[item.id] = value
    return plain, skipped


def _without(server: McpServer, skipped: set[str]) -> McpServer:
    if not skipped:
        return server

    def uses(text: str) -> bool:
        return any(f"${{{var}" in text for var in skipped)

    server.env = {k: v for k, v in server.env.items() if not uses(v)}
    server.headers = {k: v for k, v in server.headers.items() if not uses(v)}
    server.args = [a for a in server.args if not uses(a)]
    return server


def mcp_add(registry, body: dict, *, secrets=None, client=None, envs: tuple = ()) -> dict:
    entry = _entry_from_body(body, client)
    scope = str(body.get("scope") or "project")
    if entry is None:
        server = _manual_server(body)
        needs_login = False
    elif entry.oauth_client:
        values = dict(body.get("values") or {})
        server = entry.server(str(body.get("name") or _name(entry)).strip(), scope)
        client_id, client_secret = (
            str(values.get("client_id") or "").strip(),
            str(values.get("client_secret") or "").strip(),
        )
        if not client_id or not client_secret:
            raise FlowError("the app's client id and client secret are required")
        if registry.oauth is None:
            raise FlowError("no place to keep the app's secret here")
        registry.oauth.store.set_app(server.url, client_id, client_secret)  # Orch signs in as this app
        added = registry.add(server)
        result = registry.test(added.name) if body.get("test", True) else {}
        step = "ready" if result.get("status") == "ok" else "login"
        return {**registry.snapshot(), "added": added.name, "next": step}
    else:
        plain, skipped = _apply_values(entry, dict(body.get("values") or {}), secrets, envs)
        skipped = {v for v in skipped if not registry.has_var(v)}
        server = _without(entry.server(str(body.get("name") or _name(entry)).strip(), scope, plain), skipped)
        needs_login = entry.oauth
    added = registry.add(server)
    result = registry.test(added.name) if body.get("test", True) else {}
    status = str(result.get("status") or "")
    step = "login" if status == "needs_login" or (needs_login and status != "ok") else "ready"
    return {**registry.snapshot(), "added": added.name, "next": step}


def mcp_plugins_view(plugins, query: str = "", everything: bool = False) -> dict:
    return plugins.view(query, only_mcp=not everything)


def mcp_plugin_action(registry, plugins, action: str, body: dict, *, project: bool) -> dict:
    """Install or remove a plugin, or add a marketplace, through Claude Code; then test the servers it brought."""
    scope = str(body.get("scope") or "user")
    if scope == "project" and not project:
        raise FlowError("choose a project to install a plugin only there")
    if action == "marketplace":
        plugins.add_marketplace(str(body.get("source") or ""), registry.root)
        return {**registry.snapshot(), **plugins.view()}
    plugin = str(body.get("plugin") or "")
    if action == "uninstall":
        installed = plugins.installed()
        if "@" not in plugin:  # a server's plugin, named without its marketplace
            plugin = next((k for k in installed if k.split("@", 1)[0] == plugin), plugin)
        plugins.uninstall(plugin, installed.get(plugin) or scope, registry.root)
        return registry.snapshot()
    if action != "install":
        raise NotFound(f"unknown plugin action {action}")
    plugins.install(plugin, scope, registry.root)
    prefix = f"plugin:{plugin.split('@', 1)[0]}:"
    brought = [s.name for s in registry.servers() if s.name.startswith(prefix)]
    states = {name: str(registry.test(name).get("status") or "") for name in brought}
    waiting = [name for name, state in states.items() if state == "needs_login"]
    return {**registry.snapshot(), "added": (waiting or brought or [None])[0], "next": "login" if waiting else "ready"}


def _login_job(key: str, name: str):
    """The sign-in of this server that started last: Orch Studio's own, or Claude Code's."""
    from ..infrastructure.mcp_oauth import JOBS as OAUTH

    mine, claude = OAUTH.get(key, name), JOBS.get(key, name)
    if mine and claude:
        return mine if mine.started >= claude.started else claude
    return mine or claude


def mcp_login_view(key: str, name: str) -> dict:
    job = _login_job(key, name)
    idle = {"name": name, "mode": "browser", "state": "idle", "link": "", "error": "", "by": "", "redirect": ""}
    view = job.view() if job else idle
    view.setdefault("by", "claude")
    view.setdefault("redirect", "")
    return {"login": view}


def _start_login(registry, key: str, name: str, mode: str, via: str) -> None:
    """Orch Studio signs in itself when the service lets it; otherwise (or when asked) Claude Code does."""
    from ..infrastructure.mcp_oauth import JOBS as OAUTH
    from ..infrastructure.mcp_oauth import NoClient

    server = registry.server(name)
    if via != "claude" and registry.oauth is not None and server.transport != "stdio" and server.editable:

        def done() -> None:
            registry.use_orch_sign_in(name)
            registry.test(name)

        try:
            OAUTH.start(key, name, server.url, registry.oauth, mode, on_done=done)
            JOBS.cancel(key, name)
            return
        except NoClient:
            pass  # the service takes no client from Orch Studio: Claude Code signs in
    OAUTH.cancel(key, name)
    JOBS.start(key, name, registry.root, registry.env(), mode, on_done=lambda: registry.test(name))


def mcp_action(registry, rest: list[str], body: dict, *, secrets=None, client=None, envs: tuple = (),
               key: str = "") -> dict:  # fmt: skip
    if not rest:
        return mcp_add(registry, body, secrets=secrets, client=client, envs=envs)
    name, action, *sub = rest
    if action == "login":
        from ..infrastructure.mcp_oauth import JOBS as OAUTH
        from ..infrastructure.mcp_oauth import OAuthJob

        registry.server(name)  # 404s an unknown server before anything runs
        if not sub:
            _start_login(registry, key, name, str(body.get("mode") or "browser"), str(body.get("via") or ""))
        elif sub == ["paste"]:
            job = _login_job(key, name)
            if isinstance(job, OAuthJob):
                OAUTH.paste(key, name, str(body.get("url") or ""))
            else:
                JOBS.paste(key, name, str(body.get("url") or ""))
        elif sub == ["cancel"]:
            OAUTH.cancel(key, name)
            JOBS.cancel(key, name)
        else:
            raise NotFound("no MCP login route")
        return {**registry.snapshot(), **mcp_login_view(key, name)}
    if sub:
        raise NotFound("no MCP route")
    if action == "test":
        registry.test(name)
    elif action == "enable":
        registry.set_enabled(name, bool(body.get("enabled", True)))
    elif action == "tool":
        tool = str(body.get("tool") or "").strip()
        if not tool:
            raise FlowError("tool name is required")
        registry.set_tool(name, tool, bool(body.get("allowed")))
    elif action == "secret":
        var = str(body.get("var") or "")
        if var not in {v for _, v in registry.server(name).env_refs()}:
            raise FlowError(f"{name} does not read {var}")
        if secrets is None:
            raise FlowError("no place to keep secrets here")
        value = str(body.get("value") or "").strip()
        secrets.set(var, value)
        secrets.export(var, value, *envs, registry.environ)
        registry.test(name)
    elif action == "signout":
        registry.sign_out(name)
    elif action == "remove":
        refs = {v for _, v in registry.server(name).env_refs()}
        registry.remove(name)
        if body.get("forget_secrets") and secrets is not None:
            still = {v for s in registry.servers() for _, v in s.env_refs()}
            for var in refs - still:
                if var in secrets.names():
                    secrets.delete(var)
    else:
        raise NotFound(f"unknown MCP action {action}")
    return registry.snapshot()