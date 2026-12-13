"""End-to-end tests: the real CLI in a temporary git repository."""

import datetime as dt
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.infrastructure import compound
from orchstudio.infrastructure.filesystem import FileTaskRepository
from orchstudio.infrastructure.markdown import update_frontmatter
from tests.sprint_fixture import open_sprint


class ArtifactFile:
    """An artifact by its logical name (analysis.md, test-report.md...): reads and writes its part of the document
    that holds it (plan.md, review.md...), the way the engine and the skills see it."""

    def __init__(self, card_dir: Path, name: str):
        self.card_dir, self.name = Path(card_dir), name
        self.document, self.titles, self.part = FileTaskRepository._locate(name)

    @property
    def path(self) -> Path:
        return self.card_dir / self.document

    def __fspath__(self):
        return str(self.path)

    def __str__(self):
        return str(self.path)

    def exists(self) -> bool:
        return self.path.exists() and (
            not self.part or compound.view(self.path.read_text(encoding="utf-8"), self.part, self.titles) is not None
        )

    def read_text(self, encoding="utf-8", errors=None) -> str:
        text = self.path.read_text(encoding=encoding)
        if not self.part:
            return text
        view = compound.view(text, self.part, self.titles)
        if view is None:
            raise FileNotFoundError(f"{self.name} has no part in {self.path}")
        return view

    def write_text(self, text: str, encoding="utf-8") -> int:
        if self.part:
            current = self.path.read_text(encoding=encoding) if self.path.exists() else None
            text = compound.merge(current, self.part, text, self.titles)
        return self.path.write_text(text, encoding=encoding)


class CardDir:
    """specs/<card>/ for tests: '/ "tasks.md"' gives the artifact, anything else the plain path."""

    def __init__(self, path: Path):
        self.path = Path(path)

    def __truediv__(self, name):
        if (isinstance(name, str) and FileTaskRepository._locate(name)[0] != name) or name in (
            "review.md",
            "release.md",
        ):
            return ArtifactFile(self.path, name)
        return self.path / name

    def __fspath__(self):
        return str(self.path)

    def __getattr__(self, attr):
        return getattr(self.path, attr)


def artifact(path: Path):
    """A path under specs/<card>/ named by its logical artifact file, read as that artifact."""
    path = Path(path)
    return CardDir(path.parent) / path.name if path.parent.parent.name == "specs" else path


FILLER = "ok"

FAKE_SUITE = """import pathlib
cases, failing = {cases}, {failing}
rows = []
for c in cases:
    body = '<failure message="expected 403"/>' if c in failing else ''
    rows.append(f'<testcase classname="LimitIT" name="{{c}} scenario" time="0.2">{{body}}</testcase>')
pathlib.Path('reports').mkdir(exist_ok=True)
pathlib.Path('reports/junit.xml').write_text('<testsuite name="it">' + ''.join(rows) + '</testsuite>')
raise SystemExit(1 if failing else 0)
"""


class Repo:
    """A throwaway repository with Orch Studio files installed."""

    def __init__(self, base: Path, name: str = "repo", user: str = "Ana Dev"):
        self.path = base / name
        self.path.mkdir()
        shutil.copytree(STUDIO_ROOT / ".orch", self.path / ".orch")
        # Tests must not inherit developers from the Orch Studio checkout's team.json.
        (self.path / ".orch" / "team.json").write_text(
            json.dumps({"users": {}, "clients": {}}),
            encoding="utf-8",
        )
        shutil.copytree(STUDIO_ROOT / ".claude", self.path / ".claude")
        (self.path / ".orch" / "ci").mkdir(exist_ok=True)
        shutil.copy(
            STUDIO_ROOT / "ci" / "gitlab-ci.yml", self.path / ".orch" / "ci" / "gitlab-ci.yml"
        )  # as orch init installs it
        shutil.copytree(STUDIO_ROOT / "scripts", self.path / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
        self.git("init", "-q")
        self.git("config", "user.name", user)
        self.git("config", "user.email", "ana@example.com")
        self.env = {k: v for k, v in os.environ.items() if k not in ("ORCH_AGENT", "CLAUDECODE", "CI")}
        self.env["ORCH_HOME"] = str(base / f"{name}-home")  # this terminal's developer, apart from the real one
        git_global = base / "git-test-global"
        git_global.write_text(
            "[user]\n\tname = Ana Dev\n\temail = ana@example.com\n",
            encoding="utf-8",
        )
        self.env["GIT_CONFIG_GLOBAL"] = str(git_global)
        self.env["GIT_CONFIG_NOSYSTEM"] = "1"
        open_sprint(self.path, home=Path(self.env["ORCH_HOME"]))
        self.use_local_suite()
        self.checked()

    def checked(self):
        """orch doctor once, as after an install: until it passes, orch runs no other command."""
        return self.orch("doctor", "--no-input", expect=None)

    def use_local_suite(self, cases=("TEST-1", "TEST-2"), failing=()):
        """A suite that writes a JUnit report, like Surefire or Playwright would."""
        script = self.path / "fake_suite.py"
        script.write_text(FAKE_SUITE.format(cases=list(cases), failing=list(failing)), encoding="utf-8")
        cfg = self.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text(encoding="utf-8"))
        data["test_suites"] = {"local": {"run": f'"{sys.executable}" fake_suite.py', "reports": ["reports/*.xml"]}}
        data["code_analysis"] = {"tools": {}, "sonarqube": {}}  # tests that need it configure their own
        cfg.write_text(json.dumps(data), encoding="utf-8")

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.path, capture_output=True, text=True, check=True).stdout

    def orch(self, *args, env=None, expect=0):
        proc = subprocess.run(
            [sys.executable, "scripts/orch.py", *args],
            cwd=self.path,
            capture_output=True,
            text=True,
            env={**self.env, **(env or {})},
            stdin=subprocess.DEVNULL,
            timeout=120,
        )
        if expect is not None and proc.returncode != expect:
            raise AssertionError(f"orch {' '.join(args)} -> {proc.returncode}\n{proc.stdout}\n{proc.stderr}")
        return proc.stdout + proc.stderr

    def task(self, card) -> "CardDir":
        return CardDir(self.path / "specs" / card)

    def fill(self, relative: str, sections: dict, **frontmatter):
        """Replace the instruction comment under each heading with content; set frontmatter values."""
        path = artifact(self.path / relative)
        text = path.read_text(encoding="utf-8")
        for heading, content in sections.items():
            pattern = rf"(## {re.escape(heading)}\n)(<!--.*?-->\n)?"
            text, n = re.subn(pattern, lambda m: m.group(1) + content + "\n", text, count=1, flags=re.S)
            assert n, f"heading {heading} not found in {relative}"
        if frontmatter:
            text = update_frontmatter(text, frontmatter)
        path.write_text(text, encoding="utf-8")

    def fill_all(self, relative: str, overrides: dict, **frontmatter):
        headings = re.findall(r"^## (.+)$", artifact(self.path / relative).read_text(encoding="utf-8"), re.M)
        default = lambda h: "Nenhuma" if h == "Dúvidas em aberto" else FILLER
        self.fill(relative, {h: overrides.get(h, default(h)) for h in headings}, **frontmatter)

    def set_step(self, card, step, status):
        path = self.task(card) / "tasks.md"
        text = re.sub(
            rf"(\| {step} \|.*\| )(pending|doing|done|blocked)( \|)",
            rf"\g<1>{status}\3",
            path.read_text(encoding="utf-8"),
        )
        path.write_text(text, encoding="utf-8")

    def commit(self, message):
        (
            self.path / f"f{len(self.git('log', '--oneline', '--all').splitlines()) if self.has_commits() else 0}.txt"
        ).write_text(message)
        self.git("add", "-A")
        self.git("commit", "-qm", message)

    def has_commits(self):
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=self.path, capture_output=True).returncode == 0


def now():
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


class CliTestCase(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.repo = Repo(self.tmp)
        self.repo.orch("init", "--claude", "--no-analysis")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    # ---------------------------------------------------------- helpers to walk a flow
    def approve_task(self, card, skip_analysis=None):
        r = self.repo
        r.orch("new", card, "--type", "feature", "--title", "Limite")
        extra = {"analysis": "skip", "analysis_skip_reason": skip_analysis} if skip_analysis else {}
        r.fill_all(
            f"specs/{card}/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado limite, quando excede, então bloqueia.",
                "Dúvidas em aberto": "Nenhuma",
            },
            **extra,
        )
        r.orch("approve", card, "feature")

    def approve_spec(self, card):
        r = self.repo
        r.orch("scaffold", card, "analysis")
        r.orch("scaffold", card, "test-design")
        r.orch("scaffold", card, "tasks")
        r.fill_all(
            f"specs/{card}/analysis.md", {"Decisões": "- **DECISION-1** (CRITERION-1) Validar no serviço. [ADR]"}
        )
        r.fill_all(
            f"specs/{card}/test-design.md",
            {
                "Casos de teste": "| TEST-1 | CRITERION-1 | unit | regra no serviço | sim |\n"
                "| TEST-2 | CRITERION-1 | integration | API bloqueia | sim |"
            },
        )
        r.fill_all(
            f"specs/{card}/tasks.md",
            {"Tasks": "| TASK-1 | Validar | - | Svc | CRITERION-1 | TEST-1 TEST-2 | pending |"},
        )
        plan = r.task(card) / "tasks.md"  # the build fills deviations and the execution log later: empty is fine now
        plan.write_text(
            re.sub(
                r"(## (Desvios|Log de execução|Dúvidas em aberto)\n)[^#]*", r"\1\n", plan.read_text(encoding="utf-8")
            ),
            encoding="utf-8",
        )
        r.orch("approve", card, "plan")

    def build_step(self, card):
        r = self.repo
        r.orch("scaffold", card, "prompt", "--task", "TASK-1", "--slug", "validar")
        r.fill_all(f"specs/{card}/prompts/PROMPT-01-validar.md", {})
        r.orch("approve", card, "PROMPT-1")
        r.orch("verify", card, "TASK-1", "--", sys.executable, "-c", "print('tests ok')")
        r.commit(f"#{card} TASK-1: valida limite")
        r.set_step(card, "TASK-1", "done")

    def close(self, card):
        r = self.repo
        r.orch("scaffold", card, "review")
        r.fill_all(f"specs/{card}/review.md", {"Achados": "Nenhum"})
        r.orch("approve", card, "review")
        r.orch("scaffold", card, "test-report")
        r.fill_all(f"specs/{card}/test-report.md", {"Resultados": "", "Defeitos": "Nenhum"})
        r.orch("test-run", card, "local")
        r.orch("approve", card, "test-report")
        r.orch("scaffold", card, "signoff")
        r.fill_all(f"specs/{card}/signoff.md", {}, verdict="approved")
        r.orch("approve", card, "signoff")

    def release(self, card, rollback="no"):
        r = self.repo
        self.assertIn(
            "never published in homologação",
            r.orch("deploy", card, "--env", "production", "--version", "v1.2.0", expect=1),
        )
        r.orch("deploy", card, "--env", "homolog", "--version", "v1.2.0-rc.1")
        items = [line.split()[0] for line in r.orch("rollout", card).splitlines() if line.startswith("  ")]
        self.assertIn("REGRESSION", items)
        self.assertIn(
            "is not validated yet", r.orch("deploy", card, "--env", "production", "--version", "v1.2.0", expect=1)
        )
        out = r.orch("validate", card, *items, "--note", "conferido em homologação")
        self.assertIn("all validated", out)
        r.orch("deploy", card, "--env", "production", "--version", "v1.2.0")
        r.orch("scaffold", card, "release")
        r.fill_all(
            f"specs/{card}/release.md",
            {},
            homolog_version="v1.2.0-rc.1",
            homolog_deployed_at=now(),
            validated_by="Ana Dev",
            environment="production",
            version_tag="v1.2.0",
            deployed_at=now(),
            observed_until=now(),
            rollback=rollback,
        )
        r.orch("approve", card, "release")


class SqliteIndexTest(CliTestCase):
    def test_every_command_that_changes_a_task_keeps_the_sqlite_index_current(self):
        import sqlite3

        r = self.repo
        db = r.path / ".orch" / "orch.db"
        r.orch("new", "88", "--type", "feature", "--title", "Extrato")
        self.assertTrue(db.exists())
        with sqlite3.connect(db) as con:
            self.assertEqual(1, con.execute("select count(*) from tasks").fetchone()[0])
            before = con.execute("select count(*) from events").fetchone()[0]
        r.orch("event", "88", "--skill", "specify", "--phase", "start")
        with sqlite3.connect(db) as con:
            self.assertEqual(before + 1, con.execute("select count(*) from events").fetchone()[0])


class FeatureFlowTest(CliTestCase):
    def test_full_feature_flow_with_trace_and_metrics(self):
        r = self.repo
        out = r.orch("approve", "x", "feature", expect=1) if False else None
        r.orch("new", "1234", "--type", "feature", "--title", "Limite")
        self.assertIn("not approved", r.orch("approve", "1234", "feature", expect=1))
        r.fill_all(
            "specs/1234/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado a, quando b, então c.",
                "Dúvidas em aberto": "- **QUESTION-1** [open] Por mês?\n  - opção: Sim\n  - opção: Não",
            },
        )
        self.assertIn("open question(s) QUESTION-1", r.orch("approve", "1234", "feature", expect=1))
        self.assertIn("QUESTION-1", r.orch("questions", "1234"))
        self.assertIn(
            "agents do not answer",
            r.orch("answer", "1234", "QUESTION-1", "--text", "Sim", env={"ORCH_AGENT": "1"}, expect=1),
        )
        r.orch("answer", "1234", "question-1", "--text", "Sim")
        self.assertIn("- resposta: Sim (", (r.task("1234") / "feature.md").read_text(encoding="utf-8"))
        self.assertIn("already answered", r.orch("answer", "1234", "QUESTION-1", "--text", "Não", expect=1))
        r.orch("approve", "1234", "feature")
        self.approve_spec("1234")
        self.assertIn("Stage: prompt", r.orch("next", "1234"))
        self.build_step("1234")
        self.assertIn("Stage: review", r.orch("next", "1234"))
        r.orch("scaffold", "1234", "review")
        r.fill_all("specs/1234/review.md", {"Achados": "- **FINDING-1** [blocker] [open] (TASK-1) Falta permissão."})
        self.assertIn("FINDING-1", r.orch("approve", "1234", "review", expect=1))
        review = r.task("1234") / "review.md"
        review.write_text(review.read_text(encoding="utf-8").replace("[open]", "[fixed]"), encoding="utf-8")
        r.orch("approve", "1234", "review")
        r.orch("scaffold", "1234", "test-report")
        r.fill_all(
            "specs/1234/test-report.md",
            {"Resultados": "| TEST-1 | passed | - | log |\n| TEST-2 | passed | - | log |", "Defeitos": "Nenhum"},
        )
        self.assertIn("no test run reported it", r.orch("approve", "1234", "test-report", expect=1))
        r.use_local_suite(failing=("TEST-2",))
        out = r.orch("test-run", "1234", "local", expect=1)
        self.assertIn("TEST-2: failed", out)
        self.assertIn("TEST-2 failed without a defect", r.orch("approve", "1234", "test-report", expect=1))
        r.use_local_suite()
        r.orch("test-run", "1234", "local")
        report_text = (r.task("1234") / "test-report.md").read_text(encoding="utf-8")
        self.assertRegex(report_text, r"\| TEST-2 \| passed \| - \| \.state/test-runs/local-[0-9-]+\.json \|")
        r.orch("approve", "1234", "test-report")
        r.orch("scaffold", "1234", "signoff")
        r.fill_all("specs/1234/signoff.md", {}, verdict="approved")
        r.orch("approve", "1234", "signoff")
        self.assertIn("Stage: release", r.orch("next", "1234"))
        self.release("1234")
        self.assertIn("Stage: done", r.orch("next", "1234"))
        trace = r.orch("trace", "1234")
        self.assertRegex(
            trace,
            r"\| CRITERION-1 \| DECISION-1 \| TASK-1 \| PROMPT-1 \| [0-9a-f]{7} \| TEST-1, TEST-2 \| TEST-1:passed, TEST-2:passed \|",
        )
        report = r.orch("report")
        self.assertIn("Deploys: 1", report)
        self.assertIn("Lead time for changes", report)
        self.assertIn("by level: integration 1, unit 1", report)
        for stage in ("feature", "analysis", "test-design", "tasks"):  # hours until each approval, per artifact
            self.assertRegex(report, rf"- {stage}: [0-9.]+ \(1 sample\(s\)\)")
        db = sqlite3.connect(r.path / ".orch" / "orch.db")
        scenario = db.execute(
            "SELECT level, scenario, automated, last_run_result FROM test_cases WHERE id = 'TEST-2'"
        ).fetchone()
        self.assertEqual(scenario, ("integration", "API bloqueia", 1, "passed"))
        self.assertEqual(db.execute("SELECT COUNT(*), SUM(failed) FROM test_runs").fetchone(), (2, 1))
        self.assertEqual(
            db.execute("SELECT COUNT(*) FROM test_executions WHERE test_case_ids = 'TEST-2'").fetchone(), (2,)
        )
        self.assertIn("LimitIT TEST-2 scenario", report)  # flaky: passed and failed in the same task
        db.close()
        r.orch("lint", "--strict")

    def test_explicit_skip_jumps_the_analysis(self):
        self.approve_task("77", skip_analysis="1 módulo, sem dado nem contrato")
        self.assertIn("Stage: test", self.repo.orch("next", "77"))

    def test_analysis_is_required_by_default(self):
        self.approve_task("78")
        self.assertIn("Stage: plan", self.repo.orch("next", "78"))

    def test_size_option_no_longer_exists(self):
        self.repo.orch("new", "79", "--type", "feature", "--title", "x", "--size", "S", expect=2)


class ApprovalSecurityTest(CliTestCase):
    def test_agent_session_cannot_approve(self):
        self.repo.orch("new", "1", "--type", "feature", "--title", "x")
        self.assertIn(
            "agents do not approve", self.repo.orch("approve", "1", "feature", env={"ORCH_AGENT": "1"}, expect=1)
        )

    def test_bot_git_user_cannot_approve(self):
        self.repo.git("config", "user.name", "claude-bot")
        self.repo.orch("new", "1", "--type", "feature", "--title", "x")
        self.assertIn("is a bot", self.repo.orch("approve", "1", "feature", expect=1))

    def test_approvers_list_is_enforced(self):
        cfg = self.repo.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text())
        data["approvers"] = ["Bruno"]
        cfg.write_text(json.dumps(data))
        self.repo.orch("new", "1", "--type", "feature", "--title", "x")
        self.assertIn("not in the approvers list", self.repo.orch("approve", "1", "feature", expect=1))

    def test_manual_approval_is_detected(self):
        self.approve_task("5")
        path = self.repo.task("5") / "feature.md"
        path.write_text(update_frontmatter(path.read_text(encoding="utf-8"), {"approved_by": None}), encoding="utf-8")
        self.assertIn("approved without approved_by", self.repo.orch("lint", "5", expect=1))

    def test_verify_masks_secrets_and_limits_attempts(self):
        self.approve_task("8")
        self.approve_spec("8")
        r = self.repo
        r.orch("scaffold", "8", "prompt", "--task", "TASK-1")
        r.fill_all("specs/8/prompts/PROMPT-01-task-1.md", {})
        r.orch("approve", "8", "PROMPT-1")
        leak = "print('password=hunter2 cpf 123.456.789-09 ana@hospital.org'); raise SystemExit(1)"
        for _ in range(3):
            r.orch("verify", "8", "TASK-1", "--", sys.executable, "-c", leak, expect=1)
        log = (r.task("8") / "evidence" / "TASK-1.log").read_text(encoding="utf-8")
        for secret in ("hunter2", "123.456.789-09", "ana@hospital.org"):
            self.assertNotIn(secret, log)
        prompt = (r.task("8") / "prompts" / "PROMPT-01-task-1.md").read_text(encoding="utf-8")
        self.assertIn("status: blocked", prompt)


class BugFlowTest(CliTestCase):
    def open_bug(self, card, task_type):
        r = self.repo
        r.orch("new", card, "--type", task_type, "--title", "Erro no faturamento")
        r.fill_all(
            f"specs/{card}/bug.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado o cenário, quando faturar, então não falha.",
                "Casos de teste": "| TEST-1 | CRITERION-1 | integration | reproduz o defeito na API | sim |",
                "Dúvidas em aberto": "Nenhuma",
            },
        )
        r.orch("approve", card, "bug")
        r.orch("scaffold", card, "tasks")
        r.fill_all(
            f"specs/{card}/tasks.md",
            {"Tasks": "| TASK-1 | Corrigir | - | Svc | CRITERION-1 | TEST-1 | pending |", "Desvios": "Nenhum"},
        )
        r.orch("approve", card, "plan")

    def test_bug_requires_prompts(self):
        self.open_bug("900", "bug")
        self.assertIn("Stage: prompt", self.repo.orch("next", "900"))

    def test_hotfix_goes_straight_to_build_and_requires_postmortem(self):
        r = self.repo
        self.open_bug("901", "hotfix")
        self.assertIn("Stage: implement", r.orch("next", "901"))
        r.orch("verify", "901", "TASK-1", "--", sys.executable, "-c", "print('ok')")
        r.commit("#901 TASK-1: corrige")
        r.set_step("901", "TASK-1", "done")
        self.close("901")
        self.release("901")
        self.assertIn("Stage: postmortem", r.orch("next", "901"))
        release = r.task("901") / "release.md"
        release.write_text(
            update_frontmatter(release.read_text(encoding="utf-8"), {"approved_at": "2020-01-01T00:00:00-03:00"}),
            encoding="utf-8",
        )
        self.assertIn("postmortem pending", r.orch("lint", "901", expect=1))
        r.orch("scaffold", "901", "postmortem")
        r.fill_all("specs/901/postmortem.md", {"Ações": "- **ACTION-1** Teste de regressão (Ana, 2026-12-05)."})
        r.orch("approve", "901", "postmortem")
        self.assertIn("Stage: done", r.orch("next", "901"))
        self.assertIn("Time to restore", r.orch("report"))


class TaskTypesTest(CliTestCase):
    def test_only_feature_bug_and_hotfix_exist(self):
        out = self.repo.orch("new", "60", "--type", "part", expect=2)
        for kind in ("feature", "bug", "hotfix"):
            self.assertIn(kind, out)

    def test_type_is_required_and_new_shows_the_next_command(self):
        self.assertIn("--type", self.repo.orch("new", "61", "--title", "x", expect=2))
        self.assertIn("Next: orch run 61", self.repo.orch("new", "61", "--type", "bug", "--title", "x"))


class ImplicitApprovalTest(CliTestCase):
    def write_feature(self, card):
        self.repo.orch("new", card, "--type", "feature", "--title", "Limite")
        self.repo.fill_all(
            f"specs/{card}/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado limite, quando excede, então bloqueia.",
                "Dúvidas em aberto": "Nenhuma",
            },
        )

    def test_approve_without_target_needs_yes_when_there_is_no_terminal(self):
        self.write_feature("90")
        out = self.repo.orch("approve", "90", expect=1)
        self.assertIn("feature: feature.md", out)
        self.assertIn("pass --yes", out)

    def test_approve_without_target_approves_what_is_waiting(self):
        self.write_feature("91")
        out = self.repo.orch("approve", "91", "--yes")
        self.assertIn("Waiting for your approval:", out)
        self.assertIn("Stage: plan", self.repo.orch("next", "91"))

    def test_nothing_waiting_points_to_run(self):
        self.write_feature("92")
        self.repo.orch("approve", "92", "--yes")
        self.assertIn("orch run 92", self.repo.orch("approve", "92", "--yes", expect=1))

    def test_entrada_alias_and_type_name_approve_the_entry(self):
        self.write_feature("93")
        self.repo.orch("approve", "93", "entrada")
        self.assertIn("Stage: plan", self.repo.orch("next", "93"))
        self.repo.orch("new", "94", "--type", "hotfix", "--title", "x")
        self.assertIn("bug.md", self.repo.orch("approve", "94", expect=1))


class AgentsAndIntegrationsTest(CliTestCase):
    def test_agents_md_preserves_team_text_on_update(self):
        r = self.repo
        self.assertTrue((r.path / "CLAUDE.md").read_text().startswith("@AGENTS.md"))
        self.assertIn("empty blocks", r.orch("lint"))
        (r.path / "project.md").write_text("Sistema hospitalar.")
        r.orch("agents", "set", "project", "--file", "project.md")
        agents = r.path / "AGENTS.md"
        agents.write_text(agents.read_text(encoding="utf-8") + "\nNota manual do time.\n", encoding="utf-8")
        r.orch("init")
        text = agents.read_text(encoding="utf-8")
        self.assertIn("Sistema hospitalar.", text)
        self.assertIn("Nota manual do time.", text)
        self.assertIn("block must be one of", r.orch("agents", "set", "flow", expect=1))

    def test_tracker_dry_run_works_with_any_tool_and_without_one(self):
        self.approve_task("1234")
        payload = json.loads(self.repo.orch("tracker", "sync", "1234", "--dry-run"))
        self.assertEqual((payload["tracker"], payload["issue_id"]), ("none", "1234"))
        self.assertIn("etapa atual: plan", payload["notes"])
        self.assertIn("no tracker configured", self.repo.orch("tracker", "sync", "1234", expect=1))
        self.assertEqual("none", json.loads(self.repo.orch("tracker", "show", "1234"))["tracker"])

    def test_mr_check_without_ci_variables_is_a_configuration_error(self):
        self.assertIn("missing environment variables", self.repo.orch("mr-check", expect=2))

    def test_eval_compare_and_report(self):
        self.approve_task("1")
        ref = self.repo.task("1") / "feature.md"
        out = json.loads(
            self.repo.orch("eval", "compare", str(ref), str(ref), "--skill", "specify", "--skill-version", "1.0.0")
        )
        self.assertEqual(out["score"], 1.0)
        self.assertIn("| specify | 1.0.0 | 1 |", self.repo.orch("eval", "report"))


if __name__ == "__main__":
    unittest.main()


class SkillVersioningTest(CliTestCase):
    def test_skill_changes_go_through_release_and_land_in_sqlite(self):
        r = self.repo
        lock = json.loads((r.path / ".orch" / "skills.lock.json").read_text(encoding="utf-8"))["skills"]
        kit_history = [
            (h["version"], h.get("previous"), h["bump"], h["released_by"]) for h in lock["review"]["history"]
        ]
        base = lock["review"]["version"]
        major, minor, _ = map(int, base.split("."))
        nxt = f"{major}.{minor + 1}.0"
        self.assertIn("OK: every skill change is released", r.orch("skills", "check"))
        skill = r.path / ".claude" / "skills" / "review" / "SKILL.md"
        skill.write_text(
            skill.read_text(encoding="utf-8") + "\n- Confira também a cobertura de código novo.\n", encoding="utf-8"
        )
        self.assertIn(f"instructions changed after {base}", r.orch("skills", "check", expect=1))
        self.assertIn(
            "agents do not release skills",
            r.orch("skills", "release", "review", "--bump", "minor", "--note", "x", env={"ORCH_AGENT": "1"}, expect=1),
        )
        self.assertIn("missing --note", r.orch("skills", "release", "review", "--bump", "minor", expect=2))
        out = r.orch(
            "skills", "release", "review", "--bump", "minor", "--note", "Cobertura de código novo no checklist."
        )
        self.assertIn(f"review {base} -> {nxt} (minor) released by Ana Dev", out)
        self.assertIn(f"version: {nxt}", skill.read_text(encoding="utf-8"))
        changelog = (skill.parent / "CHANGELOG.md").read_text(encoding="utf-8")
        self.assertIn(f"## {nxt}", changelog)
        self.assertIn("OK", r.orch("skills", "check"))
        self.assertIn(
            f"has no changes since {nxt}", r.orch("skills", "release", "review", "--note", "de novo", expect=1)
        )

        skill.write_text(
            skill.read_text(encoding="utf-8").replace(f"version: {nxt}", "version: 2.0.0"), encoding="utf-8"
        )
        self.assertIn("versions change only through orch skills release", r.orch("skills", "check", expect=1))
        skill.write_text(
            skill.read_text(encoding="utf-8").replace("version: 2.0.0", f"version: {nxt}"), encoding="utf-8"
        )

        # A change that touches many skills is released at once: every changed skill, one note, one confirmation.
        for name in ("plan", "tasks"):
            path = r.path / ".claude" / "skills" / name / "SKILL.md"
            path.write_text(path.read_text(encoding="utf-8") + "\n- Uma linha nova.\n", encoding="utf-8")
        self.assertIn("confirm with --yes", r.orch("skills", "release", "--note", "Linha nova.", expect=2))
        self.assertIn(
            "agents do not release skills",
            r.orch("skills", "release", "--note", "x", "--yes", env={"ORCH_AGENT": "1"}, expect=1),
        )
        out = r.orch("skills", "release", "--note", "Linha nova.", "--yes")
        self.assertIn("2 skill(s) changed without a release: plan, tasks", out)
        self.assertIn("2 skill(s) released as patch by Ana Dev", out)
        self.assertIn("OK", r.orch("skills", "check"))
        self.assertIn("already released", r.orch("skills", "release", "--note", "x", "--yes"))

        self.approve_task("60")
        r.orch("scaffold", "60", "analysis")
        analysis = r.task("60") / "plan.md"
        analyze = json.loads((r.path / ".orch" / "skills.lock.json").read_text(encoding="utf-8"))["skills"]["plan"][
            "version"
        ]
        self.assertIn(f"skill_version: {analyze}", analysis.read_text(encoding="utf-8"))
        analysis.write_text(
            analysis.read_text(encoding="utf-8").replace(f"skill_version: {analyze}", "skill_version: 9.9.9"),
            encoding="utf-8",
        )
        self.assertIn("'9.9.9' is not a released version of plan", r.orch("lint", "60"))

        r.orch("index")
        import sqlite3

        db = sqlite3.connect(r.path / ".orch" / "orch.db")
        try:
            rows = db.execute(
                "SELECT version, previous_version, bump, released_by FROM skill_versions "
                "WHERE name = 'review' ORDER BY version"
            ).fetchall()
            self.assertEqual(rows, sorted(kit_history + [(nxt, base, "minor", "Ana Dev")]))
            self.assertEqual(
                db.execute("SELECT current_version, state, releases FROM skills WHERE name = 'review'").fetchone(),
                (nxt, "released", len(kit_history) + 1),
            )
        finally:
            db.close()
        self.assertIn("## Skill versions", r.orch("report", "--no-index"))


class StackFitTest(CliTestCase):
    """Orch Studio defaults serve several stacks: what a repository lacks is left out, and a runner without JUnit
    reports still records results."""

    def test_requires_leaves_out_what_the_repository_lacks_and_exit_code_records_results(self):
        r = self.repo
        cfg = r.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text(encoding="utf-8"))
        data["test_suites"] = {
            "integration": {"run": f'"{sys.executable}" -c "print(\'2 tests passed\')"', "results": "exit_code"},
            "e2e": {"run": "npx playwright test", "requires": ["web/package.json"]},
        }
        data["code_analysis"] = {"tools": {"pmd": {"run": "./mvnw pmd:pmd", "sarif": ["x"], "requires": ["mvnw"]}}}
        cfg.write_text(json.dumps(data), encoding="utf-8")
        doctor = r.orch("doctor", expect=None)
        self.assertIn("test suite 'e2e' (needs web/package.json)", doctor)
        self.assertIn("analyzer 'pmd' (needs mvnw)", doctor)
        self.assertIn("none (the review runs without a code scan)", doctor)

        r.orch("new", "90", "--type", "bug", "--severity", "S3", "--title", "Reabertura")
        r.fill_all(
            "specs/90/bug.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Dado a, quando b, então c.",
                "Casos de teste": "| ID | Critério | Nível | Cenário | Automatizado |\n| --- | --- | --- | --- | --- |\n"
                "| TEST-1 | CRITERION-1 | integration | reabre | sim |",
                "Dúvidas em aberto": "Nenhuma",
            },
        )
        out = r.orch("test-run", "90", "integration", expect=None)
        self.assertIn("1 passed", out)
        run = next((r.task("90") / ".state" / "test-runs").glob("integration-*.json")).read_text(encoding="utf-8")
        self.assertIn('"status": "passed"', run)
        self.assertIn("(exit code)", run)

    def test_a_missing_command_is_a_configuration_error_not_a_reason_to_retry(self):
        from orchstudio.application.use_cases.orchestration import _missing_command

        log = r = self.repo.path / "scan.log"
        log.write_text(
            "--- pmd: ./mvnw pmd:pmd\nexit_code: 127\n\n/bin/sh: ./mvnw: No such file or directory\n", encoding="utf-8"
        )
        self.assertIn("./mvnw: No such file or directory", _missing_command(log))
        log.write_text(
            "FAIL TEST-2 java.io.FileNotFoundException: data.csv (No such file or directory)\n", encoding="utf-8"
        )
        self.assertEqual("", _missing_command(log))


class InitDetectionTest(unittest.TestCase):
    """orch init fills, from the files, what it can tell without an AI."""

    def test_plain_java_repository_gets_stack_map_context_and_suites(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            repo = Repo(tmp)
            root = repo.path
            src = root / "src" / "walletddd"
            src.mkdir(parents=True)
            (src / "WalletTest.java").write_text(
                "package walletddd;\npublic class WalletTest {\n  public static void main(String[] a) {}\n}\n",
                encoding="utf-8",
            )
            (src / "Wallet.java").write_text("package walletddd;\nclass Wallet {}\n", encoding="utf-8")
            kit_orch = lambda: (
                subprocess.run(
                    [sys.executable, str(STUDIO_ROOT / "scripts" / "orch.py"), "init", "--claude", "--no-analysis"],
                    cwd=root,
                    capture_output=True,
                    text=True,
                    env=repo.env,
                    timeout=120,
                ).stdout
            )
            (root / ".orch").mkdir(exist_ok=True)  # a fresh repository: the Orch Studio default config
            shutil.copy(STUDIO_ROOT / ".orch" / "config.json", root / ".orch" / "config.json")
            out = kit_orch()
            detected = next(line for line in out.splitlines() if line.startswith("detected:"))
            self.assertIn("Java", detected)
            agents = (root / "AGENTS.md").read_text(encoding="utf-8")
            self.assertIn("java -cp bin walletddd.WalletTest", agents)
            self.assertIn("`src/walletddd/`", agents)
            self.assertIn("results: exit_code", (root / ".orch" / "context" / "testing.md").read_text(encoding="utf-8"))
            suites = json.loads((root / ".orch" / "config.json").read_text(encoding="utf-8"))["test_suites"]
            self.assertEqual(suites["integration"]["results"], "exit_code")
            # A second init keeps what is already there (the team or the init skill may have edited it).
            (root / ".orch" / "context" / "stack.md").write_text("# Stack\n\nescrito pelo time\n", encoding="utf-8")
            kit_orch()
            self.assertIn("escrito pelo time", (root / ".orch" / "context" / "stack.md").read_text(encoding="utf-8"))
            self.assertIn("- project: EMPTY", repo.orch("agents", "status"))  # the init skill writes it
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
