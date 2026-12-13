"""Project knowledge: ADRs, rules and memories in the files Claude Code reads; the agent only proposes."""

import sys
import tempfile
import unittest
from pathlib import Path

STUDIO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(STUDIO_ROOT / "scripts"))

from orchstudio.application.errors import FlowError
from orchstudio.domain.guardrails import engine_file
from orchstudio.infrastructure.knowledge import FileKnowledgeBase


class Clock:
    def now(self):
        return "2026-12-03T19:00:00-03:00"


class KnowledgeBaseTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.kb = FileKnowledgeBase(self.root, Clock())

    def tearDown(self):
        self.tmp.cleanup()

    def test_a_developer_creates_an_adr_a_rule_and_a_memory_where_claude_reads_them(self):
        adr = self.kb.create(
            "adr",
            "Dinheiro em centavos",
            "Valores são long em centavos.",
            source="000003 DECISION-1",
            context="Saldo inicial",
            consequences="Sem double.",
        )
        self.assertEqual(
            ("ADR-1", "accepted", "docs/adr/ADR-0001-dinheiro-em-centavos.md"), (adr.id, adr.status, adr.path)
        )
        index = (self.root / ".claude/rules/adr-index.md").read_text(encoding="utf-8")
        self.assertIn("- **ADR-1** Dinheiro em centavos: Valores são long em centavos.", index)
        self.assertEqual({"DECISION-1": "ADR-1"}, self.kb.adr_of("000003"))

        rule = self.kb.create("rule", "Exceções de configuração", "- Use IllegalArgumentException.", "src/**/*.java")
        text = (self.root / ".claude/rules/excecoes-de-configuracao.md").read_text(encoding="utf-8")
        self.assertTrue(text.startswith("---\npaths: src/**/*.java\n"))
        self.assertEqual(("excecoes-de-configuracao", "src/**/*.java"), (rule.id, rule.paths))

        self.kb.create("memory", "O módulo src/wallet/ é legado: não mexa.", "")
        self.kb.create("memory", "Rode os testes com java WalletTest.", "")
        self.assertEqual(["MEMORY-1", "MEMORY-2"], [m.id for m in self.kb.memories()])
        self.assertEqual(["excecoes-de-configuracao"], [r.id for r in self.kb.rules()])  # own files are not rules

        self.kb.remove("memory", "MEMORY-1")
        self.assertEqual(["MEMORY-2"], [m.id for m in self.kb.memories()])
        self.kb.set_status("ADR-1", "superseded")
        self.assertIn("Nenhum ADR aceito", (self.root / ".claude/rules/adr-index.md").read_text(encoding="utf-8"))
        with self.assertRaises(FlowError):
            self.kb.remove("adr", "ADR-1")

    def test_the_agent_proposes_and_a_developer_accepts_or_discards(self):
        adr = self.kb.propose(
            "adr",
            "Casos de uso montados em Config",
            "## Contexto\nc\n\n## Decisão\nd\n\n## Consequências\nx",
            reason="OpenWalletUseCaseConfig.java:12",
        )
        rule = self.kb.propose(
            "rule", "Testes no WalletTest", "- Todo caso novo entra no WalletTest.", paths="src/**/*Test.java"
        )
        self.assertEqual(2, len(self.kb.proposals()))
        accepted = self.kb.accept(adr.id, "Ana")
        self.assertEqual("ADR-1", accepted.id)
        self.assertIn("## Decisão\nd\n", (self.root / accepted.path).read_text(encoding="utf-8"))
        self.kb.discard(rule.id)
        self.assertEqual([], self.kb.proposals())
        self.assertEqual([], self.kb.rules())
        self.assertTrue(any((self.root / ".orch/knowledge/archive/discarded").iterdir()))

    def test_a_new_adr_supersedes_an_old_one_and_rejected_paths_stay_visible(self):
        old = self.kb.create("adr", "Fila síncrona", "Chamadas diretas.")
        new = self.kb.create(
            "adr", "Fila assíncrona", "Eventos numa fila.", alternatives="Chamadas diretas: gargalo.", supersedes=old.id
        )
        self.assertEqual("ADR-1", new.extra["supersedes"])
        self.assertIn(
            "## Alternativas consideradas\nChamadas diretas: gargalo.",
            (self.root / new.path).read_text(encoding="utf-8"),
        )
        first = next(a for a in self.kb.adrs() if a.id == "ADR-1")
        self.assertEqual(("superseded", "ADR-2"), (first.status, first.extra["superseded_by"]))
        self.kb.create("adr", "Cache em Redis", "Usar Redis.")
        self.kb.set_status("ADR-3", "rejected")
        index = (self.root / ".claude/rules/adr-index.md").read_text(encoding="utf-8")
        self.assertIn("Substitui ADR-1", index)
        self.assertIn("## Rejeitadas", index)
        self.assertIn("**ADR-3** Cache em Redis", index)

    def test_a_card_proposes_an_adr_by_need_and_the_decision_shows_it(self):
        self.kb.propose(
            "adr",
            "Saldo inicial no domínio",
            "## Contexto\nc\n\n## Decisão\nd",
            need="high",
            source="000003 DECISION-1",
        )
        self.assertEqual({"DECISION-1": "proposed"}, self.kb.adr_of("000003"))
        self.assertEqual("high", self.kb.proposals()[0].extra["need"])
        with self.assertRaises(FlowError):
            self.kb.propose("adr", "x", "y", need="urgent")
        self.kb.accept(self.kb.proposals()[0].id, "Ana")
        self.assertEqual({"DECISION-1": "ADR-1"}, self.kb.adr_of("000003"))

    def test_agents_cannot_write_adrs_or_rules_themselves(self):
        self.assertTrue(engine_file("docs/adr/ADR-0001-x.md"))
        self.assertTrue(engine_file(".claude/rules/x.md"))
        self.assertIsNone(engine_file(".orch/knowledge/proposals/rule/x.md"))


if __name__ == "__main__":
    unittest.main()
