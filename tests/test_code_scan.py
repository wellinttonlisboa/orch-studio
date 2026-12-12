"""orch code-scan: SARIF tools and the SonarQube Web API feed the review with a quality gate and findings."""

import base64
import json
import shutil
import sqlite3
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from tests.test_cli import CliTestCase

FIXTURES = Path(__file__).parent / "fixtures"


class FakeSonar(BaseHTTPRequestHandler):
    seen_auth = []

    def do_GET(self):
        FakeSonar.seen_auth.append(self.headers.get("Authorization"))
        if self.path.startswith("/api/qualitygates/project_status"):
            body = {
                "projectStatus": {
                    "status": "ERROR",
                    "conditions": [
                        {"status": "ERROR", "metricKey": "new_coverage", "actualValue": "62.0", "errorThreshold": "80"},
                        {"status": "OK", "metricKey": "new_duplicated_lines_density", "actualValue": "1.2"},
                    ],
                }
            }
        elif self.path.startswith("/api/issues/search"):
            body = {
                "paging": {"total": 1},
                "issues": [
                    {
                        "rule": "java:S2259",
                        "severity": "CRITICAL",
                        "component": "app:src/main/java/app/Fatura.java",
                        "line": 77,
                        "message": 'A "NullPointerException" could be thrown.',
                    }
                ],
            }
        else:
            self.send_response(404)
            self.end_headers()
            return
        data = json.dumps(body).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


class CodeScanTest(CliTestCase):
    def setUp(self):
        super().setUp()
        shutil.copy(FIXTURES / "fake_sarif_tool.py", self.repo.path / "fake_sarif_tool.py")

    def configure(self, analysis):
        cfg = self.repo.path / ".orch" / "config.json"
        data = json.loads(cfg.read_text(encoding="utf-8"))
        data["code_analysis"] = analysis
        cfg.write_text(json.dumps(data), encoding="utf-8")

    def built(self, card):
        self.approve_task(card)
        self.approve_spec(card)
        self.build_step(card)

    def test_sarif_issue_becomes_finding_blocks_review_and_is_closed_by_the_rescan(self):
        r = self.repo
        self.configure(
            {"tools": {"pmd": {"run": f'"{sys.executable}" fake_sarif_tool.py', "sarif": ["target/pmd.sarif.json"]}}}
        )
        self.built("70")
        r.orch("scaffold", "70", "review")
        r.fill_all("specs/70/review.md", {"Achados": "Nenhum", "Análise estática": ""})
        self.assertIn("no code scan yet", r.orch("approve", "70", "review", expect=1))

        out = r.orch("code-scan", "70", env={"FAKE_SCAN_MAJOR": "1"}, expect=1)
        self.assertIn("0 blocker, 1 major, 1 minor, 0 nit", out)
        self.assertIn("Quality gate: FAILED - 1 major issue(s) (max 0)", out)
        review = (r.task("70") / "review.md").read_text(encoding="utf-8")
        self.assertIn("| major | pmd | AvoidCatchingNPE | src/main/java/app/LimiteService.java:42 |", review)
        self.assertIn(
            "- **FINDING-1** [major] [open] (scan:pmd) src/main/java/app/LimiteService.java:42 AvoidCatchingNPE", review
        )
        self.assertNotIn("\nNenhum\n", review.split("## Achados")[1].split("## ")[0])
        self.assertIn("FINDING-1 (major) is still open", r.orch("approve", "70", "review", expect=1))

        (r.path / "fixed.flag").write_text("fixed")
        out = r.orch("code-scan", "70")
        self.assertIn("0 new FINDING, 1 marked fixed", out)
        self.assertIn("Quality gate: passed", out)
        self.assertIn("[major] [fixed] (scan:pmd)", (r.task("70") / "review.md").read_text(encoding="utf-8"))
        r.orch("approve", "70", "review")

        r.orch("index")
        db = sqlite3.connect(r.path / ".orch" / "orch.db")
        try:
            self.assertEqual(
                [row[0] for row in db.execute("SELECT gate_ok FROM code_scans ORDER BY ran_at, LENGTH(id), id")], [0, 1]
            )
            self.assertEqual(
                db.execute("SELECT COUNT(*) FROM code_issues WHERE rule = 'AvoidCatchingNPE'").fetchone()[0], 1
            )
        finally:
            db.close()
        self.assertIn("## Code quality", r.orch("report", "--no-index"))

    def test_sonarqube_quality_gate_and_issues_from_the_web_api(self):
        r = self.repo
        server = HTTPServer(("127.0.0.1", 0), FakeSonar)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            self.configure({"sonarqube": {"project_key": "app"}})
            self.built("71")
            self.assertIn("missing SONAR_HOST_URL or SONAR_TOKEN", r.orch("code-scan", "71", expect=1))
            env = {
                "SONAR_HOST_URL": f"http://127.0.0.1:{server.server_port}",
                "SONAR_TOKEN": "squ_secret",
                "CI_COMMIT_REF_NAME": "feature/71",
            }
            out = r.orch("code-scan", "71", env=env, expect=1)
            self.assertIn("SonarQube ERROR", out)
            self.assertIn("SonarQube quality gate ERROR: new_coverage 62.0 (limit 80)", out)
            review = (r.task("71") / "review.md").read_text(encoding="utf-8")
            self.assertIn("[major] [open] (scan:sonarqube) src/main/java/app/Fatura.java:77 java:S2259", review)
            self.assertEqual(FakeSonar.seen_auth[-1], "Basic " + base64.b64encode(b"squ_secret:").decode())

            r.fill_all(
                "specs/71/review.md",
                {
                    "Achados": "- **FINDING-1** [major] [fixed] (scan:sonarqube) corrigido.\n"
                    "- **FINDING-2** [minor] [accepted] Quality gate: cobertura de código novo 62%, "
                    "aceito pelo time até o card 80.",
                    "Análise estática": "ok",
                },
            )
            r.orch("approve", "71", "review")
        finally:
            server.shutdown()
            server.server_close()
