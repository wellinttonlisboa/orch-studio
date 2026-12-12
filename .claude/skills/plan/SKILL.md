---
name: plan
description: "Faz a análise técnica de uma feature aprovada lendo o código real: decisões DECISION-n ligadas aos CRITERION-n, impactos, riscos e decisões duráveis marcadas [ADR]."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 2.3.2
---

# plan
Produz o `plan.md (parte Análise técnica)` (pula quando o spec.md traz `analysis: skip` com motivo).

## Passos

1. Leia os módulos afetados antes de decidir; cite arquivos e classes. Leia também os ADRs aceitos (índice em `.claude/rules/adr-index.md`, texto em `docs/adr/`) e as regras de `.claude/rules/`: siga-os e não proponha o que um ADR já rejeitou.
2. Para cada decisão: `- **DECISION-n** (CRITERION-x) decisão, alternativa descartada e por quê`.
3. Confira cada princípio de `.orch/context/principles.md` na seção "Conferência dos princípios": `- PRINCIPLE-n: ok`, ou `- PRINCIPLE-n: exceção, motivo -> QUESTION-n` quando a solução precisa contrariar um (só o desenvolvedor aceita a exceção).
4. Responda o checklist: dados e migração, contrato de API, segurança e permissões (Keycloak), desempenho, observabilidade, feature flag, rollback.
5. Marque `[ADR]` nas decisões que valem além deste card e avalie o grau de necessidade de um ADR:
   - **high**: difícil ou cara de reverter, ou com trade-off real (desempenho x simplicidade, custo x latência);
   - **medium**: gerou dúvida ou pode gerar no futuro, ou muda uma convenção do projeto;
   - nenhum: escolha trivial, local ao card ou óbvia pela linguagem; fica só no plan.md.
   Para **high** e **medium**, proponha o ADR (o desenvolvedor aceita ou descarta no Orch Studio):
   `orch knowledge propose --kind adr --need high|medium --source "<card> DECISION-n" --title "..." --reason "..." --file <arquivo>`,
   com `## Contexto`, `## Decisão`, `## Alternativas consideradas` e `## Consequências`. Se a decisão muda um ADR aceito,
   passe `--supersedes ADR-n` e diga no Contexto o que mudou. Escreva o arquivo antes em `.orch/cache/`.
6. Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Regras

- Toda decisão referencia pelo menos um CRITERION.
- Nunca escreva em `docs/adr/` nem em `.claude/rules/`: só proponha.
- Não escreva código nem plano de tasks; isso é da skill tasks.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill plan --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
