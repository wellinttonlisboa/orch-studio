---
id: {{card}}
card_id: {{card}}
artifact: tasks
type: {{type}}
status: draft
skill: tasks
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# PAD: plano de ação de desenvolvimento, {{card}}

## Tasks
<!-- Uma task = um commit pequeno e revisável. Status: pending, doing, done, blocked.
"Testes" = casos que a task precisa fazer passar (escreva o teste antes do código).
| ID | Task | Depende de | Arquivos-alvo | Cobre | Testes | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TASK-1 | ... | - | src/... | CRITERION-1 | TEST-1 | pending | -->

## Estratégia de entrega
<!-- Feature flag, ordem de deploy, migração e como desfazer (rollback). -->

## Desvios
<!-- Preenchido pelo implement quando algo sai diferente do plano:
- **DEVIATION-1** (TASK-2) O que mudou. Motivo. Impacto. -->

## Log de execução
<!-- Preenchido pelo implement: data, task, tentativa, resultado. -->

## Convergência

<!-- Preenchido pela skill converge depois da última task: `- <data> rodada N: convergiu` ou
`- <data> rodada N: K lacunas -> TASK-x, TASK-y`. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
