"""File-based adapters: task repository, templates, events, snapshots, eval results and repository setup."""

from __future__ import annotations

import json
import re
import uuid
from pathlib import Path

from ..application.errors import NotFound
from ..domain import card_layout as layout
from ..domain.flows import ARTIFACT_FILES, DOCUMENTS, ENTRY, PART_TITLES, artifact_kind, logical_file, parts_of
from ..domain.identifiers import TraceId
from ..domain.policies import FlowPolicy
from ..domain.rollout import Rollout
from ..domain.task import Task
from . import compound, markdown
from .code_quality import load_scans
from .config import AppConfig
from .testing import load_runs


class FileTaskRepository:
    """Cards live in <repo>/specs/<card>/ (see domain.card_layout)."""

    ENTRY_FILES = {DOCUMENTS[k] for k in ENTRY.values()}

    def __init__(self, config: AppConfig, policy: FlowPolicy, stamp=None):
        self._config, self._policy, self._stamp = config, policy, stamp

    # ---------------------------------------------------------- lookup
    def _find(self, card: str) -> Path | None:
        candidate = self._config.cards_dir / str(card)
        return candidate if candidate.is_dir() else None

    def _dir(self, card: str) -> Path:
        found = self._find(card)
        if not found:
            raise NotFound(f"card {card} not found in {self._config.cards_dir}")
        return found

    def exists(self, card: str) -> bool:
        local = self._config.cards_dir / str(card)
        return local.is_dir() and any(local.iterdir())

    def cards(self) -> list[str]:
        base = self._config.cards_dir
        if not base.is_dir():
            return []
        return sorted(p.name for p in base.iterdir() if p.is_dir() and any((p / f).exists() for f in self.ENTRY_FILES))

    def repo_root(self, card: str) -> Path:
        return self._dir(card).parent.parent

    # ---------------------------------------------------------- loading
    def load(self, card: str) -> Task:
        directory = self._dir(card)
        documents = {}
        for kind, filename in ARTIFACT_FILES.items():
            text = self._text(directory, filename)
            if text is not None:
                documents[kind] = markdown.parse(text, filename, str(directory / DOCUMENTS[kind]))
        prompts = {}
        for path in sorted((directory / "prompts").glob("PROMPT-*.md")):
            doc = markdown.parse(path.read_text(encoding="utf-8"), path.name, str(path))
            prompts[str(TraceId.parse(str(doc.get("id") or path.name)))] = doc
        return Task(
            card=str(card),
            documents=documents,
            prompts=prompts,
            passing_evidence=self._passing_evidence(directory),
            policy=self._policy,
            test_runs=load_runs(directory),
            code_scans=load_scans(directory),
            rollout=self._rollout(directory),
        )

    ROLLOUT_FILE = layout.ROLLOUT

    def _rollout(self, directory: Path) -> Rollout:
        path = directory / self.ROLLOUT_FILE
        records = []
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                try:
                    records.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
        return Rollout.from_records(records)

    def record_rollout(self, card: str, record: dict) -> None:
        """Appends a deploy or a validation made by a developer (orch deploy, orch validate)."""
        path = self._dir(card) / self.ROLLOUT_FILE
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(stamped(record, self._stamp), ensure_ascii=False) + "\n")

    def _passing_evidence(self, directory: Path) -> set[str]:
        out = set()
        for log in (directory / "evidence").glob("TASK-*.log"):
            head = log.read_text(encoding="utf-8", errors="replace")[:2000]
            if "exit_code: 0" in head:
                out.add(log.stem)
        return out

    # ---------------------------------------------------------- writing
    def create(self, card: str) -> Path:
        directory = self._config.cards_dir / str(card)
        for sub in (layout.PROMPTS, layout.EVIDENCE, layout.CONTROL_DIR):
            (directory / sub).mkdir(parents=True, exist_ok=True)
        return directory

    # Artifacts are named by their logical file (analysis.md, test-report.md...). Each lives in a document of the
    # card (spec.md, plan.md, tasks.md, review.md, release.md); in a shared one, as one of its parts.
    @staticmethod
    def _locate(filename: str) -> tuple[str, dict[str, str] | None, str | None]:
        """(physical file, titles of the parts when the file is shared, the artifact's part)."""
        kind = logical_file(filename)
        if kind is None:
            return filename, None, None
        document = DOCUMENTS[kind]
        parts = parts_of(document)
        if not parts:
            return document, None, None
        return document, {k.value: PART_TITLES[k] for k in parts}, kind.value

    def _text(self, directory: Path, filename: str) -> str | None:
        document, titles, part = self._locate(filename)
        path = directory / document
        if not path.exists():
            return None
        text = path.read_text(encoding="utf-8")
        if part:
            return compound.view(text, part, titles)
        kind = logical_file(filename)
        if kind is not None and document != filename and sum(d == document for d in DOCUMENTS.values()) > 1:
            # spec.md is the feature or the bug of the card, never both: its "artifact" key says which
            found = markdown.parse_frontmatter(markdown.split(text)[0]).get("artifact")
            if found and found != kind.value:
                return None
        return text

    def file_path(self, card: str, filename: str) -> Path:
        """Where a file is on disk; for an artifact, the document that holds it (review.md for test-report.md)."""
        found = self._find(card)
        return (found or self._config.cards_dir / str(card)) / self._locate(filename)[0]

    def text(self, card: str, filename: str) -> str | None:
        """An artifact as a document of its own (its part, for a shared file), or any other file; None if absent."""
        found = self._find(card)
        return self._text(found, filename) if found else None

    def has(self, card: str, filename: str) -> bool:
        return self.text(card, filename) is not None

    def target_path(self, card: str, target: str) -> Path:
        kind = artifact_kind(target)
        if kind is not None:
            return self._dir(card) / DOCUMENTS[kind]
        prompt_id = str(TraceId.parse(target))
        for path in (self._dir(card) / "prompts").glob("PROMPT-*.md"):
            doc = markdown.parse(path.read_text(encoding="utf-8"))
            if str(TraceId.parse(str(doc.get("id") or path.name))) == prompt_id:
                return path
        raise NotFound(f"unknown target: {target}")

    def target_file(self, card: str, target: str) -> str:
        """The name read and write use for a target: the artifact's logical file, or the prompt's path."""
        kind = artifact_kind(target)
        if kind is not None:
            return ARTIFACT_FILES[kind]
        return self.target_path(card, target).relative_to(self._dir(card)).as_posix()

    def write(self, card: str, filename: str, text: str) -> Path:
        document, titles, part = self._locate(filename)
        path = self.file_path(card, document)
        path.parent.mkdir(parents=True, exist_ok=True)
        if part:
            current = path.read_text(encoding="utf-8") if path.exists() else None
            text = compound.merge(current, part, text, titles)
        path.write_text(text, encoding="utf-8")
        return path

    def read(self, card: str, target: str) -> str:
        text = self.text(card, self.target_file(card, target))
        if text is None:
            raise NotFound(f"{target} not found in card {card}")
        return text

    def update_frontmatter(self, card: str, target: str, updates: dict) -> None:
        name = self.target_file(card, target)
        self.write(card, name, markdown.update_frontmatter(self.read(card, target), updates))

    def write_evidence(self, card: str, step: str, text: str) -> Path:
        return self.write(card, f"evidence/{step}.log", text)


class FileTemplateCatalog:
    def __init__(self, directory: Path, version: str, clock, skill_versions=None):
        self._dir, self._version, self._clock = directory, version, clock
        self._skill_versions = skill_versions or (lambda: {})

    def exists(self, name: str) -> bool:
        return (self._dir / name).exists()

    def text(self, name: str) -> str:
        return (self._dir / name).read_text(encoding="utf-8")

    def render(self, name: str, values: dict) -> str:
        text = self.text(name)
        skill = re.search(r"^skill:\s*(\S+)", text, re.M)
        released = self._skill_versions().get(skill.group(1)) if skill else None
        merged = {
            "version": self._version,
            "now": self._clock.now(),
            "skill_version": released or "unreleased",
            **values,
        }
        for key, value in merged.items():
            text = text.replace("{{" + key + "}}", "" if value is None else str(value))
        return text

    def headings(self) -> dict[str, list[str]]:
        out = {}
        if self._dir.is_dir():
            for path in self._dir.glob("*.md"):
                out[path.name] = markdown.headings(path.read_text(encoding="utf-8"))
        return out


def stamped(event: dict, stamp) -> dict:
    """Who and where: the developer (user), this installation (client) and an id for the record itself (uid), so the
    records of every client can later be merged in one central database without duplicates."""
    out = dict(event)
    for key, value in (stamp() if stamp else {}).items():
        out.setdefault(key, value)
    out.setdefault("uid", uuid.uuid4().hex)
    return out


class JsonlEventLog:
    def __init__(self, repo: FileTaskRepository, stamp=None):
        self._repo, self._stamp = repo, stamp

    def append(self, card: str, event: dict) -> None:
        path = self._repo.file_path(card, layout.EVENTS)
        path.parent.mkdir(parents=True, exist_ok=True)
        record = stamped({"card": str(card), **{k: v for k, v in event.items() if v not in (None, "")}}, self._stamp)
        with path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=False) + "\n")

    def read(self, card: str) -> list[dict]:
        path = self._repo.file_path(card, layout.EVENTS)
        if not path.exists():
            return []
        events = []
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                try:
                    events.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
        return events


class FileSnapshotStore:
    def __init__(self, directory: Path):
        self._dir = directory

    def _path(self, card: str, target: str) -> Path:
        return self._dir / str(card) / f"{target}.md"

    def save(self, card: str, target: str, text: str) -> None:
        path = self._path(card, target)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def load(self, card: str, target: str) -> str | None:
        path = self._path(card, target)
        return path.read_text(encoding="utf-8") if path.exists() else None


class JsonlEvalStore:
    def __init__(self, path: Path):
        self._path = path

    def append(self, result: dict) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        with self._path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(result, ensure_ascii=False) + "\n")

    def all(self) -> list[dict]:
        if not self._path.exists():
            return []
        return [json.loads(l) for l in self._path.read_text(encoding="utf-8").splitlines() if l.strip()]


class FileWorkspace:
    IGNORED = (
        ".orch/orch.db",
        ".orch/orch.db*",
        ".orch/cache/",
        ".orch/grants/",
        f"specs/*/{layout.LOCK}",
        "CLAUDE.local.md",
        ".claude/settings.local.json",
    )  # each developer's own Claude Code files

    def __init__(self, config: AppConfig):
        self._config = config

    @property
    def root(self) -> Path:
        return self._config.root

    def prepare(self) -> list[str]:
        for sub in ("templates", "context", "cache", "evals"):
            (self._config.orch_dir / sub).mkdir(parents=True, exist_ok=True)
        self._config.cards_dir.mkdir(exist_ok=True)
        gitignore = self._config.root / ".gitignore"
        lines = gitignore.read_text(encoding="utf-8").splitlines() if gitignore.exists() else []
        added = [entry for entry in self.IGNORED if entry not in lines]
        if added:
            gitignore.write_text("\n".join(lines + added) + "\n", encoding="utf-8")
        return [f"ready at {self._config.root}"]
