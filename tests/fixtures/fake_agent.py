"""A stand-in for the coding agent, used by the orchestrator tests.

It is called exactly like `claude -p` would be: in the repository root, with ORCH_AGENT=1 and the activity in
ORCH_SKILL / ORCH_MODE / ORCH_TASK / ORCH_CARD. It produces the artifacts through the real engine commands.
Switches (environment): FAKE_BAD_ANALYSIS=1 writes an invalid design first (the repair round fixes it);
FAKE_REVIEW_BLOCKER=1 opens a blocker in the first review; FAKE_COST adds a cost to the JSON output;
FAKE_NEEDS_DEVELOPER=<skill> makes that skill end with outcome "blocked" (something only a developer can solve);
FAKE_SIZE=small|medium|large sets the size of the card; FAKE_REVIEW_CONFIG=1 opens a [config] major finding.
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

CARD, SKILL = os.environ["ORCH_CARD"], os.environ["ORCH_SKILL"]
if SKILL == "commit-message":  # the commit box's suggestion: one line of text, nothing written
    print(json.dumps({"type": "result", "result": "ajusta o arquivo de exemplo.", "total_cost_usd": 0.001}))
    sys.exit(0)
MODE, STEP, PROMPT = os.environ.get("ORCH_MODE", ""), os.environ.get("ORCH_TASK", ""), os.environ.get("ORCH_PROMPT", "")
TASK = Path("specs") / CARD

sys.path.insert(0, "scripts")
from orchstudio.infrastructure import compound
from orchstudio.infrastructure.filesystem import FileTaskRepository


class Doc:
    """An artifact by its logical name; a real agent edits its part of plan.md, review.md or release.md."""

    def __init__(self, name):
        self.document, self.titles, self.part = FileTaskRepository._locate(name)
        self.path = TASK / self.document

    def exists(self):
        return self.path.exists() and (
            not self.part or compound.view(self.path.read_text(encoding="utf-8"), self.part, self.titles) is not None
        )

    def read_text(self, encoding="utf-8"):
        text = self.path.read_text(encoding=encoding)
        return compound.view(text, self.part, self.titles) if self.part else text

    def write_text(self, text, encoding="utf-8"):
        if self.part:
            current = self.path.read_text(encoding=encoding) if self.path.exists() else None
            text = compound.merge(current, self.part, text, self.titles)
        self.path.write_text(text, encoding=encoding)


def orch(*args):
    return subprocess.run(
        [sys.executable, "scripts/orch.py", *args], capture_output=True, text=True, stdin=subprocess.DEVNULL
    ).stdout


def fill(path: Path, overrides: dict, only_empty: bool = False, **frontmatter):
    text = path.read_text(encoding="utf-8")
    for heading in re.findall(r"^## (.+)$", text, re.M):
        pattern = rf"(## {re.escape(heading)}\n)(<!--.*?-->\n)?(.*?)(?=\n## |\Z)"
        match = re.search(pattern, text, re.S)
        if only_empty and match and match.group(3).strip():
            continue
        content = overrides.get(heading, "Nenhuma" if heading == "Dúvidas em aberto" else "ok")
        text = re.sub(pattern, lambda m: m.group(1) + content + "\n", text, count=1, flags=re.S)
    for key, value in frontmatter.items():
        text = re.sub(rf"^{key}:.*$", f"{key}: {value}", text, count=1, flags=re.M)
    path.write_text(text, encoding="utf-8")


def git(*args):
    subprocess.run(["git", *args], capture_output=True, check=False)


with open("agent.log", "a", encoding="utf-8") as log:
    log.write(
        json.dumps(
            {"skill": SKILL, "mode": MODE, "step": STEP, "prompt": PROMPT, "model": os.environ.get("ORCH_MODEL", "")},
            ensure_ascii=False,
        )
        + "\n"
    )

if os.environ.get("FAKE_NEEDS_DEVELOPER") == SKILL:
    orch(
        "event",
        CARD,
        "--skill",
        SKILL,
        "--phase",
        "end",
        "--outcome",
        "blocked",
        "--note",
        "FINDING-1: the quality gate needs a developer to fix .orch/config.json",
    )
    print(json.dumps({"result": "blocked", "total_cost_usd": 0.01}))
    sys.exit(0)

if SKILL == "specify":
    fill(
        Doc("feature.md"),
        {
            "Critérios de aceite": "- **CRITERION-1** Dado limite, quando excede, então bloqueia.",
            "Dúvidas em aberto": "Nenhuma",
        },
        **({"size": os.environ["FAKE_SIZE"], "size_reason": "um serviço"} if os.environ.get("FAKE_SIZE") else {}),
    )
elif SKILL == "checklist":
    fill(
        Doc("feature.md") if Doc("feature.md").exists() else Doc("bug.md"),
        {"Checklist do requisito": "### Segurança: n/a (sem dado sensível)"},
        only_empty=True,
    )
elif SKILL == "plan":
    orch("scaffold", CARD, "analysis", "--force")
    bad = os.environ.get("FAKE_BAD_ANALYSIS") == "1" and "lint reprovou" not in PROMPT
    fill(
        Doc("analysis.md"),
        {"Decisões": f"- **DECISION-1** ({'CRITERION-9' if bad else 'CRITERION-1'}) Validar no serviço. [ADR]"},
    )
elif SKILL == "test-design":
    orch("scaffold", CARD, "test-design", "--force")
    fill(
        Doc("test-design.md"),
        {
            "Casos de teste": "| TEST-1 | CRITERION-1 | unit | regra | sim |\n"
            "| TEST-2 | CRITERION-1 | integration | API bloqueia | sim |"
        },
    )
elif SKILL == "tasks":
    orch("scaffold", CARD, "tasks", "--force")
    fill(
        Doc("tasks.md"),
        {"Tasks": "| TASK-1 | Validar | - | Svc | CRITERION-1 | TEST-1 TEST-2 | pending |", "Desvios": "Nenhum"},
    )
elif SKILL == "prompt":
    orch("scaffold", CARD, "prompt", "--task", STEP, "--slug", STEP.lower())
    for path in (TASK / "prompts").glob("PROMPT-*.md"):
        fill(path, {}, only_empty=True)
elif SKILL == "analyze":
    for path in (TASK / "prompts").glob("PROMPT-*.md"):
        fill(path, {}, analyze_rounds=1)
elif SKILL == "implement" and STEP:
    orch("verify", CARD, STEP, "--", sys.executable, "-c", "print('tests ok')")
    plan = Doc("tasks.md")
    plan.write_text(
        re.sub(rf"(\| {STEP} \|.*\| )pending( \|)", r"\1done\2", plan.read_text(encoding="utf-8")), encoding="utf-8"
    )
    Path(f"code-{STEP}.txt").write_text("code")  # left uncommitted: a developer commits it (orch commit)
elif SKILL == "session":
    Path("session-change.txt").write_text(PROMPT[-80:])
    print(
        json.dumps(
            {"type": "assistant", "message": {"content": [{"type": "text", "text": "Ajustei session-change.txt."}]}}
        )
    )
elif SKILL == "implement" and MODE == "fix-review":
    Path("fixed.flag").write_text("fixed")
elif SKILL == "converge":
    fill(Doc("tasks.md"), {"Convergência": "- 2026-12-09 rodada 1: convergiu"}, only_empty=True)
elif SKILL == "review":
    if not (Doc("review.md")).exists():
        orch("scaffold", CARD, "review")
    blocker = os.environ.get("FAKE_REVIEW_BLOCKER") == "1"
    state = "[fixed]" if Path("fixed.flag").exists() else "[open]"
    finding = f"- **FINDING-1** [blocker] {state} (TASK-1) Falta validar o limite." if blocker else "Nenhum"
    if os.environ.get("FAKE_REVIEW_CONFIG") == "1":
        finding = "- **FINDING-1** [major] [open] [config] O quality gate pede ./mvnw, que não existe no repositório."
    fill(Doc("review.md"), {"Achados": finding})
elif SKILL == "test-report":
    fill(Doc("test-report.md"), {"Defeitos": "Nenhum", "Pendências": "Nenhuma"}, only_empty=True)
elif SKILL == "signoff":
    orch("scaffold", CARD, "signoff", "--force")
    fill(Doc("signoff.md"), {}, verdict="approved")
elif SKILL == "release":
    orch("scaffold", CARD, "release", "--force")
    fill(
        Doc("release.md"),
        {},
        homolog_version="v1.0.0-rc.1",
        homolog_deployed_at="2026-11-19T10:00:00-03:00",
        validated_by="Ana Dev",
        environment="production",
        version_tag="v1.0.0",
        deployed_at="2026-11-20T10:00:00-03:00",
        observed_until="2026-11-21T10:00:00-03:00",
        rollback="no",
    )

COST = float(os.environ.get("FAKE_COST", "0.01"))
MODEL = os.environ.get("ORCH_MODEL") or "default"
# Like Claude Code: the chosen model does the work, a small one helps on the side.
print(
    json.dumps(
        {
            "type": "result",
            "is_error": False,
            "result": f"{SKILL} done",
            "total_cost_usd": COST,
            "session_id": f"fake-{CARD}",
            "usage": {"input_tokens": 1000, "output_tokens": 200, "cache_read_input_tokens": 5000},
            "modelUsage": {
                f"claude-{MODEL}-test": {
                    "costUSD": COST * 0.9,
                    "inputTokens": 900,
                    "outputTokens": 190,
                    "cacheReadInputTokens": 5000,
                },
                "claude-haiku-test": {"costUSD": COST * 0.1, "inputTokens": 100, "outputTokens": 10},
            },
        }
    )
)
