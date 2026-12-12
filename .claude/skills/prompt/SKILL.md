---
name: prompt
description: "Gera um prompt autocontido por task do plano (PROMPT-n): objetivo, contexto mínimo, tarefa, testes a fazer passar, restrições, critério de pronto e comando de verificação."
disable-model-invocation: true
argument-hint: "<card> [--task TASK-n]"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 1.5.2
---

# prompt

## Passos

1. `orch scaffold <card> prompt --task TASK-n --slug <nome>`.
2. Contexto mínimo: só os arquivos, decisões (DECISION) e critérios (CRITERION) da task.
3. Testes a fazer passar: os TEST da task, com o nome exato.
4. Restrições: o que não mudar, padrões do repositório, limites de escopo.
5. Como verificar: o comando exato para `orch verify <card> TASK-n -- <comando>`.

## Regras

- Um prompt deve ser executável por quem não leu a conversa.
- Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill prompt --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
