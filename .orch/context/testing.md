# Testes

<!-- Como este repositório testa. A skill test lê este arquivo antes de planejar e de executar. -->

## Níveis

| Nível | Prova | Ferramenta | Onde fica |
| --- | --- | --- | --- |
| unit | Regra de negócio isolada, sem Spring, banco ou rede | JUnit 5, AssertJ, Mockito | `src/test/java` (`*Test`) |
| integration | A aplicação de pé respondendo HTTP de verdade, com banco, Keycloak e externos simulados | JUnit 5, RestAssured, Maven Failsafe | `src/it/java` (`*IT`) |
| contract | O contrato com outro serviço não quebrou | Spring Cloud Contract ou Pact | `src/test/resources/contracts` |
| e2e | A jornada do usuário na tela, contra a aplicação de pé | Playwright | `web/e2e` |
| manual | O que não dá para automatizar, com o motivo | roteiro no Plano de testes (`plan.md`) | — |

## Regras

1. Todo critério de aceite tem pelo menos um caso automatizado; feature exige unit e integration, bug e hotfix exigem integration.
2. O nome do teste começa com o ID do caso: `@DisplayName("TEST-3 bloqueia pagamento sem token")`, `test('TEST-7 ...')`.
3. Teste de integração não usa mock do próprio código: sobe a aplicação e fala com ela pela rede.
4. Cada teste cria e limpa os próprios dados; a ordem de execução não importa.
5. Nunca dados reais de pacientes; massa sintética em `src/it/resources/data`.
6. Teste instável (passou e falhou na mesma task) entra no relatório `orch report` e é corrigido, não ignorado.

## Suítes (`test_suites` no `.orch/config.json`)

| Suíte | Sobe | Roda | Relatório |
| --- | --- | --- | --- |
| unit | — | `./mvnw test` | `target/surefire-reports` |
| integration | `docker compose -f docker-compose.test.yml up` | `./mvnw -Pit verify` | `target/failsafe-reports` |
| e2e | compose com o perfil `web` | `npx playwright test` | `web/test-results/junit.xml` |
