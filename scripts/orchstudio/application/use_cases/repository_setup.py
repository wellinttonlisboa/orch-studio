"""Repository setup and the AGENTS.md guide maintained by the init skill."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from ...domain import project_profile as profile_text
from ..errors import FlowError
from ..ports import AgentsGuide, ProjectFilesInstaller, ProjectScanner, TemplateCatalog, VersionControl, Workspace

FLOW_TEMPLATE = "agents-flow.md"
PROJECT_BLOCKS = ("project", "stack", "map", "architecture", "conventions")
STACK_FILES = (
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "package.json",
    "requirements.txt",
    "pyproject.toml",
    "go.mod",
    "Dockerfile",
    "docker-compose.yml",
    ".gitlab-ci.yml",
    "Makefile",
)
IGNORED_PREFIXES = ("specs/", ".orch/", "scripts/orch", "tests/", "AGENTS.md", "CLAUDE.md", ".gitignore")


OFFICIAL = "claude-plugins-official"
# Language servers give the agents code intelligence (definitions, references, diagnostics) in build and review;
# security-guidance warns about injection, XSS and secrets as code is written. All from Anthropic's marketplace.
LANGUAGE_PLUGINS = {
    "java": "jdtls-lsp",
    "kotlin": "jdtls-lsp",
    "typescript": "typescript-lsp",
    "javascript": "typescript-lsp",
    "python": "pyright-lsp",
}
ALWAYS_PLUGINS = ("security-guidance",)


def plugins_for(languages: list[str]) -> list[str]:
    if not languages:
        return []
    names = [LANGUAGE_PLUGINS[l.lower()] for l in languages if l.lower() in LANGUAGE_PLUGINS]
    return [f"{n}@{OFFICIAL}" for n in dict.fromkeys(names + list(ALWAYS_PLUGINS))]


class InitRepository:
    def __init__(
        self,
        workspace: Workspace,
        agents: AgentsGuide,
        templates: TemplateCatalog,
        project_files: ProjectFilesInstaller | None = None,
        scanner: ProjectScanner | None = None,
        today: str = "",
    ):
        self._workspace, self._agents, self._templates, self._project_files = (
            workspace,
            agents,
            templates,
            project_files,
        )
        self._scanner, self._today = scanner, today

    def execute(self, link_claude: bool, update_files: bool = False) -> list[str]:
        if update_files and self._project_files is not None and (pending := self._project_files.unreleased()):
            raise FlowError(
                f"Orch Studio has {len(pending)} skill(s) changed without a release ({', '.join(pending)}): "
                f"release them in the Orch Studio repository first (orch skills release <skill> --bump patch "
                f'--note "..."), then update the project files'
            )
        notes = self._workspace.prepare()
        if self._project_files is not None:
            added, updated = self._project_files.install(self._workspace.root, update_files)
            if added:
                notes.append(
                    f"Orch Studio files: {len(added)} added (templates, context, skills, subagents, "
                    f"Claude Code settings, CI jobs)"
                )
            if updated:
                notes.append(
                    f"Orch Studio files: {len(updated)} shared file(s) updated; review the diff and release "
                    f"changed skills with orch skills release"
                )
                notes += [f"  {path}" for path in updated]
        if self._templates.exists(FLOW_TEMPLATE):
            notes += self._agents.sync(self._templates.text(FLOW_TEMPLATE), link_claude)
        if self._scanner is not None:
            notes += self._detect()
        return notes

    def _detect(self) -> list[str]:
        """What the files tell, written where nobody wrote yet: AGENTS.md stack and map, .orch/context/stack.md and
        testing.md while they are Orch Studio's examples, and test suites while .orch/config.json has Orch Studio's."""
        profile = self._scanner.scan()
        if profile.empty:
            return ["no source code found: the init skill fills AGENTS.md and .orch/context/ when there is code"]
        notes, day, root = [], self._today, self._workspace.root
        langs = ", ".join(name for name, _ in profile.languages[:3])
        notes.append(
            f"detected: {langs}; build {', '.join(profile.build_tools) or 'none'}"
            + (f"; {', '.join(profile.frameworks[:4])}" if profile.frameworks else "")
        )
        for block, text in (
            ("stack", profile_text.stack_block(profile, day)),
            ("map", profile_text.map_block(profile, day)),
        ):
            if self._agents.prefill_block(block, text):
                notes.append(f"AGENTS.md: block '{block}' filled from the files")
        for name, text in (
            ("stack.md", profile_text.stack_context(profile, day)),
            ("testing.md", profile_text.testing_context(profile, day)),
        ):
            target = f".orch/context/{name}"
            path = root / target
            original = self._project_files.original(target, root) if self._project_files else None
            if path.exists() and original is not None and path.read_text(encoding="utf-8") == original:
                path.write_text(text, encoding="utf-8")
                notes.append(f"{target}: filled from the files")
        notes += self._suites(profile)
        notes += self._plugins(profile)
        return notes

    def _plugins(self, profile) -> list[str]:
        """Claude Code plugins that fit the stack, enabled for the project in .claude/settings.json (each developer
        installs them once; a plugin the team turned off stays off)."""
        wanted = plugins_for([name for name, _ in profile.languages])
        path = self._workspace.root / ".claude" / "settings.json"
        if not wanted or not path.exists():
            return []
        try:
            settings = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            return []
        enabled = settings.setdefault("enabledPlugins", {})
        added = [p for p in wanted if p not in enabled]
        if not added:
            return []
        enabled.update({p: True for p in added})
        path.write_text(json.dumps(settings, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return [
            f".claude/settings.json: plugins for the stack enabled ({', '.join(p.split('@')[0] for p in added)}); "
            f"install them with /plugin in Claude Code"
        ]

    def _suites(self, profile) -> list[str]:
        suites = profile_text.test_suites(profile)
        path = self._workspace.root / ".orch" / "config.json"
        original = (
            self._project_files.original(".orch/config.json", self._workspace.root) if self._project_files else None
        )
        if not suites or not path.exists() or original is None:
            return []
        try:
            config, bundled = json.loads(path.read_text(encoding="utf-8")), json.loads(original)
        except ValueError:
            return []
        if config.get("test_suites") != bundled.get("test_suites"):
            return []  # the team already set its suites
        config["test_suites"] = suites
        path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return [f".orch/config.json: test suites {', '.join(suites)} set from the detected commands"]


@dataclass
class AgentsStatusView:
    blocks: dict[str, bool]
    last_update: str
    since: str | None
    changed_files: list[str] = field(default_factory=list)
    likely_blocks: list[str] = field(default_factory=list)


class AgentsStatus:
    def __init__(self, agents: AgentsGuide, vcs: VersionControl):
        self._agents, self._vcs = agents, vcs

    def execute(self) -> AgentsStatusView:
        if not self._agents.exists():
            raise FlowError("AGENTS.md does not exist; run: orch init")
        since = self._agents.last_commit()
        view = AgentsStatusView(self._agents.blocks_status(), self._agents.last_update(), since)
        if not since:
            return view
        files = [
            f
            for f in self._vcs.changed_files(since)
            if f and not f.startswith(IGNORED_PREFIXES) and "__pycache__" not in f
        ]
        hints = set()
        for f in files:
            if Path(f).name in STACK_FILES:
                hints.add("stack")
            if f.count("/") <= 1:
                hints.add("map")
            if any(k in f.lower() for k in ("config", "security", "migration", "client", "gateway", "adapter")):
                hints.add("architecture")
        view.changed_files, view.likely_blocks = files, sorted(hints)
        return view


class SetAgentsBlock:
    def __init__(self, agents: AgentsGuide):
        self._agents = agents

    def execute(self, block: str, content: str) -> None:
        if not self._agents.exists():
            raise FlowError("AGENTS.md does not exist; run: orch init")
        if block not in PROJECT_BLOCKS:
            raise FlowError(f"block must be one of: {', '.join(PROJECT_BLOCKS)} (flow and meta belong to the script)")
        self._agents.set_block(block, content)
