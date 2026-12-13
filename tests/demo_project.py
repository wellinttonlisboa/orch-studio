"""A demo project for trying the Studio's screens: a card waiting for a decision, one stopped at the Claude usage
limit (blocked, with its live transcript), one in release (validation in homologação), one ready, two sprints.

It runs the real flow with the fake agent of the tests (no Claude, no cost) in a new repository, as the developer
"Ana Dev" with an ORCH_HOME of its own. Usage:

    python3 tests/demo_project.py ~/tmp          # creates ~/tmp/orch-demo; open that folder in the Studio
"""

import datetime as dt
import json
import shutil
import sys
import tempfile
from pathlib import Path

K = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(K / "scripts"))
sys.path.insert(0, str(K / "tests"))
sys.path.insert(0, str(K))
from sprint_fixture import analyzed
from test_cli import FAKE_SUITE, Repo

LIMIT_AGENT = r"""
import json, sys
def out(o): print(json.dumps(o), flush=True)
out({"type": "system", "subtype": "init", "model": "claude-fable-test", "session_id": "s1"})
out({"type": "assistant", "message": {"content": [{"type": "text", "text": "Vou ler o pedido e escrever a especificação."}]}})
out({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Read", "input": {"file_path": "src/app.py"}}]}})
out({"type": "assistant", "message": {"content": [{"type": "text", "text": "You've hit your usage limit · resets 7pm (America/Bahia)"}]}})
out({"type": "result", "subtype": "error", "is_error": True, "result": "You've hit your usage limit · resets 7pm (America/Bahia)"})
sys.exit(1)
"""


def configure(root, **orchestrator):
    cfg = root / ".orch" / "config.json"
    data = json.loads(cfg.read_text(encoding="utf-8"))
    py = f'"{sys.executable}"'
    data["test_suites"] = {
        "unit": {"run": f"{py} unit_suite.py", "reports": ["reports/junit.xml"]},
        "integration": {"run": f"{py} it_suite.py", "reports": ["reports/it.xml"]},
    }
    data["code_analysis"] = {"tools": {"pmd": {"run": f"{py} fake_sarif_tool.py", "sarif": ["target/pmd.sarif.json"]}}}
    data["orchestrator"] = {
        "agent": {"command": [sys.executable, "fake_agent.py"], "timeout": 60},
        "backoff_seconds": [0],
        **orchestrator,
    }
    cfg.write_text(json.dumps(data), encoding="utf-8")


def sprints(root):
    t = dt.date.today()
    s = lambda i, a, b: {
        "id": i,
        "name": f"Sprint {i}",
        "start": (t + dt.timedelta(days=a)).isoformat(),
        "end": (t + dt.timedelta(days=b)).isoformat(),
        "created_by": "ana@example.com",
        "created_at": "",
    }
    (root / ".orch" / "sprints.json").write_text(
        json.dumps({"sprints": [s("1", -10, 4), s("2", 5, 19)]}), encoding="utf-8"
    )


def seed(repo, env):
    r, root = repo, repo.path
    fx = K / "tests" / "fixtures"
    shutil.copy(fx / "fake_agent.py", root / "fake_agent.py")
    shutil.copy(fx / "fake_sarif_tool.py", root / "fake_sarif_tool.py")
    (root / "limit_agent.py").write_text(LIMIT_AGENT, encoding="utf-8")
    (root / "unit_suite.py").write_text(FAKE_SUITE.format(cases=["TEST-1"], failing=[]), encoding="utf-8")
    (root / "it_suite.py").write_text(
        FAKE_SUITE.format(cases=["TEST-2"], failing=[]).replace("reports/junit.xml", "reports/it.xml"), encoding="utf-8"
    )
    (root / ".gitignore").write_text(
        "agent.log\nreports/\ntarget/\n.orch/orch.db\n.orch/cache/\n__pycache__/\n", encoding="utf-8"
    )
    sprints(root)
    configure(root)
    r.commit("orch-files")
    o = lambda *a, **k: r.orch(*a, env={**env, **k.pop("env", {})}, **k)
    # 33 · release: the whole flow up to the developer's validation in homologação
    o("new", "33", "--type", "feature", "--title", "Pagamento por Pix")
    o("run", "33")
    o("approve", "33", "spec")
    o("run", "33")
    o("approve", "33", "plan")
    o("run", "33")
    o("approve", "33", "PROMPT-1")
    o("run", "33")
    o("commit", "33", "--yes")
    o("run", "33")
    o("approve", "33", "review")
    o("run", "33")
    o("approve", "33", "test-report")
    o("run", "33")
    o("verdict", "33", "approved", "--reason", "tudo coberto")
    o("approve", "33", "signoff")
    o("run", "33")
    o("deploy", "33", "--env", "homolog", "--version", "v1.3.0-rc.1")
    o("run", "33")
    # 31 · waiting for the developer: the spec to approve
    o("new", "31", "--type", "feature", "--title", "Somar dois números")
    o("run", "31")
    # 32 · stopped at the Claude usage limit (one attempt): blocked, with the live transcript
    o("new", "32", "--type", "bug", "--title", "Exportar relatório em CSV")
    configure(root, max_attempts=1, agent={"command": [sys.executable, "limit_agent.py"], "timeout": 30})
    o("run", "32", expect=1)
    configure(root)
    # 34 · a card of the next sprint
    o("new", "34", "--type", "hotfix", "--title", "Corrigir arredondamento")
    for c in ("31", "32", "33", "34"):
        try:
            print(c, json.loads(o("gate", c, "--json")).get("gate"))
        except Exception as e:
            print(c, "gate?", e)


def main(argv: list[str]) -> int:
    base = Path(argv[1]).expanduser() if len(argv) > 1 else Path(tempfile.mkdtemp())
    if (base / "orch-demo").exists():
        print(f"{base / 'orch-demo'} already exists: remove it or choose another folder")
        return 1
    base.mkdir(parents=True, exist_ok=True)
    repo = Repo(base, "orch-demo")
    analyzed(repo.path)
    (repo.path / "src").mkdir(exist_ok=True)
    (repo.path / "src" / "app.py").write_text("print(1)\n")
    repo.git("add", "-A")
    repo.git("commit", "-qm", "init")
    seed(repo, {})
    print(f"\nDemo project: {repo.path}\nOpen this folder in the Studio (Projects > New project > open a folder).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
