---
name: specify
description: "Transforma um card do backlog em spec.md robusto: texto original do PO, critérios CRITERION-n em Dado/Quando/Então, requisitos não funcionais e a decisão sobre a análise técnica."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 2.3.2
---

# specify
Produz o `spec.md` do card (gate 1).

## Passos

1. Copie o texto original do card na seção Origem, sem alterar. Se existir `specs/<card>/source/`, leia tudo: `source/card.md` é o texto que o desenvolvedor escreveu ou colou ao criar o card (copie também na Origem) e `source/attachments/` tem os anexos dela (prints, documentos, exemplos). Use o que eles dizem e cite o anexo quando uma decisão vier dele.
2. Escreva cada regra de negócio como `- **RULE-n** ...` e cada critério como `- **CRITERION-n** Dado ..., quando ..., então ...`, um comportamento por critério.
3. Preencha requisitos não funcionais que se aplicam: desempenho, segurança, LGPD, auditoria, acessibilidade.
4. Decida a análise técnica. O padrão é `analysis: required`. Proponha `analysis: skip` só quando a mudança fica em 1 módulo, sem dado, sem contrato e sem segurança; preencha `analysis_skip_reason` com o motivo em uma frase. Quem aprova o gate 1 confirma ou devolve. Se o card parece grande demais, diga em Dúvidas e sugira como quebrar.
5. Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Pronto quando

- Todo critério é testável e independente.
- Fora de escopo está escrito.
- Lint sem erros.

## Tamanho do card

Defina `size` no frontmatter e explique em `size_reason` numa frase. O tamanho escolhe a trilha e quanto documento
o card gera:

- `small`: até 2 arquivos, 1 módulo, sem dado novo, sem contrato e sem segurança. Sem análise, sem checklist, sem
  prompts por task e sem converge; o motor escreve test-report e signoff a partir das evidências.
- `medium` (padrão): poucos módulos, contrato ou dado simples. Checklist, prompts por task e converge, sem analyze dos prompts.
- `large`: vários módulos, migração, contrato público, segurança ou dinheiro. Fluxo completo.

Na dúvida entre dois, escolha o menor e diga por quê; o desenvolvedor confirma ou muda no gate 1. Se o frontmatter já tem `size` com `size_reason: escolhido pelo desenvolvedor ao criar o card`, mantenha esse tamanho; se o card pede outro, explique em Dúvidas e deixe o desenvolvedor decidir.

## Perguntar antes de escrever

Quando uma dúvida muda o escopo ou o tamanho, escreva só o cabeçalho, a Origem e as dúvidas, e termine. As outras
seções ficam vazias até a resposta: o lint aceita isso enquanto houver dúvida aberta. Assim nada é reescrito.

## Tamanho do texto

Cada documento tem um limite de palavras pela trilha (o `orch lint` avisa). Cite IDs (RULE-n, CRITERION-n, TEST-n) em vez de
repetir o texto deles; não copie trechos de outro documento.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill specify --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
