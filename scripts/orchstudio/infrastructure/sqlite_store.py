"""SQLite read model for metrics. Always rebuilt from files; never the source of truth."""

from __future__ import annotations

import json
import os
import sqlite3
import statistics
from contextlib import closing
from pathlib import Path

from ..application.ports import IndexSnapshot
from ..domain import vocabulary as voc
from ..domain.code_quality import QualityGatePolicy
from ..domain.enums import ArtifactKind as A
from ..domain.enums import TaskType
from ..domain.questions import parse as parse_questions
from ..domain.sprints import card_sprint
from ..domain.task import Task
from ..domain.timeutil import hours_between, parse_ts

SCHEMA = """
CREATE TABLE tasks (id TEXT PRIMARY KEY, card_id TEXT, type TEXT, title TEXT, analysis_skipped INTEGER,
  stage TEXT, created_at TEXT, signed_at TEXT, verdict TEXT, lead_time_hours REAL, sprint_id TEXT, created_by TEXT);
CREATE TABLE sprints (id TEXT PRIMARY KEY, name TEXT, start TEXT, end TEXT, working_days INTEGER, created_by TEXT,
  created_at TEXT);
CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT, email TEXT, since TEXT);
CREATE TABLE clients (id TEXT PRIMARY KEY, user_id TEXT, login TEXT, host TEXT, since TEXT);
CREATE TABLE artifacts (task_id TEXT, artifact TEXT, status TEXT, skill TEXT, skill_version TEXT,
  template_version TEXT, approved_by TEXT, approved_at TEXT, PRIMARY KEY (task_id, artifact));
CREATE TABLE requirements (task_id TEXT, id TEXT, text TEXT, covered_by_test INTEGER, passed INTEGER,
  PRIMARY KEY (task_id, id));
CREATE TABLE decisions (task_id TEXT, id TEXT, text TEXT, requirement_ids TEXT, durable INTEGER,
  PRIMARY KEY (task_id, id));
CREATE TABLE test_cases (task_id TEXT, id TEXT, requirement_ids TEXT, level TEXT, scenario TEXT, automated INTEGER,
  result TEXT, defect_ids TEXT, last_run_result TEXT, last_run_suite TEXT, last_run_at TEXT, PRIMARY KEY (task_id, id));
CREATE TABLE test_runs (task_id TEXT, id TEXT, suite TEXT, ran_at TEXT, finished_at TEXT, duration_seconds REAL,
  exit_code INTEGER, environment_ok INTEGER, total INTEGER, passed INTEGER, failed INTEGER, skipped INTEGER,
  unlinked INTEGER, PRIMARY KEY (task_id, id));
CREATE TABLE test_executions (task_id TEXT, run_id TEXT, suite TEXT, ran_at TEXT, name TEXT, classname TEXT,
  test_case_ids TEXT, status TEXT, seconds REAL, message TEXT);
CREATE TABLE steps (task_id TEXT, id TEXT, title TEXT, status TEXT, depends_on TEXT, requirement_ids TEXT,
  test_case_ids TEXT, has_evidence INTEGER, PRIMARY KEY (task_id, id));
CREATE TABLE prompts (task_id TEXT, id TEXT, step_id TEXT, status TEXT, attempts INTEGER, analyze_rounds INTEGER,
  open_questions INTEGER, PRIMARY KEY (task_id, id));
CREATE TABLE deviations (task_id TEXT, id TEXT, step_id TEXT, text TEXT, PRIMARY KEY (task_id, id));
CREATE TABLE review_findings (task_id TEXT, id TEXT, step_id TEXT, severity TEXT, status TEXT, text TEXT,
  PRIMARY KEY (task_id, id));
CREATE TABLE defects (task_id TEXT, id TEXT, test_case_id TEXT, text TEXT, PRIMARY KEY (task_id, id));
CREATE TABLE bugs (task_id TEXT PRIMARY KEY, type TEXT, severity TEXT, detected_at TEXT, caused_by TEXT);
CREATE TABLE releases (task_id TEXT PRIMARY KEY, environment TEXT, version_tag TEXT, deployed_at TEXT,
  rollback TEXT, observed_until TEXT, flag_removed_at TEXT, approved_at TEXT);
CREATE TABLE events (task_id TEXT, ts TEXT, type TEXT, skill TEXT, skill_version TEXT, phase TEXT, artifact TEXT,
  step TEXT, outcome TEXT, edit_ratio REAL, actor TEXT, note TEXT, user_id TEXT, client_id TEXT, uid TEXT);
CREATE TABLE skill_runs (task_id TEXT, skill TEXT, skill_version TEXT, artifact TEXT, step TEXT, started_at TEXT,
  ended_at TEXT, duration_minutes REAL, outcome TEXT, tokens_in INTEGER, tokens_out INTEGER, cost REAL, user_id TEXT,
  client_id TEXT);
CREATE TABLE commits (task_id TEXT, sha TEXT, committed_at TEXT, subject TEXT, step_ids TEXT);
CREATE TABLE signoffs (task_id TEXT PRIMARY KEY, verdict TEXT, approved_by TEXT, signed_at TEXT);
CREATE TABLE workflow_activities (task_id TEXT, run_id TEXT, key TEXT, kind TEXT, skill TEXT, step TEXT, suite TEXT,
  attempt INTEGER, status TEXT, started_at TEXT, ended_at TEXT, duration_seconds REAL, repairs INTEGER, cost REAL,
  tokens_in INTEGER, tokens_out INTEGER, error TEXT, user_id TEXT, client_id TEXT, uid TEXT);
CREATE TABLE workflow_runs (task_id TEXT, run_id TEXT, trigger TEXT, started_at TEXT, ended_at TEXT, status TEXT,
  stage TEXT, message TEXT, cost REAL, user_id TEXT, client_id TEXT);
CREATE TABLE workflow_waits (task_id TEXT, run_id TEXT, gate TEXT, command TEXT, waiting_since TEXT, resolved_at TEXT,
  wait_hours REAL);
CREATE TABLE code_scans (task_id TEXT, id TEXT, ran_at TEXT, gate_ok INTEGER, gate_failures TEXT, sonar_status TEXT,
  blocker INTEGER, major INTEGER, minor INTEGER, nit INTEGER, tools TEXT, PRIMARY KEY (task_id, id));
CREATE TABLE code_issues (task_id TEXT, scan_id TEXT, tool TEXT, rule TEXT, severity TEXT, file TEXT, line INTEGER,
  message TEXT);
CREATE TABLE skills (name TEXT PRIMARY KEY, current_version TEXT, state TEXT, disk_version TEXT, releases INTEGER,
  first_released_at TEXT, last_released_at TEXT);
CREATE TABLE skill_versions (name TEXT, version TEXT, previous_version TEXT, bump TEXT, sha256 TEXT, released_at TEXT,
  released_by TEXT, git_commit TEXT, note TEXT, PRIMARY KEY (name, version));
CREATE TABLE terminal_usage (task_id TEXT PRIMARY KEY, turns INTEGER, tokens_in INTEGER, tokens_out INTEGER,
  cache_read INTEGER, cache_write INTEGER, ms INTEGER, user_id TEXT, client_id TEXT);
CREATE TABLE evals (ts TEXT, eval_case TEXT, skill TEXT, skill_version TEXT, artifact TEXT, sections REAL,
  id_recall REAL, similarity REAL, score REAL);
"""

# The artifacts in the order a card approves them: the time between two approvals is the time of that stage.
STAGE_ORDER = (
    "feature",
    "bug",
    "analysis",
    "test-design",
    "tasks",
    "review",
    "test-report",
    "signoff",
    "release",
    "postmortem",
)


def _join(values) -> str:
    return ",".join(values)


def _median(values):
    values = [v for v in values if v is not None]
    return round(statistics.median(values), 1) if values else None


def _open_questions(doc) -> int:
    if not doc.has_section(voc.OPEN_QUESTIONS):
        return 0
    return sum(1 for q in parse_questions(doc.section(voc.OPEN_QUESTIONS))[0] if q.open)


class SqliteMetricsStore:
    def __init__(self, path: Path, gate_policy=None, local=None):
        self._path = path
        self._gate_policy = gate_policy or QualityGatePolicy()
        self._local = local  # this terminal's {"user", "client"}: the terminal usage cache is local to it

    # ---------------------------------------------------------- write side
    def rebuild(self, snapshot: IndexSnapshot) -> None:
        """Builds the index in a temporary file and swaps it in, so a reader never sees a half-built database and a
        crash never leaves one behind."""
        self._path.parent.mkdir(parents=True, exist_ok=True)
        building = self._path.with_name(self._path.name + ".building")
        for stale in (building, *(self._path.with_name(self._path.name + s) for s in ("-journal", "-wal", "-shm"))):
            stale.unlink(missing_ok=True)
        try:
            self._build(building, snapshot)
            os.replace(building, self._path)
        finally:
            building.unlink(missing_ok=True)
            building.with_name(building.name + "-journal").unlink(missing_ok=True)

    def _build(self, path: Path, snapshot: IndexSnapshot) -> None:
        with closing(sqlite3.connect(path)) as con, con:  # closed before the swap (Windows keeps open files locked)
            con.executescript(SCHEMA)
            self._insert_terminal_usage(con)
            self._insert_developers(con, snapshot.sprints, snapshot.team)
            for task in snapshot.tasks:
                self._insert_task(con, task, snapshot.events.get(task.card, []))
                self._insert_workflow(
                    con, task.card, snapshot.workflows.get(task.card, []), snapshot.events.get(task.card, [])
                )
                self._insert_events(con, task.card, snapshot.events.get(task.card, []))
                for c in snapshot.commits.get(task.card, []):
                    con.execute(
                        "INSERT INTO commits VALUES (?,?,?,?,?)", (task.card, c.sha, c.date, c.subject, _join(c.steps))
                    )
            self._insert_skills(con, snapshot.skills)
            for e in snapshot.evals:
                con.execute(
                    "INSERT INTO evals VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        e.get("ts"),
                        e.get("case"),
                        e.get("skill"),
                        e.get("skill_version"),
                        e.get("artifact"),
                        e.get("sections"),
                        e.get("id_recall"),
                        e.get("similarity"),
                        e.get("score"),
                    ),
                )

    @staticmethod
    def _insert_developers(con, sprints, team: dict) -> None:
        for s in sprints:
            con.execute(
                "INSERT OR REPLACE INTO sprints VALUES (?,?,?,?,?,?,?)",
                (s.id, s.name, s.start, s.end, s.working_days(), s.created_by, s.created_at),
            )
        for uid, u in ((team or {}).get("users") or {}).items():
            con.execute(
                "INSERT OR REPLACE INTO users VALUES (?,?,?,?)", (uid, u.get("name"), u.get("email"), u.get("since"))
            )
        for cid, c in ((team or {}).get("clients") or {}).items():
            con.execute(
                "INSERT OR REPLACE INTO clients VALUES (?,?,?,?,?)",
                (cid, c.get("user"), c.get("login"), c.get("host"), c.get("since")),
            )

    def _insert_task(self, con, t: Task, events: list[dict]) -> None:
        entry = t.entry.frontmatter if t.entry else {}
        signoff = t.doc(A.SIGNOFF)
        signed_at = signoff.get("approved_at") if signoff and signoff.is_approved else None
        created = entry.get("created_at")
        creation = next((e for e in events if e.get("type") == "create"), {})
        con.execute(
            "INSERT INTO tasks VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                t.card,
                str(entry.get("card_id") or t.card),
                t.type.value,
                entry.get("title"),
                int(t.analysis_skipped) if t.type is TaskType.FEATURE else None,
                t.stage(),
                created,
                signed_at,
                signoff.get("verdict") if signoff else None,
                hours_between(created, signed_at),
                card_sprint(events) or None,
                creation.get("user"),
            ),
        )
        for name, doc in [(k.value, d) for k, d in t.documents.items()] + list(t.prompts.items()):
            fm = doc.frontmatter
            con.execute(
                "INSERT INTO artifacts VALUES (?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    name,
                    fm.get("status"),
                    fm.get("skill"),
                    fm.get("skill_version"),
                    fm.get("template_version"),
                    fm.get("approved_by"),
                    fm.get("approved_at"),
                ),
            )
        cases, results = t.test_cases(), t.results()
        for ac, item in t.acceptance_criteria().items():
            covering = [tid for tid, c in cases.items() if ac in c.refs]
            passed = any(results.get(tid) and results[tid].result == "passed" for tid in covering)
            con.execute(
                "INSERT INTO requirements VALUES (?,?,?,?,?)", (t.card, ac, item.line, int(bool(covering)), int(passed))
            )
        last_runs = t.latest_run_results()
        for tid, spec in t.test_case_specs().items():
            outcome = results.get(tid)
            last = last_runs.get(tid, (None, None, None))
            con.execute(
                "INSERT INTO test_cases VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    tid,
                    _join(spec.criteria),
                    spec.level,
                    spec.scenario,
                    int(spec.automated),
                    outcome.result if outcome else None,
                    _join(outcome.defects) if outcome else "",
                    *last,
                ),
            )
        for scan in t.code_scans:
            failures = scan.gate_failures(self._gate_policy)
            con.execute(
                "INSERT OR REPLACE INTO code_scans VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    scan.id,
                    scan.ran_at,
                    int(not failures),
                    "; ".join(failures),
                    scan.sonar_status,
                    scan.count("blocker"),
                    scan.count("major"),
                    scan.count("minor"),
                    scan.count("nit"),
                    ",".join(sorted(scan.tools)),
                ),
            )
            for i in scan.issues:
                con.execute(
                    "INSERT INTO code_issues VALUES (?,?,?,?,?,?,?,?)",
                    (t.card, scan.id, i.tool, i.rule, i.severity, i.file, i.line, i.message),
                )
        for run in t.test_runs:
            con.execute(
                "INSERT OR REPLACE INTO test_runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    run.id,
                    run.suite,
                    run.ran_at,
                    run.finished_at,
                    (hours_between(run.ran_at, run.finished_at) or 0) * 3600,
                    run.exit_code,
                    int(run.environment_ok),
                    len(run.tests),
                    run.count("passed"),
                    run.count("failed"),
                    run.count("skipped"),
                    run.unlinked,
                ),
            )
            for test in run.tests:
                con.execute(
                    "INSERT INTO test_executions VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (
                        t.card,
                        run.id,
                        run.suite,
                        run.ran_at,
                        test.name,
                        test.classname,
                        _join(test.case_ids),
                        test.status,
                        test.seconds,
                        test.message,
                    ),
                )
        for did, item in t.decisions().items():
            con.execute(
                "INSERT INTO decisions VALUES (?,?,?,?,?)",
                (t.card, did, item.line, _join(item.refs_of("CRITERION")), int("[ADR]" in item.line)),
            )
        for sid, s in t.steps().items():
            con.execute(
                "INSERT INTO steps VALUES (?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    sid,
                    s.title,
                    s.status,
                    _join(s.depends_on),
                    _join(s.criteria),
                    _join(s.tests),
                    int(sid in t.passing_evidence),
                ),
            )
        for bid, b in t.prompts.items():
            con.execute(
                "INSERT INTO prompts VALUES (?,?,?,?,?,?,?)",
                (
                    t.card,
                    bid,
                    b.get("step"),
                    b.status,
                    int(b.get("attempts") or 0),
                    int(b.get("analyze_rounds") or 0),
                    _open_questions(b),
                ),
            )
        for dv, item in t.deviations().items():
            con.execute(
                "INSERT INTO deviations VALUES (?,?,?,?)",
                (t.card, dv, next(iter(item.refs_of("TASK")), None), item.line),
            )
        for fid, f in t.findings().items():
            con.execute(
                "INSERT INTO review_findings VALUES (?,?,?,?,?,?)", (t.card, fid, f.step, f.severity, f.status, f.line)
            )
        for did, item in t.defects().items():
            con.execute(
                "INSERT INTO defects VALUES (?,?,?,?)", (t.card, did, next(iter(item.refs_of("TEST")), None), item.line)
            )
        bug = t.doc(A.BUG)
        if bug:
            con.execute(
                "INSERT INTO bugs VALUES (?,?,?,?,?)",
                (t.card, t.type.value, bug.get("severity"), bug.get("detected_at"), bug.get("caused_by")),
            )
        release = t.doc(A.RELEASE)
        if release:
            con.execute(
                "INSERT INTO releases VALUES (?,?,?,?,?,?,?,?)",
                (
                    t.card,
                    release.get("environment"),
                    release.get("version_tag"),
                    release.get("deployed_at"),
                    release.get("rollback"),
                    release.get("observed_until"),
                    release.get("flag_removed_at"),
                    release.get("approved_at"),
                ),
            )
        if signoff:
            con.execute(
                "INSERT INTO signoffs VALUES (?,?,?,?)",
                (t.card, signoff.get("verdict"), signoff.get("approved_by"), signed_at),
            )

    @staticmethod
    def _insert_skills(con, skills: dict) -> None:
        history = skills.get("history", {})
        for status in skills.get("statuses", []):
            releases = history.get(status.name).history if history.get(status.name) else []
            con.execute(
                "INSERT INTO skills VALUES (?,?,?,?,?,?,?)",
                (
                    status.name,
                    status.released_version,
                    status.state.value,
                    status.disk_version,
                    len(releases),
                    releases[0].released_at if releases else None,
                    releases[-1].released_at if releases else None,
                ),
            )
        for name, registered in history.items():
            for r in registered.history:
                con.execute(
                    "INSERT OR REPLACE INTO skill_versions VALUES (?,?,?,?,?,?,?,?,?)",
                    (name, r.version, r.previous, r.bump, r.sha256, r.released_at, r.released_by, r.commit, r.note),
                )

    # Which human event ends a wait on each gate.
    GATE_ARTIFACTS = {
        "feature": ("feature",),
        "bug": ("bug",),
        "plan": ("analysis", "test-design", "tasks"),
        "review": ("review",),
        "test-report": ("test-report",),
        "signoff": ("signoff",),
        "release": ("release",),
        "postmortem": ("postmortem",),
    }

    def _insert_workflow(self, con, card: str, journal: list[dict], events: list[dict]) -> None:
        runs: dict = {}
        for e in journal:
            kind = e.get("type", "")
            if kind == "workflow_started":
                runs[e.get("run")] = {
                    "trigger": e.get("trigger"),
                    "started_at": e.get("ts"),
                    "user": e.get("user"),
                    "client": e.get("client"),
                }
            elif kind == "activity_completed":
                hours = hours_between(e.get("started_at"), e.get("ts"))
                con.execute(
                    "INSERT INTO workflow_activities VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        card,
                        e.get("run"),
                        e.get("key"),
                        e.get("kind"),
                        e.get("skill"),
                        e.get("step"),
                        e.get("suite"),
                        e.get("attempt"),
                        "ok" if e.get("ok") else "failed",
                        e.get("started_at"),
                        e.get("ts"),
                        round(hours * 3600, 1) if hours is not None else None,
                        e.get("repairs") or 0,
                        e.get("cost") or 0,
                        e.get("tokens_in"),
                        e.get("tokens_out"),
                        e.get("error"),
                        e.get("user"),
                        e.get("client"),
                        e.get("uid"),
                    ),
                )
            elif kind in ("workflow_waiting", "workflow_blocked", "workflow_done", "workflow_cancelled"):
                run = runs.get(e.get("run"), {})
                con.execute(
                    "INSERT INTO workflow_runs VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        card,
                        e.get("run"),
                        run.get("trigger"),
                        run.get("started_at"),
                        e.get("ts"),
                        kind.replace("workflow_", ""),
                        e.get("stage"),
                        e.get("message"),
                        e.get("cost") or 0,
                        run.get("user") or e.get("user"),
                        run.get("client") or e.get("client"),
                    ),
                )
        self._insert_waits(con, card, journal, events)

    def _insert_waits(self, con, card: str, journal: list[dict], events: list[dict]) -> None:
        human = [
            (e.get("ts"), e.get("type"), str(e.get("artifact") or ""))
            for e in events
            if e.get("type") in ("approve", "reject")
        ]
        releases = [
            (e.get("ts"), e.get("type"), str(e.get("artifact") or ""))
            for e in events
            if e.get("type") in ("deploy", "validate", "commit")
        ]
        open_wait = None
        for e in journal:
            if e.get("type") != "workflow_waiting" or not e.get("gate") or e.get("gate") == "until":
                continue
            gate, since = e.get("gate"), e.get("ts")
            if open_wait and open_wait[0] == gate and not self._resolution(gate, open_wait[1], human, releases):
                continue  # the same wait, seen again by another run
            open_wait = (gate, since)
            resolved = self._resolution(gate, since, human, releases)
            hours = hours_between(since, resolved) if resolved else None
            con.execute(
                "INSERT INTO workflow_waits VALUES (?,?,?,?,?,?,?)",
                (
                    card,
                    e.get("run"),
                    gate,
                    e.get("command"),
                    since,
                    resolved,
                    round(hours, 2) if hours is not None else None,
                ),
            )

    def _resolution(self, gate: str, since: str, human: list, releases: list) -> str | None:
        rollout = {
            "homolog": ("deploy", "homolog"),
            "deploy": ("deploy", "production"),
            "validation": ("validate", None),
            "commit": ("commit", None),
        }
        if gate in rollout:
            kind, env = rollout[gate]
            return next(
                (
                    ts
                    for ts, k, artifact in releases
                    if ts and ts >= since and k == kind and (env is None or artifact == env)
                ),
                None,
            )
        artifacts = self.GATE_ARTIFACTS.get(gate)
        for ts, _, artifact in human:
            if (
                ts
                and ts >= since
                and (
                    artifacts is None and artifact.startswith("PROMPT-")
                    if gate == "prompts"
                    else artifacts and artifact in artifacts
                )
            ):
                return ts
        return None

    def _insert_terminal_usage(self, con) -> None:
        """Tokens of the developer's own Claude Code turns per card, added up by the orch-studio mod (local, not in git)."""
        path = self._path.parent / "cache" / "terminal-usage.json"
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return
        for card, total in data.items() if isinstance(data, dict) else []:
            if isinstance(total, dict):
                local = self._local() if self._local else {}
                con.execute(
                    "INSERT OR REPLACE INTO terminal_usage VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        card,
                        total.get("turns"),
                        total.get("tokens_in"),
                        total.get("tokens_out"),
                        total.get("cache_read"),
                        total.get("cache_write"),
                        total.get("ms"),
                        local.get("user"),
                        local.get("client"),
                    ),
                )

    def _insert_events(self, con, card: str, events: list[dict]) -> None:
        open_runs: dict = {}
        for e in events:
            con.execute(
                "INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    card,
                    e.get("ts"),
                    e.get("type"),
                    e.get("skill"),
                    e.get("skill_version"),
                    e.get("phase"),
                    e.get("artifact"),
                    e.get("step"),
                    e.get("outcome"),
                    e.get("edit_ratio"),
                    e.get("actor"),
                    e.get("note"),
                    e.get("user"),
                    e.get("client"),
                    e.get("uid"),
                ),
            )
            if e.get("type") != "skill":
                continue
            key = (e.get("skill"), e.get("artifact"), e.get("step"))
            if e.get("phase") == "start":
                open_runs[key] = e
            elif e.get("phase") == "end":
                start = open_runs.pop(key, None) or {}
                hours = hours_between(start.get("ts"), e.get("ts"))
                con.execute(
                    "INSERT INTO skill_runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        card,
                        e.get("skill"),
                        e.get("skill_version") or start.get("skill_version"),
                        e.get("artifact"),
                        e.get("step"),
                        start.get("ts"),
                        e.get("ts"),
                        round(hours * 60, 1) if hours is not None else None,
                        e.get("outcome"),
                        e.get("tokens_in") or start.get("tokens_in"),
                        e.get("tokens_out") or start.get("tokens_out"),
                        e.get("cost") or start.get("cost"),
                        start.get("user") or e.get("user"),
                        start.get("client") or e.get("client"),
                    ),
                )

    # ---------------------------------------------------------- read side
    def report(self, task_id: str | None) -> dict:
        with sqlite3.connect(self._path) as con:
            con.row_factory = sqlite3.Row
            scope = "WHERE task_id = ?" if task_id else ""
            params = (task_id,) if task_id else ()

            def rows(sql: str, extra: str = ""):
                clause = scope + ((" AND " if scope else " WHERE ") + extra if extra else "")
                return con.execute(
                    sql.format(where=clause, task_where=clause.replace("task_id", "id")), params
                ).fetchall()

            tasks = rows("SELECT * FROM tasks {task_where}")
            return {
                "overview": self._overview(tasks),
                "stage_hours": self._stage_hours(con, tasks),
                "dora": self._dora(con, rows("SELECT * FROM releases {where}")),
                "skills": self._skills(
                    rows("SELECT * FROM events {where} ORDER BY ts", "type IN ('approve','reject')")
                ),
                "runs": self._runs(
                    con,
                    rows(
                        "SELECT skill, COUNT(*) n, SUM(outcome IN ('blocked','failed')) bad, "
                        "SUM(cost) cost, SUM(tokens_in) tin, SUM(tokens_out) tout "
                        "FROM skill_runs {where} GROUP BY skill"
                    ),
                    task_id,
                ),
                "evals": []
                if task_id
                else [
                    dict(r)
                    for r in con.execute(
                        "SELECT skill, skill_version, COUNT(*) n, ROUND(AVG(score), 3) score FROM evals "
                        "GROUP BY skill, skill_version"
                    )
                ],
                "quality": self._quality(rows, len(tasks)),
                "testing": self._testing(rows),
                "orchestrator": self._orchestrator(rows),
                "code_quality": self._code_quality(rows),
                "skill_versions": self._skill_versions(con) if not task_id else None,
                "verdicts": [
                    (r["verdict"], r["c"])
                    for r in rows("SELECT verdict, COUNT(*) c FROM signoffs {where} GROUP BY verdict")
                ],
                "terminal": [dict(r) for r in rows("SELECT * FROM terminal_usage {where} ORDER BY task_id")],
                "sprints": self._by_sprint(con) if not task_id else None,
                "developers": self._by_developer(con) if not task_id else None,
            }

    @staticmethod
    def _by_sprint(con) -> list[dict]:
        """Per sprint: cards, how many were signed off, agent tokens and cost, and the developer's own terminal tokens."""
        out = []
        for s in con.execute("SELECT * FROM sprints ORDER BY start"):
            cards = con.execute(
                "SELECT COUNT(*) n, SUM(signed_at IS NOT NULL) signed FROM tasks WHERE sprint_id = ?", (s["id"],)
            ).fetchone()
            agents = con.execute(
                "SELECT COALESCE(SUM(tokens_in), 0) tin, COALESCE(SUM(tokens_out), 0) tout, COALESCE(SUM(cost), 0) cost "
                "FROM workflow_activities WHERE task_id IN (SELECT id FROM tasks WHERE sprint_id = ?)",
                (s["id"],),
            ).fetchone()
            terminal = con.execute(
                "SELECT COALESCE(SUM(tokens_in), 0) + COALESCE(SUM(tokens_out), 0) t FROM terminal_usage "
                "WHERE task_id IN (SELECT id FROM tasks WHERE sprint_id = ?)",
                (s["id"],),
            ).fetchone()
            out.append(
                {
                    "id": s["id"],
                    "name": s["name"],
                    "start": s["start"],
                    "end": s["end"],
                    "working_days": s["working_days"],
                    "cards": cards["n"],
                    "signed": cards["signed"] or 0,
                    "agent_tokens": agents["tin"] + agents["tout"],
                    "agent_cost": round(agents["cost"], 4),
                    "terminal_tokens": terminal["t"],
                }
            )
        return out

    @staticmethod
    def _by_developer(con) -> list[dict]:
        """Per developer: cards created, approvals and rejections, runs started and their agent tokens and cost."""
        developers = {r["id"]: {"user": r["id"], "name": r["name"] or ""} for r in con.execute("SELECT * FROM users")}
        for (uid,) in con.execute(
            "SELECT DISTINCT user_id FROM events WHERE user_id IS NOT NULL UNION "
            "SELECT DISTINCT user_id FROM workflow_runs WHERE user_id IS NOT NULL"
        ):
            developers.setdefault(uid, {"user": uid, "name": ""})
        for uid, developer in developers.items():
            counts = con.execute(
                "SELECT SUM(type = 'create') created, SUM(type = 'approve') approved, "
                "SUM(type = 'reject') rejected FROM events WHERE user_id = ?",
                (uid,),
            ).fetchone()
            runs = con.execute(
                "SELECT COUNT(DISTINCT task_id || '/' || run_id) n FROM workflow_runs WHERE user_id = ?", (uid,)
            ).fetchone()
            agents = con.execute(
                "SELECT COALESCE(SUM(tokens_in), 0) + COALESCE(SUM(tokens_out), 0) t, "
                "COALESCE(SUM(cost), 0) cost FROM workflow_activities WHERE user_id = ?",
                (uid,),
            ).fetchone()
            terminal = con.execute(
                "SELECT COALESCE(SUM(tokens_in), 0) + COALESCE(SUM(tokens_out), 0) t "
                "FROM terminal_usage WHERE user_id = ?",
                (uid,),
            ).fetchone()
            developer.update(
                created=counts["created"] or 0,
                approved=counts["approved"] or 0,
                rejected=counts["rejected"] or 0,
                runs=runs["n"],
                agent_tokens=agents["t"],
                agent_cost=round(agents["cost"], 4),
                terminal_tokens=terminal["t"],
            )
        return sorted(developers.values(), key=lambda p: p["user"])

    @staticmethod
    def _overview(tasks) -> dict:
        by_type_stage: dict = {}
        for t in tasks:
            key = f"{t['type']}/{t['stage']}"
            by_type_stage[key] = by_type_stage.get(key, 0) + 1
        return {
            "tasks": len(tasks),
            "done": sum(1 for t in tasks if t["stage"] == "done"),
            "by_type_stage": dict(sorted(by_type_stage.items())),
            "lead_time_hours": _median(t["lead_time_hours"] for t in tasks),
        }

    @staticmethod
    def _stage_hours(con, tasks) -> dict:
        durations = {name: [] for name in STAGE_ORDER}
        for t in tasks:
            approved = {
                r["artifact"]: r["approved_at"]
                for r in con.execute("SELECT artifact, approved_at FROM artifacts WHERE task_id = ?", (t["id"],))
            }
            previous = t["created_at"]
            for name in STAGE_ORDER:
                if approved.get(name):
                    hours = hours_between(previous, approved[name])
                    if hours is not None:
                        durations[name].append(hours)
                    previous = approved[name]
        return {name: (_median(v), len(v)) for name, v in durations.items() if v}

    @staticmethod
    def _dora(con, releases) -> dict | None:
        deployed = [r for r in releases if r["deployed_at"]]
        if not deployed:
            return None
        dates = sorted(d for d in (parse_ts(r["deployed_at"]) for r in deployed) if d)
        weeks = max(1.0, (hours_between(dates[0].isoformat(), dates[-1].isoformat()) or 0) / 168) if dates else 1.0
        leads = []
        for r in deployed:
            first = con.execute(
                "SELECT MIN(committed_at) m FROM commits WHERE task_id = ?", (r["task_id"],)
            ).fetchone()["m"]
            leads.append(hours_between(first, r["deployed_at"]))
        caused = {row["caused_by"] for row in con.execute("SELECT caused_by FROM bugs WHERE caused_by IS NOT NULL")}
        failed = [r for r in deployed if r["rollback"] == "yes" or r["task_id"] in caused]
        recovery = [
            hours_between(b["detected_at"], b["deployed_at"])
            for b in con.execute(
                "SELECT b.detected_at, r.deployed_at FROM bugs b JOIN releases r ON r.task_id = b.task_id "
                "WHERE b.type = 'hotfix'"
            )
        ]
        return {
            "deploys": len(deployed),
            "per_week": round(len(deployed) / weeks, 1),
            "lead_time_hours": _median(leads),
            "change_failure_rate": len(failed) / len(deployed),
            "recovery_hours": _median(recovery),
        }

    @staticmethod
    def _skills(events) -> list[dict]:
        stats: dict = {}
        rejected = set()
        for e in events:
            s = stats.setdefault(
                (e["skill"] or e["artifact"], e["skill_version"]),
                {"approvals": 0, "first_pass": 0, "rejections": 0, "edits": []},
            )
            key = (e["task_id"], e["artifact"])
            if e["type"] == "reject":
                s["rejections"] += 1
                rejected.add(key)
            else:
                s["approvals"] += 1
                s["first_pass"] += key not in rejected
                if e["edit_ratio"] is not None:
                    s["edits"].append(e["edit_ratio"] * 100)
        return [
            {
                "skill": k[0],
                "version": k[1],
                "approvals": v["approvals"],
                "first_pass": v["first_pass"],
                "rejections": v["rejections"],
                "edit_median": _median(v["edits"]),
            }
            for k, v in sorted(stats.items(), key=lambda kv: str(kv[0]))
        ]

    @staticmethod
    def _runs(con, runs, task_id) -> list[dict]:
        out = []
        for r in runs:
            durations = [
                x["duration_minutes"]
                for x in con.execute(
                    "SELECT duration_minutes FROM skill_runs WHERE skill = ?" + (" AND task_id = ?" if task_id else ""),
                    (r["skill"], task_id) if task_id else (r["skill"],),
                )
            ]
            out.append(
                {
                    "skill": r["skill"],
                    "runs": r["n"],
                    "failed": r["bad"] or 0,
                    "duration_median": _median(durations),
                    "tokens_in": r["tin"],
                    "tokens_out": r["tout"],
                    "cost": r["cost"],
                }
            )
        return out

    @staticmethod
    def _skill_versions(con) -> list[dict]:
        """Each released version with how it performed: approvals, first pass, human edits, runs and cost."""
        out = []
        for v in con.execute("SELECT * FROM skill_versions ORDER BY name, released_at"):
            stats = con.execute(
                "SELECT COUNT(*) n, SUM(edit_ratio) e, COUNT(edit_ratio) ne FROM events "
                "WHERE type = 'approve' AND skill = ? AND skill_version = ?",
                (v[0], v[1]),
            ).fetchone()
            rejects = con.execute(
                "SELECT COUNT(*) FROM events WHERE type = 'reject' AND skill = ? AND skill_version = ?", (v[0], v[1])
            ).fetchone()[0]
            runs = con.execute(
                "SELECT COUNT(*), SUM(outcome IN ('failed','blocked')), SUM(cost) FROM skill_runs "
                "WHERE skill = ? AND skill_version = ?",
                (v[0], v[1]),
            ).fetchone()
            out.append(
                {
                    "skill": v[0],
                    "version": v[1],
                    "released_at": v[5],
                    "by": v[6],
                    "note": v[8],
                    "approvals": stats[0],
                    "rejections": rejects,
                    "edit_mean": round(stats[1] / stats[2] * 100, 1) if stats[2] else None,
                    "runs": runs[0],
                    "failed": runs[1] or 0,
                    "cost": runs[2],
                }
            )
        state = con.execute("SELECT name, state FROM skills WHERE state != 'released'").fetchall()
        return out + [{"skill": n, "state": s} for n, s in state]

    @staticmethod
    def _code_quality(rows) -> dict:
        scans = rows("SELECT * FROM code_scans {where} ORDER BY ran_at, LENGTH(id), id")
        latest = list({r["task_id"]: r for r in scans}.values())
        top = rows("SELECT tool, rule, COUNT(*) n FROM code_issues {where} GROUP BY tool, rule ORDER BY n DESC LIMIT 5")
        return {
            "scans": len(scans),
            "passed": sum(s["gate_ok"] for s in scans),
            "open": {s: sum(r[s] or 0 for r in latest) for s in ("blocker", "major", "minor", "nit")},
            "top_rules": [(r["tool"], r["rule"], r["n"]) for r in top],
        }

    @staticmethod
    def _orchestrator(rows) -> dict:
        activities = rows(
            "SELECT COALESCE(skill, kind) name, COUNT(*) n, SUM(status = 'failed') failed, "
            "SUM(repairs) repairs, ROUND(AVG(duration_seconds), 1) seconds, ROUND(SUM(cost), 2) cost "
            "FROM workflow_activities {where} GROUP BY COALESCE(skill, kind) ORDER BY n DESC"
        )
        waits = rows("SELECT gate, wait_hours FROM workflow_waits {where}")
        by_gate: dict = {}
        for w in waits:
            by_gate.setdefault(w["gate"], []).append(w["wait_hours"])
        runs = rows("SELECT status, COUNT(*) c FROM workflow_runs {where} GROUP BY status")
        return {
            "activities": [dict(a) for a in activities],
            "waits": {g: (_median(v), sum(1 for x in v if x is None)) for g, v in sorted(by_gate.items())},
            "runs": {r["status"]: r["c"] for r in runs},
        }

    @staticmethod
    def _testing(rows) -> dict:
        cases = rows("SELECT level, automated FROM test_cases {where}")
        levels: dict = {}
        for c in cases:
            key = c["level"] or "-"
            levels[key] = levels.get(key, 0) + 1
        runs = rows(
            "SELECT suite, COUNT(*) n, SUM(failed = 0 AND environment_ok = 1 AND exit_code = 0 AND total > 0) ok, "
            "SUM(environment_ok = 0) env_down, SUM(total) tests, ROUND(AVG(duration_seconds), 1) seconds "
            "FROM test_runs {where} GROUP BY suite"
        )
        flaky = rows(
            "SELECT classname, name FROM test_executions {where} GROUP BY task_id, classname, name "
            "HAVING SUM(status = 'passed') > 0 AND SUM(status = 'failed') > 0"
        )
        slow = rows(
            "SELECT name, MAX(seconds) s FROM test_executions {where} GROUP BY classname, name ORDER BY s DESC LIMIT 5"
        )
        return {
            "cases": len(cases),
            "automated": sum(c["automated"] or 0 for c in cases),
            "levels": dict(sorted(levels.items())),
            "suites": [
                {
                    "suite": r["suite"],
                    "runs": r["n"],
                    "green": r["ok"] or 0,
                    "environment_down": r["env_down"] or 0,
                    "tests": r["tests"] or 0,
                    "avg_seconds": r["seconds"],
                }
                for r in runs
            ],
            "flaky": [f"{r['classname']} {r['name']}".strip() for r in flaky],
            "slowest": [(r["name"], r["s"]) for r in slow if r["s"]],
        }

    @staticmethod
    def _quality(rows, task_count: int) -> dict:
        requirements = rows("SELECT * FROM requirements {where}")
        prompts = rows("SELECT attempts, analyze_rounds FROM prompts {where}")
        n = max(task_count, 1)
        return {
            "criteria": len(requirements),
            "with_test": sum(r["covered_by_test"] for r in requirements),
            "passing": sum(r["passed"] for r in requirements),
            "deviations_per_task": rows("SELECT COUNT(*) c FROM deviations {where}")[0]["c"] / n,
            "defects_per_task": rows("SELECT COUNT(*) c FROM defects {where}")[0]["c"] / n,
            "attempts_median": _median(b["attempts"] for b in prompts),
            "analyze_median": _median(b["analyze_rounds"] for b in prompts),
            "findings": [
                (r["severity"], r["c"], r["o"] or 0)
                for r in rows(
                    "SELECT severity, COUNT(*) c, SUM(status = 'open') o FROM review_findings {where} GROUP BY severity"
                )
            ],
            "bugs": [
                (r["type"], r["severity"], r["c"])
                for r in rows("SELECT type, severity, COUNT(*) c FROM bugs {where} GROUP BY type, severity")
            ],
            "rework": [
                (r["artifact"], r["c"])
                for r in rows("SELECT artifact, COUNT(*) c FROM events {where} GROUP BY artifact", "type = 'reject'")
            ],
        }
