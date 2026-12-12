---
name: release
description: "Registra em release.md o caminho até produção: deploy em homologação, validação do dev por critério, deploy em produção, flag, observação e rollback."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 1.4.2
---

# release

Não há QA separado: o dev que implementou publica em homologação, valida cada critério lá e só então publica em
produção. O desenvolvedor registra cada passo (`orch deploy`, `orch validate`); esta skill roda depois do deploy em produção
e só transcreve o que está registrado. Rode `orch rollout <card>` para ver o registro.

## Passos

1. **Homologação:** copie de `orch rollout <card>` a versão e a data do deploy em homologação para
   `homolog_version` e `homolog_deployed_at` e para a seção Homologação.
2. **Validação do dev:** uma linha por item da tabela (cada CRITERION-n e REGRESSION), com situação, evidência e
   quem validou, como está no registro. Preencha `validated_by`. Não invente evidência nem reescreva a nota.
3. **Produção:** `environment: production`, `version_tag`, `deployed_at`, a flag e quanto foi liberado.
4. Durante a janela de observação, acompanhe erros, latência e métricas de negócio.
5. Feche com `observed_until` e `rollback: yes|no`; houve rollback, descreva o motivo.
6. O que só o desenvolvedor sabe e não está no registro (fim da observação, flag) vira dúvida na seção "Dúvidas em
   aberto", no formato `- **QUESTION-n** [open] pergunta`, com até 4 `  - opção: ...`. Nunca escreva dúvida em
   outra seção. Depois que o desenvolvedor responder, preencha o frontmatter com as respostas.

## Nunca

- Não rode `orch deploy` nem `orch validate`: só o desenvolvedor publica e valida (os hooks recusam).

## Perguntar antes de escrever

Com dúvida aberta, escreva só as dúvidas e termine. Depois das respostas, preencha tudo de uma vez. Respeite o limite
de palavras da trilha.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill release --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
