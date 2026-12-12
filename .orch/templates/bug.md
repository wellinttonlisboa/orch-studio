---
id: {{card}}
card_id: {{card}}
artifact: bug
type: {{type}}
title: "{{title}}"
severity: {{severity}}
status: draft
size:
size_reason:
detected_at: {{now}}
environment:
caused_by:
skill: triage
skill_version: {{skill_version}}
template_version: {{version}}
modules: []
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# {{card}}: {{title}}

## Origem
<!-- Link do card, de quem reportou e o texto original, sem alterações. -->

## Comportamento observado
<!-- O que acontece hoje, com mensagens de erro e logs (sem dados pessoais). -->

## Comportamento esperado
<!-- O que deveria acontecer. -->

## Como reproduzir
<!-- Passos numerados, dados de teste e ambiente. Se não reproduz, diga o que foi tentado. -->

## Impacto
<!-- Quem é afetado, quantos, desde quando, se há contorno. Justifica a severidade (S1 a S4). -->

## Causa raiz
<!-- Arquivo, trecho e por que o defeito acontece. Em hotfix pode ser "a confirmar no postmortem".
Se outro card introduziu o defeito, preencha caused_by no frontmatter. -->

## Critérios de aceite
<!-- - **CRITERION-1** Dado ..., quando ..., então o problema não ocorre.
- **CRITERION-2** Os fluxos vizinhos continuam funcionando. -->

## Casos de teste
<!-- TEST-1 é sempre o teste que reproduz o bug: ele falha antes da correção e passa depois. Bug e hotfix
exigem pelo menos um caso de integração automatizado (a aplicação de pé, com a requisição real).
| ID | Critério | Nível | Cenário | Automatizado |
| --- | --- | --- | --- | --- |
| TEST-1 | CRITERION-1 | integration | reproduz o defeito pela API | sim |
| TEST-2 | CRITERION-2 | integration | fluxo vizinho continua funcionando | sim | -->

## Correção proposta
<!-- Onde e como corrigir, riscos de regressão e o que mais pode estar afetado. -->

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
