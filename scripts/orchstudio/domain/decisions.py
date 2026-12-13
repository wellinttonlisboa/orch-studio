"""Decisions only a developer makes about an artifact, written into its text by the engine (never by an agent)."""

from __future__ import annotations

import re

from . import vocabulary as voc

_FINDING_LINE = r"^(?P<line>[ \t]*-[ \t]*\*\*{id}\*\*[^\n]*)$"


def accept_findings(text: str, ids: list[str], developer: str, day: str, reason: str) -> str:
    """The review text with each FINDING moved from [open] to [accepted], signed with the developer's reason."""
    reason = " ".join((reason or "").split()) or voc.DECIDED["accepted_as_written"]
    for fid in ids:
        match = re.search(_FINDING_LINE.format(id=re.escape(fid)), text, re.MULTILINE)
        if not match:
            raise ValueError(f"{fid} not found in the review")
        line = match["line"]
        if "[open]" not in line:
            raise ValueError(f"{fid} is not open")
        signed = (
            line.replace("[open]", "[accepted]", 1)
            + " — "
            + voc.DECIDED["accepted"].format(developer=developer, day=day, reason=reason)
        )
        text = text[: match.start("line")] + signed + text[match.end("line") :]
    return text


def record_verdict(text: str, verdict: str, developer: str, day: str, reason: str) -> str:
    """The signoff body with the developer's verdict right under the verdict heading (the frontmatter is the engine's)."""
    line = (
        voc.DECIDED["verdict"]
        .format(verdict=verdict, developer=developer, day=day, reason=" ".join((reason or "").split()))
        .rstrip()
        + "\n"
    )
    heading = re.search(rf"^##[ \t]+{re.escape(voc.VERDICT)}[ \t]*\n", text, re.MULTILINE)
    if not heading:
        return text.rstrip("\n") + f"\n\n## {voc.VERDICT}\n{line}"
    at = heading.end()
    comment = re.match(r"[ \t]*<!--.*?-->[ \t]*\n", text[at:], re.DOTALL)
    if comment:
        at += comment.end()
    return text[:at] + line + text[at:]
