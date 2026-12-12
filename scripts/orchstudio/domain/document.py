"""Document: an artifact already parsed into frontmatter and sections (parsing lives in infrastructure)."""

from __future__ import annotations

from dataclasses import dataclass, field

from .identifiers import ids_in, kind_of


@dataclass(frozen=True)
class Item:
    """A line that defines a trace id, plus the ids it references."""

    id: str
    line: str
    refs: tuple[str, ...]

    def refs_of(self, kind: str) -> list[str]:
        return [r for r in self.refs if kind_of(r) == kind]


@dataclass
class Document:
    name: str
    frontmatter: dict
    sections: dict[str, list[str]] = field(default_factory=dict)
    body: str = ""
    location: str = ""

    def get(self, key: str, default=None):
        return self.frontmatter.get(key, default)

    @property
    def status(self):
        return self.frontmatter.get("status")

    @property
    def is_approved(self) -> bool:
        return self.status == "approved"

    def section(self, heading: str) -> list[str]:
        return [line for line in self.sections.get(heading, []) if line.strip()]

    def has_section(self, heading: str) -> bool:
        return heading in self.sections

    def items(self, heading: str, kind: str) -> dict[str, Item]:
        """Items whose id of `kind` is born in `heading`: the first id of that kind on the line."""
        out: dict[str, Item] = {}
        for line in self.section(heading):
            found = ids_in(line)
            own = next((i for i in found if kind_of(i) == kind), None)
            if own and own not in out:
                out[own] = Item(own, line.strip(), tuple(i for i in found if i != own))
        return out


def table_cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip("|").split("|")] if "|" in line else []
