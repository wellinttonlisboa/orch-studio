---
id: {{card}}
card_id: {{card}}
artifact: signoff
status: draft
verdict:
reviewer_context: fresh
skill: signoff
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Parecer de finalização: {{card}}

## Veredito
<!-- approved, approved_with_reservations ou rejected (também no frontmatter "verdict"),
com a justificativa em até 5 linhas. -->

## Matriz de cobertura
<!-- Gerada por: orch trace {{card}}. Cole ou referencie trace.md. -->

## Desvios
<!-- Cada DEVIATION-n do PAD e se ele foi aceitável. -->

## Evidências
<!-- Arquivos em evidence/, pipeline, MR. -->

## Riscos residuais
<!-- O que fica em aberto para a validação do dev ou para produção. Escreva "Nenhum" se não houver. -->

## Métricas do card
<!-- Gerado por: orch report --card {{card}} -->

## Lições aprendidas
<!-- O que mudaria no fluxo, nas skills ou nos templates. Alimenta a retro. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
