"""AGENTS.md with managed blocks: <!-- orch:begin:name --> ... <!-- orch:end:name -->."""

from __future__ import annotations

import re
from pathlib import Path

from ..domain import vocabulary as voc
from . import markdown

BLOCKS = ("meta", "project", "stack", "map", "architecture", "conventions", "flow")
PROJECT_BLOCKS = ("project", "stack", "map", "architecture", "conventions")


def _pattern(name: str):
    return re.compile(rf"(<!-- orch:begin:{name} -->\n)(.*?)(<!-- orch:end:{name} -->)", re.S)


def get_block(text: str, name: str) -> str | None:
    match = _pattern(name).search(text)
    return match.group(2) if match else None


def put_block(text: str, name: str, content: str) -> str:
    content = content.rstrip("\n") + "\n" if content.strip() else ""
    return _pattern(name).sub(lambda m: m.group(1) + content + m.group(3), text, count=1)


def is_filled(content: str | None) -> bool:
    return bool(content and markdown.COMMENT.sub("", content).strip())


# What Claude Code loads in every session besides AGENTS.md (short files written by the init skill).
CLAUDE_IMPORTS = (
    "@AGENTS.md",
    "@.orch/context/principles.md",
    "@.orch/context/architecture.md",
    "@.orch/context/conventions.md",
)
TESTING_RULE = "orch-testing.md"
TESTING_RULE_TEXT = """---
paths: ["**/test/**", "**/tests/**", "**/__tests__/**", "**/*Test.java", "**/*Tests.java", "**/*IT.java", "**/*.test.*", "**/*.spec.*", "**/test_*.py", "**/*_test.py", "**/*_test.go"]
---

# Testes deste projeto

Esta regra carrega quando você lê ou edita um arquivo de teste. Antes de escrever ou mudar testes, siga
`.orch/context/testing.md` (como rodar, onde ficam, o que simular) e, num card, o Plano de testes do `plan.md`.
Nada de dado real de paciente em teste: use dados fictícios.

@.orch/context/testing.md
"""


class MarkdownAgentsGuide:
    def __init__(self, root: Path, templates, vcs, clock):
        self._path, self._claude = root / "AGENTS.md", root / "CLAUDE.md"
        self._templates, self._vcs, self._clock = templates, vcs, clock

    def exists(self) -> bool:
        return self._path.exists()

    def _text(self) -> str:
        return self._path.read_text(encoding="utf-8")

    def _meta(self, state: str) -> str:
        return f"> {state} ({self._clock.now()[:10]}, commit `{self._vcs.head() or 'no git'}`)."

    def sync(self, flow_text: str, link_claude: bool) -> list[str]:
        template = self._templates.text("agents.md")
        notes = []
        if self.exists():
            text = self._text()
            for name in BLOCKS:
                if get_block(text, name) is None:
                    section = re.search(
                        rf"(## [^\n]+\n)?<!-- orch:begin:{name} -->.*?<!-- orch:end:{name} -->\n", template, re.S
                    ).group(0)
                    anchor = text.find(voc.TEAM_NOTES_HEADING)
                    text = (
                        (text[:anchor] + section + "\n" + text[anchor:])
                        if anchor >= 0
                        else text.rstrip() + "\n\n" + section
                    )
                    notes.append(f"block '{name}' added to AGENTS.md")
            notes.append("AGENTS.md updated (flow block regenerated; everything else preserved)")
        else:
            text = put_block(template, "meta", self._meta(voc.AGENTS_META["created"]))
            notes.append("AGENTS.md created; run the init skill to fill the project blocks")
        self._path.write_text(put_block(text, "flow", flow_text), encoding="utf-8")
        if link_claude or self._claude.exists():  # a project that already uses Claude Code keeps its imports current
            notes += self._link_claude()
        return notes

    def _link_claude(self) -> list[str]:
        """CLAUDE.md imports AGENTS.md (shared with other agents) and the short context every session needs: the
        architecture and the conventions. Testing guidance comes by path (.claude/rules/orch-testing.md)."""
        self._rule()
        current = self._claude.read_text(encoding="utf-8") if self._claude.exists() else ""
        lines = current.splitlines()
        missing = [i for i in CLAUDE_IMPORTS if i not in lines]
        if not missing:
            return []
        head = list(CLAUDE_IMPORTS)
        rest = [l for l in lines if l not in CLAUDE_IMPORTS]
        while rest and not rest[0].strip():
            rest.pop(0)
        text = "\n".join(head) + "\n" + ("\n" + "\n".join(rest) + "\n" if rest else "")
        self._claude.write_text(text, encoding="utf-8")
        return ["CLAUDE.md imports " + ", ".join(m.lstrip("@") for m in missing)]

    def _rule(self) -> None:
        path = self._path.parent / ".claude" / "rules" / TESTING_RULE
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(TESTING_RULE_TEXT, encoding="utf-8")

    def blocks_status(self) -> dict[str, bool]:
        text = self._text()
        return {name: is_filled(get_block(text, name)) for name in PROJECT_BLOCKS}

    def empty_blocks(self) -> list[str]:
        return [name for name, filled in self.blocks_status().items() if not filled]

    def last_commit(self) -> str | None:
        match = re.search(r"commit `([0-9a-f]{4,40})`", get_block(self._text(), "meta") or "")
        return match.group(1) if match else None

    def last_update(self) -> str:
        return (get_block(self._text(), "meta") or "").strip().lstrip("> ") or "unknown"

    def prefill_block(self, name: str, content: str) -> bool:
        """Writes a block only while it is empty, without marking the project as analyzed (orch init detection)."""
        text = self._text()
        if is_filled(get_block(text, name)) or not content.strip():
            return False
        self._path.write_text(put_block(text, name, content), encoding="utf-8")
        return True

    def set_block(self, name: str, content: str) -> None:
        text = put_block(self._text(), name, content)
        text = put_block(text, "meta", self._meta(voc.AGENTS_META["updated"]))
        self._path.write_text(text, encoding="utf-8")
