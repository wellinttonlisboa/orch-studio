"""Markdown artifacts: simple frontmatter (key: value) plus '## ' sections. No YAML dependency."""

from __future__ import annotations

import re
from pathlib import Path

from ..domain.document import Document

COMMENT = re.compile(r"<!--.*?-->", re.S)
HEADING = re.compile(r"^##\s+(.+?)\s*$")


def split(text: str) -> tuple[str, str]:
    if text.startswith("---"):
        parts = text.split("\n---", 1)
        if len(parts) == 2:
            body = parts[1].split("\n", 1)[1] if "\n" in parts[1] else ""
            return parts[0][3:].strip("\n"), body
    return "", text


def parse_frontmatter(text: str) -> dict:
    data: dict = {}
    for line in text.splitlines():
        if not line.strip() or line.lstrip().startswith("#") or ":" not in line:
            continue
        key, _, value = line.partition(":")
        key, value = key.strip(), value.strip()
        if value.startswith("[") and value.endswith("]"):
            data[key] = [x.strip().strip("\"'") for x in value[1:-1].split(",") if x.strip()]
        elif value == "":
            data[key] = None
        else:
            value = value.strip("\"'")
            # Commit shas are numeric-looking but must stay strings (leading zeros).
            if key == "commits" or not re.fullmatch(r"-?\d+", value):
                data[key] = value
            else:
                data[key] = int(value)
    return data


def parse(text: str, name: str = "", location: str = "") -> Document:
    fm_text, body = split(text)
    sections: dict[str, list[str]] = {}
    current = None
    for line in COMMENT.sub("", body).splitlines():
        match = HEADING.match(line)
        if match:
            current = match.group(1)
            sections[current] = []
        elif current is not None:
            sections[current].append(line)
    return Document(name=name, frontmatter=parse_frontmatter(fm_text), sections=sections, body=body, location=location)


def update_frontmatter(text: str, updates: dict) -> str:
    fm_text, body = split(text)
    lines = fm_text.splitlines()
    for key, value in updates.items():
        rendered = f"{key}: {'' if value is None else value}".rstrip()
        for i, line in enumerate(lines):
            if re.match(rf"^{re.escape(key)}\s*:", line):
                lines[i] = rendered
                break
        else:
            lines.append(rendered)
    return "---\n" + "\n".join(lines) + "\n---\n" + body


def headings(text: str) -> list[str]:
    return re.findall(r"^##\s+(.+?)\s*$", text, re.M)


def without_comments(text: str) -> str:
    return COMMENT.sub("", split(text)[1])


class MarkdownParser:
    """DocumentParser adapter."""

    def parse_file(self, path: Path) -> Document:
        return parse(path.read_text(encoding="utf-8"), path.name, str(path))

    def body_without_comments(self, path: Path) -> str:
        return without_comments(path.read_text(encoding="utf-8"))


def upsert_table_rows(
    text: str, heading: str, rows: dict[str, list[str]], header: list[str], keep: tuple[int, ...] = ()
) -> str:
    """Insert or update table rows keyed by their first cell inside one '## ' section.

    Cells whose index is in `keep` are preserved when the existing value is meaningful (not empty or '-').
    Comments are left untouched; a header is added when the section has no table yet.
    """
    lines = text.split("\n")
    start = next((i for i, l in enumerate(lines) if HEADING.match(l) and HEADING.match(l).group(1) == heading), None)
    if start is None:
        return text.rstrip("\n") + f"\n\n## {heading}\n" + _table(header, rows.values()) + "\n"
    end = next((i for i in range(start + 1, len(lines)) if HEADING.match(lines[i])), len(lines))
    section = lines[start + 1 : end]
    in_comment, pending = False, dict(rows)
    has_table = False
    for i, line in enumerate(section):
        opens, closes = "<!--" in line, "-->" in line
        if in_comment or opens:
            in_comment = not closes if opens or in_comment else in_comment
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")] if line.strip().startswith("|") else []
        if not cells:
            continue
        has_table = True
        key = cells[0]
        if key in pending:
            new = list(pending.pop(key))
            for k in keep:
                if k < len(cells) and k < len(new) and cells[k] not in ("", "-"):
                    new[k] = cells[k]
            section[i] = "| " + " | ".join(new) + " |"
    if pending:
        extra = [("| " + " | ".join(r) + " |") for r in pending.values()]
        if not has_table:
            extra = _table(header, []).split("\n") + extra
        last = max((i for i, l in enumerate(section) if l.strip()), default=-1)
        section[last + 1 : last + 1] = extra
    return "\n".join(lines[: start + 1] + section + lines[end:])


def _table(header: list[str], rows) -> str:
    out = ["| " + " | ".join(header) + " |", "|" + " --- |" * len(header)]
    out += ["| " + " | ".join(r) + " |" for r in rows]
    return "\n".join(out)
