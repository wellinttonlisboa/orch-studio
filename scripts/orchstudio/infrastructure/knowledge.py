"""What the project knows beyond a single card, in the formats Claude Code reads by itself.

- ADRs (architecture decision records) in docs/adr/ADR-0001-<slug>.md. An index of the accepted ones goes to
  .claude/rules/adr-index.md, so every Claude session knows them and opens the full ADR when its subject comes up.
- Rules in .claude/rules/<slug>.md: loaded by Claude Code in every session, or only for the files of `paths:`.
- Memories in .claude/rules/project-memory.md: short facts about the project, one per line (MEMORY-n).

Agents never change these directly: the knowledge skill writes proposals in .orch/knowledge/proposals/ and a developer
accepts or discards each one in Orch Studio. What a developer creates or accepts goes straight to its place. Nothing
is deleted: discarded proposals and removed rules go to .orch/knowledge/archive/.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import asdict, dataclass, field
from pathlib import Path

from ..application.errors import FlowError
from . import markdown

KINDS = ("adr", "rule", "memory")
ADR_STATUSES = ("proposed", "accepted", "rejected", "superseded", "deprecated")
NEEDS = ("high", "medium", "low")
MEMORY_LINE = re.compile(r"^-\s+\*\*(MEMORY-\d+)\*\*\s*(.*)$")


@dataclass
class Entry:
    kind: str  # adr | rule | memory
    id: str  # ADR-3, a rule's slug, MEMORY-2, or the proposal's id
    title: str
    body: str = ""
    status: str = ""  # adr: proposed/accepted/...; proposal: proposed
    path: str = ""  # relative to the repository
    paths: str = ""  # rule: files it applies to ("src/**/*.java"); empty = every session
    source: str = ""  # where it came from: "000003 DECISION-3", "agente", a developer's name
    reason: str = ""  # proposal: why the agent suggests it
    date: str = ""
    extra: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)


def slugify(text: str, limit: int = 60) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")[:limit].strip("-") or "item"


def _frontmatter(data: dict) -> str:
    lines = []
    for key, value in data.items():
        if value in (None, ""):
            continue
        value = str(value).replace("\n", " ")
        if key == "title" and (":" in value or value.startswith(("'", '"', "[", "{"))):
            value = '"' + value.replace('"', "'") + '"'
        lines.append(f"{key}: {value}")
    return "---\n" + "\n".join(lines) + "\n---\n"


class FileKnowledgeBase:
    ADR_DIR = Path("docs") / "adr"
    RULES_DIR = Path(".claude") / "rules"
    MEMORY_FILE = RULES_DIR / "project-memory.md"
    ADR_INDEX = RULES_DIR / "adr-index.md"
    PROPOSALS = Path(".orch") / "knowledge" / "proposals"
    ARCHIVE = Path(".orch") / "knowledge" / "archive"
    OWN_RULES = ("project-memory.md", "adr-index.md", "orch-testing.md")  # written by orch, not by developers

    def __init__(self, root: Path, clock=None):
        self._root, self._clock = root, clock

    def _today(self) -> str:
        return (self._clock.now() if self._clock else "")[:10]

    def _rel(self, path: Path) -> str:
        return path.relative_to(self._root).as_posix()

    # ---------------------------------------------------------------- reading
    def snapshot(self) -> dict:
        return {
            "adrs": [e.to_dict() for e in self.adrs()],
            "rules": [e.to_dict() for e in self.rules()],
            "memories": [e.to_dict() for e in self.memories()],
            "proposals": [e.to_dict() for e in self.proposals()],
        }

    def adrs(self) -> list[Entry]:
        out = []
        for path in sorted((self._root / self.ADR_DIR).glob("ADR-*.md")):
            fm_text, body = markdown.split(path.read_text(encoding="utf-8"))
            fm = markdown.parse_frontmatter(fm_text)
            number = re.match(r"ADR-0*(\d+)", path.name)
            text = re.sub(r"^\s*#\s+.+\n?", "", body, count=1).strip()  # the H1 repeats id and title
            out.append(
                Entry(
                    "adr",
                    str(fm.get("id") or f"ADR-{number.group(1) if number else '?'}"),
                    str(fm.get("title") or path.stem),
                    text,
                    str(fm.get("status") or "accepted"),
                    self._rel(path),
                    "",
                    str(fm.get("source") or ""),
                    "",
                    str(fm.get("date") or ""),
                    {k: str(fm[k]) for k in ("supersedes", "superseded_by") if fm.get(k)},
                )
            )
        return out

    def rules(self) -> list[Entry]:
        out = []
        base = self._root / self.RULES_DIR
        for path in sorted(base.glob("*.md")) if base.is_dir() else []:
            if path.name in self.OWN_RULES:
                continue
            fm_text, body = markdown.split(path.read_text(encoding="utf-8"))
            fm = markdown.parse_frontmatter(fm_text)
            heading = re.search(r"^#\s+(.+)$", body, re.M)
            text = re.sub(r"^#\s+.+\n?", "", body, count=1, flags=re.M).strip() if heading else body.strip()
            paths = fm.get("paths") or ""
            out.append(
                Entry(
                    "rule",
                    path.stem,
                    str(fm.get("title") or (heading.group(1) if heading else path.stem)),
                    text,
                    "active",
                    self._rel(path),
                    ", ".join(paths) if isinstance(paths, list) else str(paths),
                    str(fm.get("source") or ""),
                )
            )
        return out

    def memories(self) -> list[Entry]:
        path = self._root / self.MEMORY_FILE
        if not path.exists():
            return []
        out = []
        for line in path.read_text(encoding="utf-8").splitlines():
            match = MEMORY_LINE.match(line.strip())
            if match:
                out.append(
                    Entry(
                        "memory",
                        match.group(1),
                        match.group(2).strip(),
                        match.group(2).strip(),
                        "active",
                        self._rel(path),
                    )
                )
        return out

    def proposals(self) -> list[Entry]:
        out = []
        for kind in KINDS:
            for path in sorted((self._root / self.PROPOSALS / kind).glob("*.md")):
                fm_text, body = markdown.split(path.read_text(encoding="utf-8"))
                fm = markdown.parse_frontmatter(fm_text)
                out.append(
                    Entry(
                        kind,
                        f"{kind}/{path.stem}",
                        str(fm.get("title") or path.stem),
                        body.strip(),
                        "proposed",
                        self._rel(path),
                        str(fm.get("paths") or ""),
                        str(fm.get("source") or "agente"),
                        str(fm.get("reason") or ""),
                        str(fm.get("date") or ""),
                        {k: str(fm[k]) for k in ("need", "supersedes") if fm.get(k)},
                    )
                )
        return out

    def adr_of(self, card: str) -> dict[str, str]:
        """Decisions of a card that are an ADR (DECISION-3 -> ADR-2) or wait as a proposal (-> "proposed")."""
        out = {}
        for proposal in self.proposals():
            match = (
                re.match(rf"^{re.escape(str(card))}\s+(DECISION-\d+)$", proposal.source)
                if proposal.kind == "adr"
                else None
            )
            if match:
                out[match.group(1)] = "proposed"
        for adr in self.adrs():
            match = re.match(rf"^{re.escape(str(card))}\s+(DECISION-\d+)$", adr.source)
            if match:
                out[match.group(1)] = adr.id
        return out

    # ---------------------------------------------------------------- writing (developers)
    def create(
        self,
        kind: str,
        title: str,
        body: str,
        paths: str = "",
        source: str = "",
        context: str = "",
        consequences: str = "",
        alternatives: str = "",
        supersedes: str = "",
    ) -> Entry:
        title, body = title.strip(), body.strip()
        if kind not in KINDS:
            raise FlowError(f"kind must be one of: {', '.join(KINDS)}")
        if not title and kind != "memory":
            raise FlowError("a title is required")
        if kind == "memory":
            return self._add_memory(title or body)
        if not body:
            raise FlowError("the text is required")
        if kind == "rule":
            return self._write_rule(title, body, paths, source)
        return self._write_adr(title, body, source, context, consequences, alternatives, supersedes)

    def _next_adr(self) -> int:
        numbers = [
            int(m.group(1))
            for p in (self._root / self.ADR_DIR).glob("ADR-*.md")
            for m in [re.match(r"ADR-0*(\d+)", p.name)]
            if m
        ]
        return max(numbers or [0]) + 1

    def _write_adr(
        self,
        title: str,
        decision: str,
        source: str,
        context: str = "",
        consequences: str = "",
        alternatives: str = "",
        supersedes: str = "",
    ) -> Entry:
        old = None
        if supersedes:
            old = next((a for a in self.adrs() if a.id == supersedes.strip().upper()), None)
            if old is None:
                raise FlowError(f"{supersedes} not found: an ADR supersedes another ADR of the project")
        number = self._next_adr()
        folder = self._root / self.ADR_DIR
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"ADR-{number:04d}-{slugify(title)}.md"
        text = (
            _frontmatter(
                {
                    "id": f"ADR-{number}",
                    "title": title,
                    "status": "accepted",
                    "date": self._today(),
                    "source": source,
                    "supersedes": old.id if old else "",
                }
            )
            + f"# ADR-{number}: {title}\n\n## Contexto\n{context.strip() or 'A registrar.'}\n\n"
            f"## Decisão\n{decision}\n\n"
            f"## Alternativas consideradas\n{alternatives.strip() or 'A registrar.'}\n\n"
            f"## Consequências\n{consequences.strip() or 'A registrar.'}\n"
        )
        path.write_text(text, encoding="utf-8")
        if old:  # the history stays: the old ADR is marked and points to the new one
            old_path = self._root / old.path
            old_path.write_text(
                markdown.update_frontmatter(
                    old_path.read_text(encoding="utf-8"), {"status": "superseded", "superseded_by": f"ADR-{number}"}
                ),
                encoding="utf-8",
            )
        self.write_index()
        return self.adrs()[[a.path for a in self.adrs()].index(self._rel(path))]

    def _write_rule(self, title: str, body: str, paths: str, source: str) -> Entry:
        folder = self._root / self.RULES_DIR
        folder.mkdir(parents=True, exist_ok=True)
        path, n = folder / f"{slugify(title)}.md", 2
        while path.exists() or path.name in self.OWN_RULES:
            path, n = folder / f"{slugify(title)}-{n}.md", n + 1
        paths = ", ".join(p.strip().strip("\"'") for p in re.split(r"[,\n]", paths or "") if p.strip())
        # Claude Code reads "paths:" as comma-separated patterns; without it the rule loads in every session.
        head = _frontmatter({"paths": paths, "source": source}) if paths or source else ""
        path.write_text(f"{head}# {title}\n\n{body}\n", encoding="utf-8")
        return next(r for r in self.rules() if r.path == self._rel(path))

    def _add_memory(self, text: str) -> Entry:
        text = " ".join(text.split())
        if not text:
            raise FlowError("the memory is empty")
        path = self._root / self.MEMORY_FILE
        path.parent.mkdir(parents=True, exist_ok=True)
        current = (
            path.read_text(encoding="utf-8")
            if path.exists()
            else ("# Memória do projeto\n\nFatos do projeto que valem em toda sessão. Mantidos pelo Orch Studio.\n\n")
        )
        number = (
            max([int(m.group(1)[7:]) for m in (MEMORY_LINE.match(l.strip()) for l in current.splitlines()) if m] or [0])
            + 1
        )
        path.write_text(current.rstrip("\n") + f"\n- **MEMORY-{number}** {text}\n", encoding="utf-8")
        return next(m for m in self.memories() if m.id == f"MEMORY-{number}")

    def accept(self, proposal: str, developer: str) -> Entry:
        entry = self._proposal(proposal)
        source = entry.source if entry.source and entry.source != "agente" else f"agente, aceito por {developer}"
        if entry.kind == "adr":
            context, decision, consequences, alternatives = self._adr_parts(entry.body, with_alternatives=True)
            created = self._write_adr(
                entry.title, decision, source, context, consequences, alternatives, entry.extra.get("supersedes", "")
            )
        else:
            created = self.create(entry.kind, entry.title, entry.body, entry.paths, source)
        self._archive(self._root / entry.path, "accepted")
        return created

    def discard(self, proposal: str) -> None:
        entry = self._proposal(proposal)
        self._archive(self._root / entry.path, "discarded")

    def remove(self, kind: str, ident: str) -> None:
        """A rule or a memory stops applying; an ADR is never removed, only superseded or deprecated."""
        if kind == "rule":
            rule = next((r for r in self.rules() if r.id == ident), None)
            if rule is None:
                raise FlowError(f"rule {ident} not found")
            self._archive(self._root / rule.path, "removed")
        elif kind == "memory":
            path = self._root / self.MEMORY_FILE
            lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
            kept = [
                l
                for l in lines
                if not (MEMORY_LINE.match(l.strip()) and MEMORY_LINE.match(l.strip()).group(1) == ident)
            ]
            if len(kept) == len(lines):
                raise FlowError(f"{ident} not found")
            path.write_text("\n".join(kept) + "\n", encoding="utf-8")
        else:
            raise FlowError("an ADR is not removed: mark it superseded or deprecated")

    def set_status(self, ident: str, status: str) -> Entry:
        if status not in ADR_STATUSES:
            raise FlowError(f"status must be one of: {', '.join(ADR_STATUSES)}")
        adr = next((a for a in self.adrs() if a.id == ident), None)
        if adr is None:
            raise FlowError(f"{ident} not found")
        path = self._root / adr.path
        path.write_text(
            markdown.update_frontmatter(path.read_text(encoding="utf-8"), {"status": status}), encoding="utf-8"
        )
        self.write_index()
        return next(a for a in self.adrs() if a.id == ident)

    # ---------------------------------------------------------------- writing (the agent's proposals)
    def propose(
        self,
        kind: str,
        title: str,
        body: str,
        reason: str = "",
        paths: str = "",
        source: str = "agente",
        need: str = "",
        supersedes: str = "",
    ) -> Entry:
        """need: how much an ADR is needed (high: hard to reverse or a real trade-off; medium: worth recording;
        low: optional). supersedes: the ADR this one replaces."""
        if kind not in KINDS:
            raise FlowError(f"kind must be one of: {', '.join(KINDS)}")
        if need and need not in NEEDS:
            raise FlowError(f"need must be one of: {', '.join(NEEDS)}")
        folder = self._root / self.PROPOSALS / kind
        folder.mkdir(parents=True, exist_ok=True)
        path, n = folder / f"{slugify(title)}.md", 2
        while path.exists():
            path, n = folder / f"{slugify(title)}-{n}.md", n + 1
        path.write_text(
            _frontmatter(
                {
                    "kind": kind,
                    "title": title,
                    "reason": reason,
                    "paths": paths,
                    "need": need,
                    "supersedes": supersedes,
                    "source": source,
                    "date": self._today(),
                }
            )
            + body.strip()
            + "\n",
            encoding="utf-8",
        )
        return self._proposal(f"{kind}/{path.stem}")

    # ---------------------------------------------------------------- helpers
    def _proposal(self, ident: str) -> Entry:
        found = next((p for p in self.proposals() if p.id == ident), None)
        if found is None:
            raise FlowError(f"proposal {ident} not found")
        return found

    @staticmethod
    def _adr_parts(body: str, with_alternatives: bool = False):
        sections = {
            m.group(1).strip().lower(): m.group(2).strip()
            for m in re.finditer(r"^##\s+(.+?)\s*\n(.*?)(?=^##\s|\Z)", body, re.S | re.M)
        }
        context = sections.get("contexto", "")
        decision = sections.get("decisão") or sections.get("decisao") or (body.strip() if not sections else "")
        consequences = sections.get("consequências", sections.get("consequencias", ""))
        if not with_alternatives:
            return context, decision, consequences
        alternatives = next((v for k, v in sections.items() if k.startswith("alternativas")), "")
        return context, decision, consequences, alternatives

    def _archive(self, path: Path, why: str) -> None:
        folder = self._root / self.ARCHIVE / why
        folder.mkdir(parents=True, exist_ok=True)
        target, n = folder / path.name, 2
        while target.exists():
            target, n = folder / f"{path.stem}-{n}{path.suffix}", n + 1
        path.rename(target)

    def write_index(self) -> None:
        """.claude/rules/adr-index.md: the accepted ADRs in one line each, loaded in every Claude session."""
        adrs = self.adrs()
        accepted = [a for a in adrs if a.status == "accepted"]
        rejected = [a for a in adrs if a.status == "rejected"]
        path = self._root / self.ADR_INDEX
        if not accepted and not rejected:
            if path.exists():
                path.write_text("# Decisões de arquitetura (ADRs)\n\nNenhum ADR aceito ainda.\n", encoding="utf-8")
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            "# Decisões de arquitetura (ADRs)",
            "",
            "Decisões aceitas que valem para todo o projeto. Consulte docs/adr/ antes de propor mudanças estruturais: "
            "leia o ADR inteiro quando a mudança tocar o assunto, não sugira o que um ADR já rejeitou e, se o card "
            "pedir algo que contraria um ADR, pare e registre a dúvida no card. Gerado pelo orch.",
            "",
        ]
        for adr in accepted:
            decision = self._adr_parts(adr.body)[1]
            first = re.split(r"(?<=[.!?])\s", " ".join(decision.split()), maxsplit=1)[0][:240]
            replaces = f" Substitui {adr.extra['supersedes']}." if adr.extra.get("supersedes") else ""
            lines.append(f"- **{adr.id}** {adr.title}: {first}{replaces} ({adr.path})")
        if rejected:
            lines += [
                "",
                "## Rejeitadas",
                "",
                "Caminhos já avaliados e descartados: não os proponha de novo sem um fato novo.",
                "",
            ]
            lines += [f"- **{a.id}** {a.title} ({a.path})" for a in rejected]
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
