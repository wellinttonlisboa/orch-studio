"""Where the MCP servers to add come from: the catalog Orch Studio ships (catalog/mcp/*.toml) and the official MCP
registry (registry.modelcontextprotocol.io), read through a small cache in ORCH_HOME."""

from __future__ import annotations

import base64
import hashlib
import json
import re
import time
import tomllib
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from importlib import resources
from pathlib import Path

from ..application.errors import FlowError
from ..domain.mcp import CATEGORIES, INPUT_TYPES, TRANSPORTS, CatalogEntry, CatalogInput

REGISTRY = "https://registry.modelcontextprotocol.io/v0"
SEARCH_TTL = 3600
ICON_MAX = 96 * 1024
ICON_TYPES = {"image/png", "image/svg+xml", "image/webp", "image/jpeg", "image/x-icon", "image/vnd.microsoft.icon"}
ICON_RETRY = 86400


def _entry(data: dict) -> CatalogEntry:
    server = data.get("server") or {}
    transport = str(server.get("transport") or "stdio")
    if transport not in TRANSPORTS:
        raise ValueError(f"{data.get('id')}: unknown transport {transport}")
    category = str(data.get("category") or "other")
    inputs = []
    for item in data.get("inputs") or []:
        kind = str(item.get("type") or "secret")
        if kind not in INPUT_TYPES:
            raise ValueError(f"{data.get('id')}: input type {kind}")
        inputs.append(CatalogInput(str(item["id"]), str(item.get("prompt") or item["id"]), kind,
                                   bool(item.get("required", True)), str(item.get("env") or "")))  # fmt: skip
    return CatalogEntry(
        id=str(data["id"]),
        name=str(data.get("name") or data["id"]),
        description=str(data.get("description") or ""),
        category=category if category in CATEGORIES else "other",
        transport=transport,
        url=str(server.get("url") or ""),
        command=str(server.get("command") or ""),
        args=tuple(str(a) for a in server.get("args") or []),
        env=tuple((str(k), str(v)) for k, v in (server.get("env") or {}).items()),
        headers=tuple((str(k), str(v)) for k, v in (server.get("headers") or {}).items()),
        inputs=tuple(inputs),
        oauth=str((data.get("auth") or {}).get("method") or "none") == "oauth",
        oauth_client=str((data.get("auth") or {}).get("client") or "dynamic") == "registered",
        callback_port=int((data.get("auth") or {}).get("callback_port") or 0),
        setup_url=str((data.get("auth") or {}).get("setup_url") or ""),
        icon_url=str(data.get("icon_url") or ""),
        publisher=str(data.get("publisher") or ""),
        website=str(data.get("website") or ""),
        icon=str(data.get("icon") or ""),
        official=bool(data.get("official")),
    )


@lru_cache(maxsize=1)
def load_catalog() -> tuple[CatalogEntry, ...]:
    folder = resources.files("orchstudio.catalog").joinpath("mcp")
    entries = []
    for item in sorted(folder.iterdir(), key=lambda p: p.name):
        if item.name.endswith(".toml"):
            entries.append(_entry(tomllib.loads(item.read_text(encoding="utf-8"))))
    return tuple(entries)


def catalog_entry(entry_id: str) -> CatalogEntry | None:
    return next((e for e in load_catalog() if e.id == entry_id), None)


# ---------------------------------------------------------------------------------------------- the MCP registry
def _get_json(url: str, timeout: float = 15) -> dict:
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "orch-studio"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise FlowError(f"the MCP registry did not answer: {exc}") from exc


def _env_name(server_name: str, var: str) -> str:
    base = re.sub(r"[^A-Z0-9]+", "_", server_name.split("/")[-1].upper()).strip("_")
    return f"ORCH_MCP_{base}_{re.sub(r'[^A-Z0-9]+', '_', var.upper()).strip('_')}"[:100]


def registry_entry(item: dict) -> CatalogEntry | None:
    """A registry server.json turned into what Orch Studio can add; None when it cannot run it."""
    data = item.get("server") if isinstance(item.get("server"), dict) else item
    name = str(data.get("name") or "")
    if not name:
        return None
    official = (item.get("_meta") or {}).get("io.modelcontextprotocol.registry/official") or {}
    icons = [i for i in data.get("icons") or [] if str(i.get("src") or "").startswith("https://")]
    common = dict(
        id=f"registry:{name}",
        name=str(data.get("title") or name.split("/")[-1]),
        description=str(data.get("description") or ""),
        category="other",
        publisher=name.split("/")[0],
        website=str(data.get("websiteUrl") or (data.get("repository") or {}).get("url") or ""),
        icon=str(icons[0]["src"]) if icons else "",
        official=False,
        source="registry",
        version=str(data.get("version") or official.get("version") or ""),
    )
    for remote in data.get("remotes") or []:
        kind = str(remote.get("type") or "")
        url = str(remote.get("url") or "")
        if kind not in ("streamable-http", "sse") or not url.startswith("https://") or "{" in url:
            continue
        headers, inputs = [], []
        for header in remote.get("headers") or []:
            hname = str(header.get("name") or "")
            if not hname:
                continue
            if header.get("isSecret") or hname.lower() == "authorization":
                var = _env_name(name, hname)
                inputs.append(CatalogInput(hname.lower(), str(header.get("description") or hname), "secret",
                                           bool(header.get("isRequired")), var))  # fmt: skip
                headers.append((hname, f"Bearer ${{{var}}}" if hname.lower() == "authorization" else f"${{{var}}}"))
            elif header.get("value"):
                headers.append((hname, str(header["value"])))
        return CatalogEntry(**common, transport="http" if kind == "streamable-http" else "sse", url=url,
                            headers=tuple(headers), inputs=tuple(inputs), oauth=not inputs)  # fmt: skip
    for package in data.get("packages") or []:
        kind, ident = str(package.get("registryType") or ""), str(package.get("identifier") or "")
        transport = str((package.get("transport") or {}).get("type") or "stdio")
        if transport != "stdio" or not ident:
            continue
        version = str(package.get("version") or "")
        if kind == "npm":
            command, args = "npx", ["-y", f"{ident}@{version}" if version else ident]
        elif kind == "pypi":
            command, args = "uvx", [f"{ident}=={version}" if version else ident]
        elif kind == "oci":
            command, args = "docker", ["run", "-i", "--rm", ident]
        else:
            continue
        env, inputs = [], []
        for var in package.get("environmentVariables") or []:
            vname = str(var.get("name") or "")
            if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", vname):
                continue
            if var.get("isSecret") or not var.get("default"):
                ref = _env_name(name, vname)
                inputs.append(CatalogInput(vname.lower(), str(var.get("description") or vname),
                                           "secret" if var.get("isSecret") else "string",
                                           bool(var.get("isRequired")), ref))  # fmt: skip
                env.append((vname, f"${{{ref}}}" if var.get("isSecret") else f"{{{{{vname.lower()}}}}}"))
            else:
                env.append((vname, str(var["default"])))
        return CatalogEntry(**common, transport="stdio", command=command, args=tuple(args), env=tuple(env),
                            inputs=tuple(inputs))  # fmt: skip
    return None


class McpRegistryClient:
    def __init__(self, home: Path, fetch=_get_json, now=time.time):
        self._cache = home / "cache" / "mcp-registry"
        self._fetch = fetch
        self._now = now

    def _cached(self, key: str, url: str) -> dict:
        path = self._cache / (hashlib.sha256(key.encode()).hexdigest()[:24] + ".json")
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if self._now() - float(data.get("at") or 0) < SEARCH_TTL:
                return data["body"]
        except (OSError, ValueError, KeyError):
            pass
        body = self._fetch(url)
        self._cache.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"at": self._now(), "body": body}), encoding="utf-8")
        return body

    def search(self, query: str, cursor: str = "") -> dict:
        params = {"search": query.strip(), "limit": "30", "version": "latest"}
        if cursor:
            params["cursor"] = cursor
        body = self._cached(f"search:{query}:{cursor}", f"{REGISTRY}/servers?{urllib.parse.urlencode(params)}")
        entries = [e for e in (registry_entry(i) for i in body.get("servers") or []) if e is not None]
        icons = self.icons([e.icon for e in entries if e.icon])
        return {
            "items": [(e, icons.get(e.icon, "")) for e in entries],
            "next": str((body.get("metadata") or {}).get("nextCursor") or ""),
        }

    def entry(self, name: str) -> CatalogEntry:
        quoted = urllib.parse.quote(name, safe="")
        body = self._cached(f"server:{name}", f"{REGISTRY}/servers/{quoted}/versions/latest")
        entry = registry_entry(body)
        if entry is None:
            raise FlowError(
                f"{name}: Orch Studio cannot run this server (no https remote and no npm, pypi or oci package)"
            )
        return entry

    # ------------------------------------------------------------------ icons, shown as data: URIs
    def icon(self, src: str) -> str:
        path = self._cache / "icons" / (hashlib.sha256(src.encode()).hexdigest()[:24])
        try:
            cached = path.read_text(encoding="utf-8")
            if cached or self._now() - path.stat().st_mtime < ICON_RETRY:
                return cached  # a picture, or a recent miss (tried again after a day)
        except OSError:
            pass
        data = ""
        try:
            req = urllib.request.Request(src, headers={"User-Agent": "orch-studio"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                kind = str(resp.headers.get_content_type() or "")
                raw = resp.read(ICON_MAX + 1)
            if kind in ICON_TYPES and len(raw) <= ICON_MAX:
                kind = "image/x-icon" if kind == "image/vnd.microsoft.icon" else kind
                data = f"data:{kind};base64,{base64.b64encode(raw).decode()}"
        except (urllib.error.URLError, TimeoutError, ValueError, OSError):
            data = ""
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data, encoding="utf-8")  # an empty file remembers a missing icon too
        return data

    def catalog_icons(self, entries) -> dict[str, str]:
        """Pictures of the catalog services Simple Icons does not have: the file's icon_url, else the site's favicon."""
        wanted = {}
        for e in entries:
            if e.icon:
                continue
            site = urllib.parse.urlsplit(e.website)
            src = e.icon_url or (f"https://{site.netloc}/favicon.ico" if site.scheme == "https" else "")
            if src:
                wanted[e.id] = src
        found = self.icons(list(wanted.values()))
        return {eid: found.get(src, "") for eid, src in wanted.items() if found.get(src)}

    def icons(self, sources: list[str]) -> dict[str, str]:
        sources = [s for s in dict.fromkeys(sources) if s.startswith("https://")]
        if not sources:
            return {}
        with ThreadPoolExecutor(max_workers=8) as pool:
            return dict(zip(sources, pool.map(self.icon, sources), strict=True))
