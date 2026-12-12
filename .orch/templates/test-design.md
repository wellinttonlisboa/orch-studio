---
id: {{card}}
card_id: {{card}}
artifact: test-design
status: draft
skill: test-design
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Plano de testes: {{card}}

## Estratégia
<!-- Que nível prova o quê. Regra do time: regra de negócio em unit; contrato HTTP, banco, segurança
(Keycloak) e integrações em integration, com a aplicação de pé; jornada de tela em e2e; manual só para o que
não dá para automatizar, com o motivo. -->

## Casos de teste
<!-- Todo critério de aceite precisa de pelo menos um caso automatizado. Níveis: unit, integration, e2e,
contract, manual. O nome do teste automatizado começa com o ID do caso ("TEST-3 ...", @DisplayName no JUnit,
título no Playwright): é assim que o `orch test-run` liga o resultado ao caso.
| ID | Critério | Nível | Cenário (Dado/Quando/Então) | Automatizado |
| --- | --- | --- | --- | --- |
| TEST-1 | CRITERION-1 | unit | Dado ..., quando ..., então ... | sim |
| TEST-2 | CRITERION-1 | integration | Dado ..., quando POST /..., então 422 | sim | -->

## Cobertura de cenários
<!-- Para cada critério, marque os tipos de cenário cobertos e cite os casos; justifique o que não se aplica.
- [ ] Caminho feliz (TEST-n)
- [ ] Limites e valores de borda (TEST-n)
- [ ] Validação de entrada e mensagens de erro (TEST-n)
- [ ] Autenticação e autorização: sem token, token inválido, papel errado (TEST-n)
- [ ] Persistência: o dado gravado é o esperado, transação desfeita em erro (TEST-n)
- [ ] Falha de dependência: timeout, 5xx e indisponibilidade de serviço externo (TEST-n)
- [ ] Concorrência e idempotência: requisição repetida, dois usuários ao mesmo tempo (TEST-n)
- [ ] Regressão dos fluxos vizinhos (TEST-n) -->

## Ambiente de integração
<!-- Como a aplicação sobe para os testes: suíte do .orch/config.json (test_suites), serviços
(Postgres, Keycloak com realm de teste, WireMock para externos), URL de saúde e como derrubar.
Exemplo: suíte "integration" com docker-compose.test.yml; realm "test" com os usuários de cada papel. -->

## Regressão
<!-- Fluxos existentes que podem quebrar e como serão verificados. -->

## Massa de dados e ambiente
<!-- Dados criados pelos próprios testes (migrations e seeds de teste); nunca dados reais de pacientes.
Perfis de usuário usados e como cada teste limpa o que criou. -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
