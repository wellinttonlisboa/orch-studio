"""orch test-run against a real application: the suite brings an HTTP API up, runs scenarios over the network,
reads the JUnit report, fills the test report and tears the API down."""

import json
import shutil
import socket
import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path

from tests.test_cli import FAKE_SUITE, STUDIO_ROOT, CliTestCase

sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.domain.testing import ExecutedTest, aggregate, case_ids_in_test_name
from orchstudio.infrastructure.markdown import parse, upsert_table_rows
from orchstudio.infrastructure.testing import JUnitXmlReader

FIXTURES = Path(__file__).parent / "fixtures"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def answering(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=1):
            return True
    except OSError:
        return False


class TestLinkingTest(unittest.TestCase):
    def test_case_ids_are_read_from_test_names(self):
        self.assertEqual(case_ids_in_test_name("TEST-3 blocks"), ["TEST-3"])
        self.assertEqual(case_ids_in_test_name("test_3_blocks_and_TEST_12"), ["TEST-3", "TEST-12"])
        self.assertEqual(case_ids_in_test_name("ATEST-3 STEST4"), [])
        self.assertEqual(case_ids_in_test_name("TEST3BlocksPayment()"), ["TEST-3"])
        self.assertEqual(case_ids_in_test_name("test3BlocksPayment() LATEST-2"), [])

    def test_aggregate_fails_a_case_when_any_scenario_fails(self):
        tests = [
            ExecutedTest("TEST-1 a", "X", "passed"),
            ExecutedTest("TEST-1 b", "X", "failed"),
            ExecutedTest("TEST-2 a", "X", "skipped"),
            ExecutedTest("other", "X", "passed"),
        ]
        results, unlinked = aggregate(tests)
        self.assertEqual(results, {"TEST-1": "failed", "TEST-2": "skipped"})
        self.assertEqual(unlinked, 1)

    def test_junit_reader_ignores_stale_reports(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            (tmp / "r.xml").write_text(
                '<testsuite><testcase name="TEST-1 x" classname="A" time="1.5"/>'
                '<testcase name="TEST-2 y" classname="A"><error message="boom"/></testcase>'
                '<testcase name="TEST-3 z" classname="A"><skipped/></testcase></testsuite>'
            )
            reader = JUnitXmlReader()
            tests = reader.read(["*.xml"], tmp, newer_than=0)
            self.assertEqual(
                [(t.name, t.status) for t in tests],
                [("TEST-1 x", "passed"), ("TEST-2 y", "failed"), ("TEST-3 z", "skipped")],
            )
            self.assertEqual(tests[1].message, "boom")
            self.assertEqual(reader.read(["*.xml"], tmp, newer_than=reader.mark() + 10), [])
        finally:
            shutil.rmtree(tmp)

    def test_upsert_keeps_the_defect_cell(self):
        text = (
            "# r\n\n## Resultados\n| Caso | Resultado | Defeito | Evidência |\n| --- | --- | --- | --- |\n"
            "| TEST-1 | failed | DEFECT-1 | a |\n\n## Defeitos\n- **DEFECT-1** (TEST-1) x\n"
        )
        out = upsert_table_rows(
            text,
            "Resultados",
            {"TEST-1": ["TEST-1", "passed", "-", "b"], "TEST-2": ["TEST-2", "passed", "-", "b"]},
            ["Caso", "Resultado", "Defeito", "Evidência"],
            keep=(2,),
        )
        self.assertIn("| TEST-1 | passed | DEFECT-1 | b |", out)
        self.assertIn("| TEST-2 | passed | - | b |\n\n## Defeitos", out)
        self.assertEqual(parse(out).section("Defeitos"), ["- **DEFECT-1** (TEST-1) x"])


class ShellRunnerTest(unittest.TestCase):
    def test_background_process_does_not_block_and_timeout_kills(self):
        import time

        from orchstudio.infrastructure.testing import SubprocessShellRunner

        runner, tmp = SubprocessShellRunner(), Path(tempfile.mkdtemp())
        try:
            started = time.monotonic()
            result = runner.run("sleep 3 & echo started", tmp, timeout=10)
            self.assertEqual((result.exit_code, result.stdout.strip()), (0, "started"))
            self.assertLess(time.monotonic() - started, 5)
            self.assertEqual(runner.run("sleep 20", tmp, timeout=1).exit_code, 124)
        finally:
            shutil.rmtree(tmp)


class RealApplicationTest(CliTestCase):
    """Brings a real HTTP API up as a separate process, like docker compose would bring the Spring Boot app."""

    def setUp(self):
        super().setUp()
        r = self.repo
        for name in ("limit_app.py", "limit_scenarios.py"):
            shutil.copy(FIXTURES / name, r.path / name)
        (r.path / "unit_suite.py").write_text(FAKE_SUITE.format(cases=["TEST-4"], failing=[]), encoding="utf-8")
        self.port = free_port()
        self.health = f"http://127.0.0.1:{self.port}/actuator/health"
        py = f'"{sys.executable}"'
        self.configure(
            {
                "unit": {"run": f"{py} unit_suite.py", "reports": ["reports/junit.xml"]},
                "integration": {
                    "up": f"nohup {py} limit_app.py {self.port} > app.log 2>&1 & echo $! > app.pid",
                    "health": self.health,
                    "health_timeout": 20,
                    "run": f"{py} limit_scenarios.py",
                    "reports": ["reports/it.xml"],
                    "env": {"API_URL": f"http://127.0.0.1:{self.port}"},
                    "logs": "cat app.log",
                    "down": "kill $(cat app.pid) && rm app.pid && echo down > down.txt",
                },
                "broken": {
                    "up": "echo password=Sup3rSecret123",
                    "health": f"http://127.0.0.1:{free_port()}/",
                    "health_timeout": 1,
                    "run": "echo never",
                    "reports": ["reports/none.xml"],
                    "down": "echo down > down.txt",
                },
            }
        )
        self.prepare_task("77")

    def configure(self, suites):
        cfg = self.repo.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text(encoding="utf-8"))
        data["test_suites"] = suites
        cfg.write_text(json.dumps(data), encoding="utf-8")

    def set_expected(self, overrides):
        suites = json.loads((self.repo.path / ".orch" / "config.json").read_text(encoding="utf-8"))["test_suites"]
        suites["integration"]["env"]["EXPECTED_OVERRIDES"] = json.dumps(overrides)
        self.configure(suites)

    def prepare_task(self, card):
        r = self.repo
        r.orch("new", card, "--type", "feature", "--title", "Limite de pagamento")
        r.fill_all(
            f"specs/{card}/feature.md",
            {
                "Critérios de aceite": "- **CRITERION-1** Pagamento acima do limite é bloqueado.\n"
                "- **CRITERION-2** Só usuário autenticado paga.",
                "Dúvidas em aberto": "Nenhuma",
            },
        )
        r.orch("approve", card, "feature")
        for artifact in ("analysis", "test-design", "tasks"):
            r.orch("scaffold", card, artifact)
        r.fill_all(
            f"specs/{card}/analysis.md",
            {"Decisões": "- **DECISION-1** (CRITERION-1, CRITERION-2) Regra no serviço, token no gateway."},
        )
        r.fill_all(
            f"specs/{card}/test-design.md",
            {
                "Casos de teste": "\n".join(
                    [
                        "| ID | Critério | Nível | Cenário | Automatizado |",
                        "| --- | --- | --- | --- | --- |",
                        "| TEST-1 | CRITERION-1 | integration | Dado valor no limite, quando paga, então 201 | sim |",
                        "| TEST-2 | CRITERION-1 | integration | Dado valor acima do limite, quando paga, então 422 | sim |",
                        "| TEST-3 | CRITERION-2 | integration | Dado sem token, quando paga, então 401 | sim |",
                        "| TEST-4 | CRITERION-1 | unit | Regra de limite no serviço | sim |",
                        "| TEST-5 | CRITERION-2 | manual | Mensagem de sessão expirada na tela | não |",
                    ]
                )
            },
        )
        r.fill_all(
            f"specs/{card}/tasks.md",
            {
                "Tasks": "| TASK-1 | Limite e autenticação | - | PaymentService | CRITERION-1 CRITERION-2 | TEST-1 TEST-2 TEST-3 TEST-4 | pending |",
                "Desvios": "Nenhum",
            },
        )
        r.orch("approve", card, "plan")
        self.build_step(card)
        r.orch("scaffold", card, "review")
        r.fill_all(f"specs/{card}/review.md", {"Achados": "Nenhum"})
        r.orch("approve", card, "review")
        r.orch("scaffold", card, "test-report")
        r.fill_all(
            f"specs/{card}/test-report.md",
            {"Resultados": "| TEST-5 | passed | - | roteiro manual |", "Defeitos": "Nenhum"},
        )

    def report(self):
        return (self.repo.task("77") / "test-report.md").read_text(encoding="utf-8")

    def test_suite_brings_the_api_up_runs_real_scenarios_and_tears_it_down(self):
        r = self.repo
        self.assertIn("no test run reported it", r.orch("approve", "77", "test-report", expect=1))
        out = r.orch("test-run", "77", "unit")
        self.assertIn("TEST-1 is automated in the test plan but no test of this suite reported it", out)
        out = r.orch("test-run", "77", "integration")
        self.assertIn("6 test(s), 6 passed, 0 failed", out)
        self.assertIn("1 test(s) without a TC id", out)
        self.assertFalse(answering(self.health), "the API must be down after the run")
        self.assertFalse((r.path / "app.pid").exists())
        report = self.report()
        for case in ("TEST-1", "TEST-2", "TEST-3", "TEST-4"):
            self.assertRegex(
                report, rf"\| {case} \| passed \| - \| \.state/test-runs/(unit|integration)-[0-9-]+\.json \|"
            )
        self.assertIn("| TEST-5 | passed | - | roteiro manual |", report)
        runs = sorted((r.task("77") / ".state" / "test-runs").glob("integration-*.json"))
        data = json.loads(runs[-1].read_text(encoding="utf-8"))
        self.assertEqual(data["totals"], {"passed": 6, "failed": 0, "skipped": 0, "total": 6})
        self.assertEqual(data["results"], {"TEST-1": "passed", "TEST-2": "passed", "TEST-3": "passed"})
        r.orch("approve", "77", "test-report")

    def test_failing_scenario_marks_the_case_failed_and_keeps_application_logs(self):
        r = self.repo
        r.orch("test-run", "77", "unit")
        self.set_expected({"TEST-2 amount above the limit is blocked": 999})
        out = r.orch("test-run", "77", "integration", expect=1)
        self.assertIn("TEST-2: failed", out)
        self.assertFalse(answering(self.health))
        self.assertIn("| TEST-2 | failed | - |", self.report())
        evidence = next((r.task("77") / "evidence").glob("test-run-integration-*.log")).read_text(encoding="utf-8")
        self.assertIn("expected 999, got 422", evidence)
        self.assertIn("--- logs: cat app.log", evidence)
        self.assertIn("access", evidence)  # the application log was captured before tearing down
        self.assertIn("TEST-2 failed without a defect", r.orch("approve", "77", "test-report", expect=1))
        self.set_expected({})
        r.orch("test-run", "77", "integration")
        self.assertIn("| TEST-2 | passed | - |", self.report())
        r.orch("approve", "77", "test-report")

    def test_unhealthy_environment_fails_the_run_and_still_tears_down(self):
        r = self.repo
        out = r.orch("test-run", "77", "broken", expect=1)
        self.assertIn("environment NOT healthy", out)
        self.assertTrue((r.path / "down.txt").exists())
        evidence = next((r.task("77") / "evidence").glob("test-run-broken-*.log")).read_text(encoding="utf-8")
        self.assertNotIn("Sup3rSecret123", evidence)
        self.assertNotIn("echo never", evidence)

    def test_metrics_keep_scenarios_and_every_executed_test(self):
        import sqlite3

        r = self.repo
        r.orch("test-run", "77", "unit")
        r.orch("test-run", "77", "integration")
        r.orch("index")
        db = sqlite3.connect(r.path / ".orch" / "orch.db")
        try:
            rows = db.execute(
                "SELECT id, level, scenario, automated, last_run_result, last_run_suite FROM test_cases ORDER BY id"
            ).fetchall()
            self.assertEqual(
                rows[1],
                (
                    "TEST-2",
                    "integration",
                    "Dado valor acima do limite, quando paga, então 422",
                    1,
                    "passed",
                    "integration",
                ),
            )
            self.assertEqual(rows[4][:4], ("TEST-5", "manual", "Mensagem de sessão expirada na tela", 0))
            self.assertEqual(
                db.execute("SELECT suite, total, passed, environment_ok FROM test_runs ORDER BY suite").fetchall(),
                [("integration", 6, 6, 1), ("unit", 1, 1, 1)],
            )
            names = [
                n
                for (n,) in db.execute("SELECT name FROM test_executions WHERE test_case_ids = 'TEST-3' ORDER BY name")
            ]
            self.assertEqual(
                names, ["TEST-3 request with an invalid token is rejected", "TEST-3 request without token is rejected"]
            )
        finally:
            db.close()
        report = r.orch("report", "--no-index")
        self.assertIn("automated: 80%", report)
        self.assertIn("suite integration: 1 run(s), 100% green", report)


if __name__ == "__main__":
    unittest.main()
