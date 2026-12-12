---
id: {{card}}
card_id: {{card}}
artifact: feature
type: feature
title: "{{title}}"
analysis: required
analysis_skip_reason:
status: draft
size:
size_reason:
skill: specify
skill_version: {{skill_version}}
template_version: {{version}}
modules: []
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (RULE-n, CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# {{card}}: {{title}}

## Origem
<!-- Link do card na ferramenta de gestão e o texto original do PO, sem alterações. -->

## Contexto e objetivo
<!-- Por que isso importa, para quem, e qual resultado se espera. -->

## Regras de negócio
<!-- Uma por linha, com ID para citar depois (DECISION, TASK e TEST apontam para ela):
- **RULE-1** Carteira nova nasce com o saldo inicial configurado. -->

## Critérios de aceite
<!-- Um por linha, verificável, no formato Dado/Quando/Então:
- **CRITERION-1** Dado ..., quando ..., então ... -->

## Requisitos não funcionais
<!-- Segurança e permissões, dados pessoais (LGPD), desempenho, auditoria, acessibilidade.
Escreva "Nenhum" se não houver. -->

## Escopo
<!-- O que entra neste card. -->

## Fora de escopo
<!-- O que não entra, para evitar crescimento escondido. -->

## Checklist do requisito

<!-- Preenchido pela skill checklist contra .orch/context/checklists/: [x] coberto, [ ] lacuna -> QUESTION-n,
[n/a] não se aplica. Vazio nos cards small. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
