---
name: analyze
description: "Lê todos os prompts juntos, responde as perguntas que artefatos e código já respondem, aponta lacunas e conflitos e leva ao desenvolvedor só o que precisa de decisão humana."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
context: fork
agent: orch-analyst
background: false
metadata:
  version: 1.6.3
---

# analyze
## Passos

1. Leia prompts, plano, análise e plano de testes juntos.
2. Para cada dúvida: se os artefatos ou o código já respondem, registre em "Perguntas e respostas" como `- Pergunta? Resposta (fonte: arquivo, DECISION-n, CRITERION-n)`. O que precisa de decisão humana fica em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 `  - opção: ...`. Nunca escreva `- resposta:` nem `[answered]`: só o desenvolvedor responde.
3. Procure conflitos entre prompts (mesmo arquivo, ordem, contrato) e testes que nenhum prompt faz passar.
4. Confira os prompts contra `.orch/context/principles.md`: um prompt que pede algo contrário a um princípio vira dúvida.
5. Some 1 em `analyze_rounds` no frontmatter de cada prompt revisado.

## Regras

- Não reescreva o prompt inteiro; corrija o que estiver errado e registre a resposta.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill analyze --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
