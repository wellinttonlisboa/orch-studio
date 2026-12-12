---
id: {{card}}
card_id: {{card}}
artifact: analysis
status: draft
skill: plan
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Análise técnica: {{card}}

## Resumo da solução
<!-- Em até 5 linhas: o que será feito e por quê. -->

## Componentes e arquivos impactados
<!-- Caminhos reais do repositório. Leia .orch/context/ antes. -->

## Dados, contratos e APIs
<!-- Tabelas, migrações, DTOs, endpoints, eventos. Escreva "Sem mudanças" se não houver. -->

## Decisões
<!-- Uma por linha, citando os critérios atendidos. Marque [ADR] quando a decisão valer além deste card:
- **DECISION-1** (CRITERION-1, CRITERION-2) Decisão. Motivo. [ADR] -->

## Alternativas descartadas
<!-- Alternativa, e por que foi descartada. -->

## Riscos e edge cases
<!-- Risco, probabilidade, mitigação. -->

## Checklist técnico
<!-- Responda cada item (ou "não se aplica"):
- Segurança e autorização:
- Dados pessoais (LGPD):
- Migração de dados:
- Observabilidade (logs, métricas, alertas):
- Feature flag:
- Rollback:
- Impacto em outros módulos: -->

## Conferência dos princípios

<!-- Um princípio de .orch/context/principles.md por linha: `- PRINCIPLE-n: ok` ou
`- PRINCIPLE-n: exceção, motivo -> QUESTION-n` (só o desenvolvedor aceita uma exceção). -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
