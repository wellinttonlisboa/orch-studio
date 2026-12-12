---
name: retro
description: "Melhora o fluxo a partir dos números: lê orch report, avaliações e lições dos pareceres e propõe mudanças nas skills e templates, cada uma como nova versão a ser liberada por um desenvolvedor."
disable-model-invocation: true
argument-hint: "[sprint]"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 1.3.2
---

# retro

## Passos

1. `orch report` e `orch skills history`.
2. Compare versões da mesma skill: aprovação de primeira, devoluções, edição humana, falhas, custo.
3. Leia as lições dos pareceres e os bloqueios do orquestrador.
4. Para cada problema, proponha a mudança na skill ou no template, em um branch, com o motivo e o número que deve melhorar.
5. Sugira o tipo de versão: patch (texto mais claro), minor (task ou regra nova), major (muda entradas ou saídas).

## Regras

- A retro propõe; quem libera a versão é um desenvolvedor: `orch skills release <skill> --bump <tipo> --note "..."`.
- Mudança sem número que a justifique fica como hipótese, não como regra.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill retro --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
