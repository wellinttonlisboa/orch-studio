---
name: converge
description: "Depois da última task, confere cada CRITERION contra o código e os testes do card e, para o que falta, acrescenta tasks TASK-n ao tasks.md; quando nada falta, registra que o card convergiu e o review começa."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit"
metadata:
  version: 1.1.1
---

# converge
Fecha a implementação antes do review: o que o `spec.md`, o `plan.md` e o `tasks.md` prometem está no código e
nos testes? Não implementa nada; o que falta volta para o implement como task nova.

## Passos

1. Rode `orch trace <card>` e leia a matriz: cada CRITERION com seus TEST-n, TASK-n e commits.
2. Para cada CRITERION, leia o código e os testes que a matriz aponta (e o `git diff` do card) e decida:
   - coberto: há teste que exercita o comportamento e código que o faz passar;
   - lacuna: falta o teste, falta o comportamento, ou o código faz diferente do critério ou de uma DECISION.
3. Confira também os princípios de `.orch/context/principles.md` e as decisões `DECISION-n` do `plan.md`.
4. Para cada lacuna, acrescente uma linha ao fim da tabela de Tasks do `tasks.md`, no formato das outras, com o
   próximo número, `(converge)` no começo do texto, o CRITERION em "Cobre", o TEST em "Testes" e status `pending`:
   `| TASK-n | (converge) <o que falta> | <dependência> | <arquivos> | CRITERION-x | TEST-y | pending |`.
   Uma lacuna por task, do tamanho de um commit. Não mude tasks que já existem.
5. Escreva o resultado na seção "Convergência" do `tasks.md` (crie o título `## Convergência` antes de "Dúvidas em
   aberto" se não houver), uma linha por rodada: `- <data> rodada N: convergiu` ou
   `- <data> rodada N: K lacunas -> TASK-x, TASK-y`.
6. Lacuna que depende de decisão humana (o critério é ambíguo, contradiz uma DECISION) vira dúvida em
   "Dúvidas em aberto" em vez de task.

## Regras

- Não implemente nem edite código e testes: só o `tasks.md`.
- Não invente escopo: só o que os artefatos aprovados prometem. Melhoria fora do card vai para "Dúvidas em aberto".
- Com tasks novas, o motor volta ao implement (e aos prompts, quando a trilha usa); sem lacuna, segue para o review.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill converge --phase start|end`.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
