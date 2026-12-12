---
name: signoff
description: "Emite o parecer de finalização em sessão nova: gera a matriz com orch trace, confere cobertura de cada CRITERION, review, desvios e defeitos e dá o veredito."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
context: fork
agent: orch-auditor
background: false
metadata:
  version: 1.5.2
---

# signoff

## Passos

1. `orch trace <card>` e leia as lacunas.
2. Confira: todo CRITERION com TEST aprovado; FINDING blocker e major fechados; DEVIATION justificados; DEFECT tratados.
3. Verifique a análise estática do review (quality gate aprovado ou exceção justificada).
4. Proponha o veredito em `verdict` e na seção Veredito: `approved`, `approved_with_reservations` (com as ressalvas) ou `rejected` (com o que falta). É uma proposta: o desenvolvedor escolhe o veredito no chat (`Veredito de <card>?`) e o motor registra com `orch verdict`. Depois de escrito, você não muda o `verdict`.
5. Registre lições para a retro.

## Regras

- Sessão nova. Parecer favorável sem evidência é falha.

## Trilha small

Na trilha `small`, com todos os casos automatizados, o motor escreve este documento a partir das evidências
(`skill: engine`) e esta skill não roda. Se o desenvolvedor devolver o documento, esta skill roda normalmente.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill signoff --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
