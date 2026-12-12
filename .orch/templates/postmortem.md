---
id: {{card}}
card_id: {{card}}
artifact: postmortem
status: draft
skill: triage
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Postmortem: {{card}}

<!-- Sem culpados: descreva sistemas e decisões, não pessoas. Obrigatório para hotfix. -->

## Resumo
<!-- O que aconteceu, impacto e como foi resolvido, em até 5 linhas. -->

## Linha do tempo
<!-- Detecção, diagnóstico, correção, deploy e confirmação, com horários. -->

## Impacto
<!-- Usuários e operações afetados, duração, dados afetados. -->

## Causa raiz
<!-- A causa técnica e por que ela passou pelo processo (que gate ou teste deveria ter pego). -->

## O que funcionou
## O que não funcionou

## Ações
<!-- Uma por linha, com responsável e prazo:
- **ACTION-1** Adicionar teste de regressão para X (responsável, data). -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
