"""Artifacts the engine writes from the evidence, without an agent (small track).

For a small change, a test report and a signoff written by an agent mostly restate what the engine already knows:
the test runs, the findings and their decisions, the plan's deviations and the trace. Here the engine writes them,
in the template's shape, and leaves to the developer what is a developer's: the verdict, chosen at gate 3 among the one the
evidence suggests and the others. A developer who returns the document gets it written by the skill instead.
"""

from __future__ import annotations

import re

from ...domain import card_layout as layout
from ...domain import economics
from ...domain.enums import ArtifactKind as A
from ...domain.enums import Verdict
from ...domain.flows import ARTIFACT_FILES
from ..ports import Clock, TaskRepository
from .tasks import BuildTrace, ScaffoldArtifact

ENGINE_NOTE = "Escrito pelo motor a partir das evidências (trilha small), sem agente."


def replace_section(text: str, heading: str, body: str) -> str:
    pattern = re.compile(rf"(^## {re.escape(heading)}\s*\n)(.*?)(?=^## |\Z)", re.S | re.M)
    if not pattern.search(text):
        return text.rstrip("\n") + f"\n\n## {heading}\n{body}\n"
    return pattern.sub(lambda m: m.group(1) + body.rstrip("\n") + "\n\n", text, count=1)


class WriteEngineReport:
    def __init__(
        self,
        repo: TaskRepository,
        scaffold: ScaffoldArtifact,
        trace: BuildTrace,
        clock: Clock,
        journal=None,
        events=None,
    ):
        self._repo, self._scaffold, self._trace, self._clock = repo, scaffold, trace, clock
        self._journal, self._events = journal, events

    def execute(self, card: str, artifact: str) -> str:
        if artifact == "test-report":
            return self._test_report(card)
        if artifact == "signoff":
            return self._signoff(card)
        raise ValueError(f"the engine does not write {artifact}")

    # ------------------------------------------------------------ test report
    def _test_report(self, card: str) -> str:
        task = self._repo.load(card)
        filename = ARTIFACT_FILES[A.TEST_REPORT]
        if task.doc(A.TEST_REPORT) is None:
            self._scaffold.execute(card, "test-report")
            task = self._repo.load(card)
        runs = task.latest_run_results()
        results = task.results()
        failed = sorted(c for c, (r, _, _) in runs.items() if r == "failed")
        suites = sorted({s for _, s, _ in runs.values()})
        last = max((at for _, _, at in runs.values()), default="")
        passed = sum(r == "passed" for r, _, _ in runs.values())
        text = self._repo.text(card, filename) or ""
        summary = (
            f"Suítes: {', '.join(suites) or '-'}; última execução {last or '-'}. {len(runs)} caso(s) da task "
            f"executado(s), {passed} passaram, {len(failed)} falharam. {ENGINE_NOTE}"
        )
        text = replace_section(text, "Resumo", summary)
        defects, lines = {}, []
        for n, case in enumerate(failed, start=1):
            defect = f"DEFECT-{n}"
            defects[case] = defect
            lines.append(
                f"- **{defect}** ({case}) falhou na execução {runs[case][1]} de {runs[case][2]}; "
                f"o log está em evidence/. Severidade a definir. Situação: aberto."
            )
        text = replace_section(text, "Defeitos", "\n".join(lines) or "Nenhum")
        if failed:  # the failed rows must cite their defect (lint)
            for case, defect in defects.items():
                text = re.sub(
                    rf"^(\|\s*{re.escape(case)}\s*\|\s*failed\s*\|)\s*-\s*\|", rf"\1 {defect} |", text, flags=re.M
                )
        manual = [t for t, s in task.test_case_specs().items() if not s.automated and t not in results]
        pending = [f"- {t}: caso manual, não executado." for t in manual]
        text = replace_section(text, "Pendências", "\n".join(pending) or "Nenhuma")
        text = replace_section(text, "Dúvidas em aberto", "Nenhuma")
        self._repo.write(card, filename, text)
        return filename

    # ---------------------------------------------------------------- signoff
    def _signoff(self, card: str) -> str:
        self._trace.execute(card)  # .state/trace.md, the coverage matrix the signoff points to
        task = self._repo.load(card)
        filename = ARTIFACT_FILES[A.SIGNOFF]
        if task.doc(A.SIGNOFF) is None:
            self._scaffold.execute(card, "signoff")
        verdict, reasons = self._verdict(task)
        text = self._repo.text(card, filename) or ""
        text = re.sub(r"^verdict:.*$", f"verdict: {verdict}", text, count=1, flags=re.M)
        text = re.sub(r"^skill:.*$", "skill: engine", text, count=1, flags=re.M)
        text = replace_section(
            text, "Veredito", f"Proposta: **{verdict}**. " + " ".join(reasons) + f"\n\n{ENGINE_NOTE}"
        )
        text = replace_section(text, "Matriz de cobertura", f"Ver {layout.TRACE} (gerado por orch trace).")
        deviations = task.deviations()
        text = replace_section(
            text, "Desvios", "\n".join(f"- {d}: registrado no PAD; avalie no gate." for d in deviations) or "Nenhum"
        )
        evidence = sorted({f"{layout.TEST_RUNS}/{r.id}.json" for r in task.test_runs})
        text = replace_section(
            text, "Evidências", "\n".join(f"- {e}" for e in evidence) or "Nenhuma execução registrada."
        )
        risks = self._risks(task)
        text = replace_section(text, "Riscos residuais", "\n".join(risks) or "Nenhum")
        text = replace_section(text, "Métricas da task", self._metrics(card))
        text = replace_section(
            text, "Lições aprendidas", "Nenhuma registrada pelo motor; o desenvolvedor pode acrescentar no gate."
        )
        text = replace_section(text, "Dúvidas em aberto", "Nenhuma")
        self._repo.write(card, filename, text)
        return filename

    @staticmethod
    def _verdict(task) -> tuple[str, list[str]]:
        cases, results = task.test_cases(), task.results()
        runs = task.latest_run_results()
        failed = sorted(t for t, (r, _, _) in runs.items() if r == "failed")
        uncovered = [
            ac
            for ac in task.acceptance_criteria()
            if not any(
                ac in c.refs
                and ((results.get(t) and results[t].result == "passed") or runs.get(t, ("",))[0] == "passed")
                for t, c in cases.items()
            )
        ]
        findings = task.findings().values()
        open_blocking = [f.id for f in findings if f.blocking_and_open]
        accepted = [f.id for f in findings if f.status == "accepted"]
        if failed or uncovered or open_blocking:
            reasons = (
                ([f"Casos falhando: {', '.join(failed)}."] if failed else [])
                + ([f"Critérios sem teste passando: {', '.join(uncovered)}."] if uncovered else [])
                + ([f"Achados abertos que impedem: {', '.join(open_blocking)}."] if open_blocking else [])
            )
            return Verdict.REJECTED.value, reasons
        if accepted or task.deviations():
            return Verdict.APPROVED_WITH_RESERVATIONS.value, (
                [f"Achados aceitos sem correção: {', '.join(accepted)}."] if accepted else []
            ) + ([f"Desvios do plano: {', '.join(task.deviations())}."] if task.deviations() else [])
        return Verdict.APPROVED.value, [
            "Todos os critérios têm teste passando, nenhum caso falhou e nenhum achado ficou aberto ou aceito."
        ]

    @staticmethod
    def _risks(task) -> list[str]:
        out = []
        for f in task.findings().values():
            if f.status in ("accepted", "open"):
                line = re.sub(r"^[-*]\s*", "", f.line)[:240]
                out.append(f"- {f.id} ({f.severity or '-'}) {f.status}: {line}")
        for t, s in task.test_case_specs().items():
            if not s.automated:
                out.append(f"- {t} é manual: confirme na validação do dev.")
        return out

    def _metrics(self, card: str) -> str:
        if self._journal is None:
            return "Ver orch report --task " + card
        journal = self._journal.read(card)
        events = self._events.read(card) if self._events else []
        stamps = sorted(str(e.get("ts")) for e in journal + events if e.get("ts"))
        acts = economics.activities(journal, events)
        s = economics.summary(
            acts, economics.waits(journal), events, stamps[0] if stamps else "", stamps[-1] if stamps else ""
        )
        return (
            f"- Custo de IA até aqui: US$ {s['cost']:.2f} em {s['runs']} execuções; retrabalho {s['rework_share']:.0%}.\n"
            f"- Tokens de saída: {s['tokens_out']}.\n- Detalhes: Orch Studio, card {card} (Custos)."
        )
