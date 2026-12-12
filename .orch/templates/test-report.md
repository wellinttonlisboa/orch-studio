---
id: {{card}}
card_id: {{card}}
artifact: test-report
status: draft
skill: test-report
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Relatório de testes: {{card}}

## Resumo
<!-- Suítes executadas (orch test-run), quantos testes, quantos passaram, ambiente e data. -->

## Resultados
<!-- Casos automatizados são preenchidos pelo `orch test-run` (evidência: test-runs/<execução>.json) e não
são editados à mão: o lint compara com a última execução. Casos manuais são escritos aqui.
Resultado: passed, failed, blocked ou skipped. Caso que falhou cita o defeito.
| Caso | Resultado | Defeito | Evidência |
| --- | --- | --- | --- |
| TEST-1 | passed | - | test-runs/integration-20261128101500.json | -->

## Defeitos
<!-- - **DEFECT-1** (TEST-2) Descrição. Severidade. Situação. -->

## Pendências
<!-- O que não foi testado e por quê. Escreva "Nenhuma" se não houver. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
