---
version: 1.0.0
ratified:
amended:
---

# Princípios do projeto

<!-- A constituição do projeto: poucas regras, curtas e verificáveis, que valem para todo card e vencem qualquer
outro texto. A skill plan confere cada uma na análise técnica (seção "Conferência dos princípios") e a analyze
confere os prompts. Mudar um princípio é decisão de desenvolvedor: edite aqui, suba a versão (1.0.0 -> 1.1.0), preencha
`amended` com a data e diga por quê no commit. Agentes nunca editam este arquivo. -->

- **PRINCIPLE-1** Todo comportamento novo nasce com teste automatizado que falha antes da mudança.
- **PRINCIPLE-2** Nenhum dado real de paciente ou de cliente em código, teste, log ou artefato do card.
- **PRINCIPLE-3** Credenciais só em variáveis de ambiente ou no cofre do CI, nunca no repositório.
- **PRINCIPLE-4** Mudança de contrato público (API, evento, schema) é compatível com a versão anterior ou vem com
  plano de migração.
- **PRINCIPLE-5** Decisão difícil de reverter vira ADR em `docs/adr/` antes de entrar no código.
