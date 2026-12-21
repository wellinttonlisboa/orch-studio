"""Claude Code plugins as a source of MCP servers: the marketplaces the developer's Claude Code knows, what each plugin
brings (MCP servers, skills, commands, agents, hooks) and its logo, read from Claude Code's own files. Installing,
removing and adding a marketplace go through the claude CLI, so Claude Code stays the one that manages plugins."""

from __future__ import annotations

import base64
import json
import re
import subprocess
from pathlib import Path

from ..application.errors import FlowError
from .mcp_login import _clean, claude_bin

LOGO_MAX = 96 * 1024
LOGO_TYPES = {".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg"}
LOGO_PLACES = ("assets/logo.svg", "assets/logo.png", "assets/icon.svg", "assets/icon.png", ".claude-plugin/icon.png",
               ".claude-plugin/icon.svg", "logo.svg", "logo.png", "icon.svg", "icon.png")  # fmt: skip
PLUGIN_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,99}@[A-Za-z0-9][A-Za-z0-9._-]{0,99}$")
MARKET_SOURCE = re.compile(r"^([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+|https://[^\s]+)$")


def _read_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _logo(folder: Path, declared: str = "") -> str:
    for rel in ([declared] if declared else []) + list(LOGO_PLACES):
        path = (folder / rel).resolve()
        if not str(path).startswith(str(folder.resolve())) or not path.is_file():
            continue
        kind = LOGO_TYPES.get(path.suffix.lower())
        if kind is None:
            continue
        try:
            raw = path.read_bytes()
        except OSError:
            continue
        if len(raw) <= LOGO_MAX:
            return f"data:{kind};base64,{base64.b64encode(raw).decode()}"
    return ""


def _names(folder: Path, pattern: str) -> list[str]:
    return sorted({p.parent.name if p.name == "SKILL.md" else p.stem for p in folder.glob(pattern)})[:50]


def _contents(folder: Path | None, entry: dict) -> dict:
    """What a plugin brings. A plugin outside the marketplace clone is only known from its entry until installed."""
    manifest = _read_json(folder / ".claude-plugin" / "plugin.json") if folder else {}
    servers = manifest.get("mcpServers") if isinstance(manifest.get("mcpServers"), dict) else None
    if servers is None and folder is not None:
        servers = _read_json(folder / ".mcp.json").get("mcpServers")
    if servers is None and isinstance(entry.get("mcpServers"), dict):
        servers = entry["mcpServers"]
    known = folder is not None or servers is not None
    mcp = []
    for name, data in (servers or {}).items():
        data = data if isinstance(data, dict) else {}
        url = str(data.get("url") or "")
        mcp.append({"name": str(name), "address": url or " ".join([str(data.get("command") or ""),
                                                                     *map(str, data.get("args") or [])]).strip(),
                    "remote": bool(url)})  # fmt: skip
    hooks: list[str] = []
    if folder is not None:
        hook_data = _read_json(folder / "hooks" / "hooks.json").get("hooks") or manifest.get("hooks") or {}
        hooks = sorted(hook_data) if isinstance(hook_data, dict) else []
    return {
        "known": known,
        "mcp": mcp,
        "skills": _names(folder, "skills/*/SKILL.md") if folder else [],
        "commands": _names(folder, "commands/*.md") if folder else [],
        "agents": _names(folder, "agents/*.md") if folder else [],
        "hooks": hooks,
    }


class PluginMarketplaces:
    def __init__(self, home: Path, env: dict, run=subprocess.run):
        self._home = home  # the developer's home (Claude Code keeps plugins in ~/.claude/plugins)
        self._env = env
        self._run = run

    @property
    def _plugins(self) -> Path:
        return self._home / ".claude" / "plugins"

    def marketplaces(self) -> list[dict]:
        known = _read_json(self._plugins / "known_marketplaces.json")
        out = []
        for name, data in sorted(known.items()):
            data = data if isinstance(data, dict) else {}
            source = data.get("source") or {}
            label = (
                str(source.get("repo") or source.get("url") or source.get("path") or "")
                if isinstance(source, dict)
                else str(source)
            )
            location = Path(str(data.get("installLocation") or self._plugins / "marketplaces" / name))
            out.append({"name": str(name), "source": label, "location": location})
        return out

    def installed(self) -> dict[str, str]:
        data = _read_json(self._plugins / "installed_plugins.json").get("plugins") or {}
        out = {}
        for key, installs in data.items():
            first = (installs[0] if isinstance(installs, list) and installs else installs) or {}
            out[str(key)] = str(first.get("scope") or "user") if isinstance(first, dict) else "user"
        return out

    def view(self, query: str = "", only_mcp: bool = True) -> dict:
        installed = self.installed()
        text = query.strip().lower()
        items, markets = [], []
        for market in self.marketplaces():
            catalog = _read_json(market["location"] / ".claude-plugin" / "marketplace.json")
            entries = [e for e in catalog.get("plugins") or [] if isinstance(e, dict) and e.get("name")]
            markets.append({"name": market["name"], "source": market["source"], "plugins": len(entries)})
            for entry in entries:
                source = entry.get("source")
                folder = None
                if isinstance(source, str) and source.startswith("./"):
                    candidate = (market["location"] / source).resolve()
                    if str(candidate).startswith(str(market["location"].resolve())) and candidate.is_dir():
                        folder = candidate
                inside = _contents(folder, entry)
                if only_mcp and inside["known"] and not inside["mcp"]:
                    continue
                pid = f"{entry['name']}@{market['name']}"
                author = entry.get("author")
                item = {
                    "id": pid,
                    "name": str(entry["name"]),
                    "marketplace": market["name"],
                    "description": " ".join(str(entry.get("description") or "").split())[:300],
                    "version": str(entry.get("version") or ""),
                    "author": str(author.get("name") or "") if isinstance(author, dict) else str(author or ""),
                    "category": str(entry.get("category") or ""),
                    "iconData": _logo(folder, str(entry.get("logo") or entry.get("icon") or "")) if folder else "",
                    "installed": pid in installed,
                    "scope": installed.get(pid, ""),
                    **inside,
                }
                haystack = " ".join([item["name"], item["description"], item["category"], item["author"]]).lower()
                if text and text not in haystack:
                    continue
                items.append(item)
        items.sort(key=lambda i: (not i["mcp"], i["name"].lower()))
        return {"marketplaces": markets, "items": items}

    # ------------------------------------------------------------------ changes, through the claude CLI
    def _claude(self, args: list[str], cwd: Path) -> str:
        try:
            done = self._run([claude_bin(self._env), "plugin", *args], cwd=cwd, env=self._env, stdin=subprocess.DEVNULL,
                             capture_output=True, text=True, timeout=180)  # fmt: skip
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise FlowError(f"claude plugin {args[0]} did not finish: {exc}") from exc
        if done.returncode != 0:
            raise FlowError(f"claude plugin {' '.join(args[:2])}: {_clean(done.stderr or done.stdout).strip()[:300]}")
        return _clean(done.stdout)

    def install(self, plugin: str, scope: str, cwd: Path) -> None:
        if not PLUGIN_ID.match(plugin):
            raise FlowError("a plugin is named name@marketplace")
        if scope not in ("user", "project"):
            raise FlowError("a plugin is installed for you or for this project")
        self._claude(["install", plugin, "--scope", scope], cwd)

    def uninstall(self, plugin: str, scope: str, cwd: Path) -> None:
        if not PLUGIN_ID.match(plugin):
            raise FlowError("a plugin is named name@marketplace")
        self._claude(["uninstall", plugin, "--scope", scope or "user"], cwd)

    def add_marketplace(self, source: str, cwd: Path) -> None:
        source = source.strip()
        if not MARKET_SOURCE.match(source):
            raise FlowError("a marketplace is owner/repo on GitHub or an https git address")
        self._claude(["marketplace", "add", source], cwd)
