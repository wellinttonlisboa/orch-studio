---
name: triage
description: "Diagnostica bug ou incidente e escreve spec.md: reprodução, impacto, severidade S1-S4, causa raiz e o TEST-1 que reproduz o defeito. No modo postmortem, documenta o incidente depois do hotfix."
disable-model-invocation: true
argument-hint: "<card> [--mode postmortem]"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write Bash(git add *) Bash(git commit *) Bash(./mvnw *) Bash(mvn *) Bash(./gradlew *) Bash(npm *) Bash(npx *) Bash(java *) Bash(javac *) Bash(gradle *) Bash(node *) Bash(python *) Bash(python3 *) Bash(pytest *) Bash(go *) Bash(dotnet *) Bash(make *)"
metadata:
  version: 1.8.2
---

# triage

## Modo diagnóstico (spec.md)

1. Se existir `specs/<card>/source/`, leia tudo antes: `source/card.md` é o relato que o desenvolvedor escreveu ao criar o card e `source/attachments/` tem os anexos dele (prints, logs, exemplos). Reproduza o defeito e escreva os passos exatos.
2. Meça o impacto (quem, quantos, desde quando) e defina a severidade (se `severity` já veio preenchida pelo desenvolvedor, mantenha; se o impacto indica outra, pergunte em Dúvidas): S1 produção parada ou dado em risco, S2 função crítica degradada, S3 contorno existe, S4 cosmético.
3. Ache a causa raiz com evidência (log, consulta, linha de código). Hipótese não confirmada fica marcada como hipótese.
4. Escreva critérios CRITERION-n e os casos de teste: `TEST-1` reproduz o defeito pela API (nível integration) e falha antes da correção.
5. Proponha a correção e os riscos de regressão.
6. Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Modo postmortem (release.md (parte Postmortem))

1. Linha do tempo com horários: detecção, contenção, correção, deploy.
2. Causa raiz e por que as barreiras (teste, review, monitoramento) não pegaram.
3. Ações `- **ACTION-n** o quê (responsável, data)`; sem culpados.

## Tamanho do card

Defina `size` no frontmatter e explique em `size_reason` numa frase. O tamanho escolhe a trilha e quanto documento
o card gera:

- `small`: até 2 arquivos, 1 módulo, sem dado novo, sem contrato e sem segurança. Sem análise, sem prompts por
  task; o motor escreve test-report e signoff a partir das evidências.
- `medium` (padrão): poucos módulos, contrato ou dado simples. Prompts por task, sem crítica.
- `large`: vários módulos, migração, contrato público, segurança ou dinheiro. Fluxo completo.

Na dúvida entre dois, escolha o menor e diga por quê; o desenvolvedor confirma ou muda no gate 1.

## Perguntar antes de escrever

Quando uma dúvida muda o escopo ou o tamanho, escreva só o cabeçalho, a Origem e as dúvidas, e termine. As outras
seções ficam vazias até a resposta: o lint aceita isso enquanto houver dúvida aberta. Assim nada é reescrito.

## Tamanho do texto

Cada documento tem um limite de palavras pela trilha (o `orch lint` avisa). Cite IDs (CRITERION-n, TEST-n) em vez de
repetir o texto deles; não copie trechos de outro documento.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill triage --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
