---
name: tasks
description: "Escreve o plano de ação de desenvolvimento (tasks.md): tasks TASK-n do tamanho de um commit, com dependências, CRITERION e TEST de cada task, estratégia de entrega, flag e rollback."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 2.2.2
---

# tasks

## Passos

1. Quebre o trabalho em tasks de um commit: `| TASK-n | título | depende de | módulos | CRITERION-x | TEST-y | pending |`.
2. Todo CRITERION é coberto por alguma task; todo TEST automatizado é escrito por alguma task.
3. Ordem: testes antes do código na mesma task; migração antes de quem usa o dado.
4. Estratégia de entrega: feature flag, migração reversível, plano de rollback, janela de observação.
5. Desvios durante o implement entram como `- **DEVIATION-n** (TASK-x) o que mudou e por quê`.
6. Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Trilha

- `small`: não há prompts. Cada task precisa ser executável só com o plano: arquivos, o que mudar e o comando de
  verificação na própria linha ou logo abaixo dela.
- Respeite o limite de palavras da trilha. Cite CRITERION-n e TEST-n em vez de repetir o texto deles.

## Regras

- Task sem CRITERION é escopo extra e precisa de motivo.
- Nada de task "ajustes finais": cada task tem verificação objetiva.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill tasks --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
