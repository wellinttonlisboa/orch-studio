"""The change dossier of a task: what the code looked like before and after, linked to why it changed.

Everything comes from what the flow already keeps (git commits, plan, review, test runs, code scans, the event log and
the workflow journal); nothing is asked to an AI. The studio shows it in the Code view.
"""

from __future__ import annotations

import difflib
import json
import re
from pathlib import Path, PurePosixPath

from ...domain import card_layout as layout
from ...domain import economics
from ...domain import vocabulary as voc
from ...domain.document import table_cells
from ...domain.enums import ArtifactKind as A
from ...domain.enums import TaskType
from ...domain.flows import FLOWS
from ..ports import TaskRepository

LANGS = {
    ".java": "java",
    ".kt": "kotlin",
    ".kts": "kotlin",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".py": "python",
    ".go": "go",
    ".cs": "csharp",
    ".xml": "xml",
    ".html": "xml",
    ".vue": "xml",
    ".json": "json",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".sql": "sql",
    ".sh": "bash",
    ".md": "markdown",
    ".css": "css",
    ".scss": "scss",
    ".properties": "properties",
    ".gradle": "groovy",
    ".groovy": "groovy",
    ".rb": "ruby",
    ".php": "php",
    ".rs": "rust",
    ".scala": "scala",
    ".ini": "ini",
    ".toml": "ini",
    ".cfg": "ini",
}
FILE_LINE = re.compile(r"`?([\w./-]+\.[A-Za-z]{1,6}):(\d+)")
TASK_ID = re.compile(r"\bTASK-\d+\b")
PATH_TOKEN = re.compile(r"[\w./-]+\.[A-Za-z]{1,6}|[\w-]+(?:/[\w.-]+)+/?")


def _lang(path: str) -> str:
    name = PurePosixPath(path).name
    if name == "Dockerfile":
        return "dockerfile"
    return LANGS.get(PurePosixPath(path).suffix.lower(), "plaintext")


def _same_file(path: str, mention: str) -> bool:
    mention = mention.strip("`/").replace("\\", "/")
    if "..." in mention:
        return PurePosixPath(path).name == PurePosixPath(mention).name
    return path == mention or path.endswith("/" + mention) or mention.endswith("/" + path)


def _read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    out = []
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out


class BuildDossier:
    def __init__(self, repo: TaskRepository, changes, clock):
        self._repo, self._changes, self._clock = repo, changes, clock

    def execute(self, card: str) -> dict:
        task = self._repo.load(card)
        events = _read_jsonl(self._repo.file_path(card, layout.EVENTS))
        journal = _read_jsonl(self._repo.file_path(card, layout.JOURNAL))
        steps = task.steps()
        plan = task.doc(A.TASKS)
        step_targets: dict[str, list[str]] = {}
        if plan:
            for sid, item in plan.items(voc.STEPS, "TASK").items():
                cells = table_cells(item.line)
                targets = cells[3] if len(cells) > 3 else ""
                step_targets[sid] = [t.strip("`") for t in PATH_TOKEN.findall(targets.replace("`", " "))]
        review = task.doc(A.REVIEW)
        entry = task.doc(task.entry_kind)
        created = str(entry.get("created_at") or "") if entry else ""
        change = self._changes.collect(
            card,
            created,
            sorted({t for ts in step_targets.values() for t in ts}),
            str(review.get("base_ref") or "") if review else "",
            str(review.get("head_ref") or "") if review else "",
        )

        specs = task.test_case_specs()
        results = task.latest_run_results()
        tests = []
        for tid, spec in specs.items():
            result = results.get(tid)
            tests.append(
                {
                    "id": tid,
                    "criterion": ", ".join(spec.criteria),
                    "level": spec.level,
                    "scenario": spec.scenario,
                    "automated": spec.automated,
                    "status": result[0] if result else "not run",
                    "suite": result[1] if result else "",
                    "ran_at": result[2] if result else "",
                    "log": self._test_log(card, result),
                }
            )
        test_status = {t["id"]: t["status"] for t in tests}
        criteria = []
        if entry is not None and entry.has_section(voc.ACCEPTANCE_CRITERIA):
            for cid, item in entry.items(voc.ACCEPTANCE_CRITERIA, "CRITERION").items():
                linked = sorted(t for t, s in specs.items() if cid in s.criteria)
                criteria.append({"id": cid, "text": item.line.split(f"**{cid}**", 1)[-1].strip(), "tests": linked})

        findings = []
        for fid, f in task.findings().items():
            mention = FILE_LINE.search(f.line)
            text = f.line.split(f"**{fid}**", 1)[-1].strip()
            text = re.sub(r"^(\s*\[[^\]]*\]|\s*\(TASK-\d+\))+\s*", "", text)  # severity, status, step
            if mention and text.startswith((mention.group(0), "`" + mention.group(0))):
                text = text[len(mention.group(0)) :].lstrip("` ").strip()  # file:line
            findings.append(
                {
                    "id": fid,
                    "severity": f.severity,
                    "status": f.status,
                    "text": text,
                    "file": mention.group(1) if mention else "",
                    "line": int(mention.group(2)) if mention else None,
                    "step": (TASK_ID.search(f.line).group(0) if TASK_ID.search(f.line) else ""),
                }
            )
        issues = []
        if task.code_scans:
            last = task.code_scans[-1]
            issues = [
                {
                    "tool": i.tool,
                    "rule": i.rule,
                    "severity": i.severity,
                    "file": i.file,
                    "line": i.line,
                    "message": i.message,
                }
                for i in last.issues
            ]

        commit_steps = {c.short: sorted(set(TASK_ID.findall(c.subject))) for c in change.commits}
        files, total_add, total_del = [], 0, 0
        for path, (before, after) in change.files.items():
            old, new = (before or "").splitlines(), (after or "").splitlines()
            ops = difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes()
            added = sum(j2 - j1 for tag, i1, i2, j1, j2 in ops if tag in ("insert", "replace"))
            removed = sum(i2 - i1 for tag, i1, i2, j1, j2 in ops if tag in ("delete", "replace"))
            total_add, total_del = total_add + added, total_del + removed
            file_steps = sorted(
                {s for s, ts in step_targets.items() if any(_same_file(path, t) for t in ts)}
                | {s for c in change.commits if path in c.files for s in commit_steps[c.short]}
            )
            file_criteria = sorted({c for s in file_steps if s in steps for c in steps[s].criteria})
            file_tests = sorted({t for s in file_steps if s in steps for t in steps[s].tests})
            files.append(
                {
                    "path": path,
                    "lang": _lang(path),
                    "before": before,
                    "after": after,
                    "status": "added" if before is None else "deleted" if after is None else "modified",
                    "ops": [list(op) for op in ops],
                    "added": added,
                    "removed": removed,
                    "steps": file_steps,
                    "criteria": file_criteria,
                    "tests": [{"id": t, "status": test_status.get(t, "not run")} for t in file_tests],
                    "findings": [f["id"] for f in findings if f["file"] and _same_file(path, f["file"])],
                    "issues": [i for i in issues if i["file"] and _same_file(path, i["file"])],
                    "uncommitted": path in change.uncommitted,
                    "in_plan": any(_same_file(path, t) for ts in step_targets.values() for t in ts),
                    "commits": [c.short for c in change.commits if path in c.files],
                }
            )

        step_rows = [
            {
                "id": s.id,
                "title": s.title,
                "status": s.status,
                "criteria": list(s.criteria),
                "tests": list(s.tests),
                "files": [f["path"] for f in files if s.id in f["steps"]],
            }
            for s in steps.values()
        ]
        gates, artifacts = [], []
        for kind, doc in task.documents.items():
            status = str(doc.get("status") or "")
            gates.append(
                {
                    "artifact": kind.value,
                    "file": doc.name,
                    "status": status,
                    "approved_by": str(doc.get("approved_by") or ""),
                    "approved_at": str(doc.get("approved_at") or ""),
                }
            )
            artifacts.append(self._artifact(doc.name, kind.value, doc, None, self._repo.text(card, doc.name) or ""))
        for name, doc in sorted(task.prompts.items()):
            path = self._repo.file_path(card, f"prompts/{doc.name}")
            if path.exists():
                artifacts.append(self._artifact(f"prompts/{doc.name}", "prompt", doc, path))

        stamps = sorted(str(e.get("ts")) for e in events + journal if e.get("ts"))
        acts, gaps = economics.activities(journal, events), economics.waits(journal)
        money = economics.summary(acts, gaps, events, stamps[0] if stamps else "", stamps[-1] if stamps else "")
        return {
            "card": card,
            "title": str(entry.get("title") or "") if entry else "",
            "type": task.type,
            "severity": str(entry.get("severity") or "") if entry else "",
            "stage": task.stage(),
            "generated_at": self._clock.now(),
            "how": change.how,
            "base": change.base[:10],
            "head": change.head[:10],
            "uncommitted": change.uncommitted,
            "binary": change.binary,
            "gates": gates,
            "metrics": {
                "files": len(files),
                "added": total_add,
                "removed": total_del,
                "tests_total": len(tests),
                "tests_passed": sum(t["status"] == "passed" for t in tests),
                "findings": {s: sum(f["status"] == s for f in findings) for s in ("open", "fixed", "accepted")},
                "cost": round(money["cost"], 2),
                "started": stamps[0] if stamps else "",
                "last": stamps[-1] if stamps else "",
            },
            "commits": [
                {
                    "short": c.short,
                    "subject": c.subject,
                    "date": c.date,
                    "author": c.author,
                    "files": [f for f in c.files if f in change.files],
                    "steps": commit_steps[c.short],
                }
                for c in change.commits
            ],
            "files": files,
            "steps": step_rows,
            "criteria": criteria,
            "tests": tests,
            "findings": findings,
            "issues": issues,
            "timeline": self._timeline(events, journal),
            "artifacts": artifacts,
            "economics": {"summary": money, "activities": acts, "waits": gaps},
            "flow": self._flow(task, events),
            "summary": self._summary(artifacts),
            "size": task.size,
            "verdict": next((str(e.get("verdict") or "") for e in reversed(events) if e.get("type") == "verdict"), ""),
        }

    @staticmethod
    def _flow(task, events: list[dict]) -> list[dict]:
        """Every gate of the task's flow in order, done or still ahead, with how many times a developer returned it."""
        try:
            kinds = FLOWS[TaskType(str(getattr(task.type, "value", task.type)))]
        except (KeyError, ValueError):
            return []
        returned: dict[str, int] = {}
        for e in events:
            if e.get("type") == "reject":
                name = str(e.get("artifact") or "")
                key = "prompts" if name.upper().startswith("PROMPT") else name
                returned[key] = returned.get(key, 0) + 1
        out = []
        for kind in kinds:
            doc = task.documents.get(kind)
            out.append(
                {
                    "artifact": kind.value,
                    "file": doc.name if doc else "",
                    "status": str(doc.get("status") or "draft") if doc else "pending",
                    "approved_by": str(doc.get("approved_by") or "") if doc else "",
                    "approved_at": str(doc.get("approved_at") or "") if doc else "",
                    "returned": returned.get(kind.value, 0),
                }
            )
            if kind is A.TASKS and task.needs_prompts:
                prompts = list(task.prompts.values())
                done = sum(str(b.get("status") or "") == "approved" for b in prompts)
                stamps = sorted(str(b.get("approved_at") or "") for b in prompts if b.get("approved_at"))
                out.append(
                    {
                        "artifact": "prompts",
                        "file": "prompts/",
                        "approved_by": "",
                        "status": "approved"
                        if prompts and done == len(prompts)
                        else ("draft" if prompts else "pending"),
                        "approved_at": stamps[-1] if stamps else "",
                        "returned": returned.get("prompts", 0),
                        "count": len(prompts),
                        "done": done,
                    }
                )
        return out

    @staticmethod
    def _summary(artifacts: list[dict]) -> dict:
        """What the task delivers and, for a bug, the problem it fixes: first paragraphs of the card's sections."""

        def first_paragraph(text: str, headings: tuple[str, ...]) -> str:
            body = re.sub(r"^---\n.*?\n---\n", "", text, flags=re.S)
            body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
            if headings:
                m = re.search(r"^##\s+(?:" + "|".join(headings) + r")\s*$(.*?)(?=^##\s|\Z)", body, re.M | re.S | re.I)
                if not m:
                    return ""
                body = m.group(1)
            for block in re.split(r"\n\s*\n", body):
                block = block.strip()
                if block and not block.startswith(("#", "|", "-", "*", ">", "```")):
                    return " ".join(block.split())[:600]
            return ""

        by_kind = {a["kind"]: a["text"] for a in artifacts}
        pick = lambda kind, heads: first_paragraph(by_kind[kind], heads) if kind in by_kind else ""
        if "feature" in by_kind:
            return {
                "delivers": pick("feature", ("Contexto e objetivo", "Context and goal", "Objetivo", "Goal")),
                "problem": "",
            }
        return {
            "delivers": pick("bug", ("Comportamento esperado", "Expected behavior", "Correção proposta")),
            "problem": pick("bug", ("Comportamento observado", "Observed behavior")),
        }

    @staticmethod
    def _artifact(name: str, kind: str, doc, path: Path | None, text: str | None = None) -> dict:
        if text is None:
            text = path.read_text(encoding="utf-8", errors="replace") if path and path.exists() else ""
        heading = re.search(r"^#\s+(.+)$", text, re.M)
        step = str(doc.get("step") or "") or (
            TASK_ID.search(text).group(0) if kind == "prompt" and TASK_ID.search(text) else ""
        )
        return {
            "name": name,
            "kind": kind,
            "status": str(doc.get("status") or ""),
            "text": text,
            "title": str(doc.get("title") or (heading.group(1).strip() if heading else "")),
            "step": step,
            "approved_by": str(doc.get("approved_by") or ""),
            "approved_at": str(doc.get("approved_at") or ""),
        }

    def _test_log(self, card: str, result) -> str:
        if not result:
            return ""
        directory = self._repo.file_path(card, "evidence")
        stamp = re.sub(r"\D", "", result[2])[:14]
        candidates = sorted(directory.glob(f"test-run-{result[1]}-*.log")) if directory.is_dir() else []
        chosen = next((p for p in candidates if stamp and stamp in p.name), candidates[-1] if candidates else None)
        if not chosen:
            return ""
        text = chosen.read_text(encoding="utf-8", errors="replace")
        return text[-6000:]

    @staticmethod
    def _timeline(events: list[dict], journal: list[dict]) -> list[dict]:
        """Structured rows; the page words them in the reader's language."""
        rows = []
        for e in journal:
            if e.get("type") == "activity_completed":
                rows.append(
                    {
                        "ts": e.get("ts", ""),
                        "kind": "ok" if e.get("ok") else "fail",
                        "event": "activity",
                        "args": {"key": e.get("key"), "cost": float(e.get("cost") or 0), "ok": bool(e.get("ok"))},
                    }
                )
            elif e.get("type") in ("workflow_blocked", "workflow_waiting"):
                rows.append(
                    {
                        "ts": e.get("ts", ""),
                        "kind": "wait",
                        "event": "blocked" if e.get("type") == "workflow_blocked" else "waiting",
                        "args": {"gate": str(e.get("gate") or ""), "message": str(e.get("message") or "")},
                    }
                )
        for e in events:
            kind = str(e.get("type"))
            if kind in (
                "approve",
                "reject",
                "question_answered",
                "finding_accepted",
                "verdict",
                "fix_requested",
                "create",
                "answers_complete",
            ):
                args = {
                    k: (", ".join(v) if isinstance(v, list) else v)
                    for k, v in e.items()
                    if k in ("artifact", "note", "question", "finding", "findings", "verdict", "via")
                }
                rows.append(
                    {
                        "ts": e.get("ts", ""),
                        "kind": "developer",
                        "event": kind,
                        "args": {**args, "who": str(e.get("actor") or e.get("by") or "")},
                    }
                )
        return sorted(rows, key=lambda r: str(r["ts"]))


def describe_file(path: str, before: str | None, after: str | None) -> dict:
    """A changed file as the studio shows it: both versions, the line operations and the counts."""
    old, new = (before or "").splitlines(), (after or "").splitlines()
    ops = difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes()
    return {
        "path": path,
        "lang": _lang(path),
        "before": before,
        "after": after,
        "status": "added" if before is None else "deleted" if after is None else "modified",
        "ops": [list(op) for op in ops],
        "added": sum(j2 - j1 for tag, i1, i2, j1, j2 in ops if tag in ("insert", "replace")),
        "removed": sum(i2 - i1 for tag, i1, i2, j1, j2 in ops if tag in ("delete", "replace")),
        "steps": [],
        "criteria": [],
        "tests": [],
        "findings": [],
        "issues": [],
        "uncommitted": True,
        "in_plan": False,
        "commits": [],
    }
