---
id: {{card}}
card_id: {{card}}
artifact: release
status: draft
homolog_version:
homolog_deployed_at:
validated_by:
environment:
version_tag:
deployed_at:
rollback: no
feature_flag:
flag_removed_at:
observed_until:
skill: release
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Release: {{card}}

## Homologação
<!-- Do rollout.jsonl (orch deploy --env homolog): versão, data e hora, pipeline. Preencha homolog_version e
homolog_deployed_at. Se houve mais de uma publicação, cite as anteriores numa linha. -->

## Validação do dev
<!-- Não há QA separado: o próprio dev valida cada critério em homologação (orch validate). Uma linha por item,
copiada do rollout.jsonl, sem reescrever a evidência. Preencha validated_by.
| Item | Situação | Evidência | Por, quando |
| --- | --- | --- | --- |
| CRITERION-1 | ok | evidence/extrato-30d.png | Ana Dev, 2026-12-03 10:12 |
| REGRESSION | ok | link do teste manual | Ana Dev, 2026-12-03 10:20 |
-->

## Produção
<!-- Do rollout.jsonl (orch deploy --env production): versão, data e hora, pipeline, quanto foi liberado.
Preencha environment (production), version_tag e deployed_at. -->

## Feature flag
<!-- Nome da flag, quando foi ligada, para quem, e quando foi removida do código (flag_removed_at).
Escreva "Sem flag" se não houver. -->

## Verificação pós-deploy
<!-- Métricas, erros e alertas observados até observed_until (sugestão: 1 a 7 dias).
Compare com o comportamento antes do deploy. -->

## Rollback
<!-- Se houve rollback (rollback: yes), o motivo e o card do bug aberto. Se não, "Sem rollback". -->

## Pendências
<!-- O que ficou para depois. Escreva "Nenhuma" se não houver. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
