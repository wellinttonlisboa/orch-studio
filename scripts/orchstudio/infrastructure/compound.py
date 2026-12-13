"""Files that hold more than one artifact (plan.md, review.md, release.md), one part per H1 heading.

The rest of the code reads and writes each artifact as if it were a file of its own (a "view": frontmatter plus
its part). Here the view is cut out of the shared file and put back. Frontmatter keys about the state of an
artifact (status, approval, skill...) are kept per part with a prefix (analysis_status, test_design_status...);
the other keys (card id, versions, verdict...) are shared by the file.
"""

from __future__ import annotations

import re

from . import markdown

PART_KEYS = (
    "artifact",
    "status",
    "skill",
    "skill_version",
    "created_at",
    "approved_by",
    "approved_at",
    "reviewer_context",
)
H1 = re.compile(r"^#\s+(.+?)\s*$")


def prefix(kind: str) -> str:
    return kind.replace("-", "_") + "_"


def _key(line: str) -> str | None:
    if ":" not in line or line.startswith((" ", "\t", "#")):
        return None
    return line.split(":", 1)[0].strip() or None


def split_parts(body: str, titles: dict[str, str]) -> tuple[str, dict[str, str]]:
    """(text before the first part, {kind: text of its part from its H1 heading})."""
    owner_of = {title: kind for kind, title in titles.items()}
    preamble: list[str] = []
    parts: dict[str, list[str]] = {}
    current = None
    in_fence = False
    for line in body.splitlines(keepends=True):
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
        match = None if in_fence else H1.match(line)
        if match:
            title = next((t for t in owner_of if match.group(1).startswith(t)), None)
            if title:
                current = owner_of[title]
                parts.setdefault(current, [])
        (parts[current] if current else preamble).append(line)
    return "".join(preamble), {k: "".join(v) for k, v in parts.items()}


def view(text: str, kind: str, titles: dict[str, str]) -> str | None:
    """The artifact `kind` of a shared file as a document of its own, or None when the file has no such part."""
    fm_text, body = markdown.split(text)
    preamble, parts = split_parts(body, titles)
    if kind not in parts:
        return None
    own, others = prefix(kind), [prefix(k) for k in titles if k != kind]
    lines = []
    for line in fm_text.splitlines():
        key = _key(line)
        if key and key.startswith(own) and key[len(own) :] in PART_KEYS:
            lines.append(line[len(own) :])
        elif key and any(key.startswith(p) and key[len(p) :] in PART_KEYS for p in others):
            continue
        else:
            lines.append(line)
    return "---\n" + "\n".join(lines) + "\n---\n" + preamble + parts[kind]


def merge(current: str | None, kind: str, document: str, titles: dict[str, str]) -> str:
    """Puts the artifact `kind` (a document of its own) back into the shared file `current`."""
    v_fm, v_body = markdown.split(document)
    v_pre, v_parts = split_parts(v_body, titles)
    part = v_parts.get(kind)
    if part is None:  # the heading was lost: keep the text under the part's own heading
        part = f"# {titles[kind]}\n\n{v_body.lstrip()}"
        v_pre = ""
    own = prefix(kind)
    shared_updates, own_lines = [], []
    for line in v_fm.splitlines():
        key = _key(line)
        if key in PART_KEYS:
            own_lines.append(own + line)
        elif key:
            shared_updates.append((key, line))
    if current:
        c_fm, c_body = markdown.split(current)
        c_pre, c_parts = split_parts(c_body, titles)
    else:
        c_fm, c_pre, c_parts = "", v_pre, {}

    def is_own(line: str) -> bool:
        key = _key(line) or ""
        return key.startswith(own) and key[len(own) :] in PART_KEYS

    existing = c_fm.splitlines()
    at = next((i for i, line in enumerate(existing) if is_own(line)), None)
    lines = [line for line in existing if not is_own(line)]
    for key, line in shared_updates:
        index = next((i for i, existing in enumerate(lines) if _key(existing) == key), None)
        if index is None:
            lines.append(line)
        else:
            lines[index] = line
    if at is None:
        lines += own_lines
    else:  # keep the part's keys where they were
        lines[at:at] = own_lines
    c_parts[kind] = part if part.endswith("\n") else part + "\n"
    ordered = [c_parts[k] for k in titles if k in c_parts]
    body = c_pre or v_pre
    for chunk in ordered:
        if body and not body.endswith("\n\n"):
            body = body.rstrip("\n") + "\n\n"
        body += chunk
    return "---\n" + "\n".join(lines) + "\n---\n" + body
