# Exemplo: testes de integração com a aplicação de pé

Exemplo completo para um backend Spring Boot com React, Postgres, Keycloak e um serviço externo (convênio).
Copie o que servir para o repositório e ajuste nomes, portas e caminhos.

| Arquivo | Para quê |
| --- | --- |
| `docker-compose.test.yml` | Sobe Postgres (dados em memória), Keycloak com o realm `test`, WireMock no lugar do convênio, a aplicação e, no perfil `web`, o front |
| `keycloak/realm-test.json` | Realm de teste com um usuário por papel (`faturista`, `atendente`, `auditor`) |
| `wiremock/mappings/` | Respostas do convênio: sucesso, indisponível (503) e lento (timeout) |
| `pom-it-profile.xml` | Perfil Maven `it`: roda os `*IT` com Failsafe e grava o JUnit XML com o `@DisplayName` |
| `src/it/java/.../ApiIT.java` | Base dos testes: URL da aplicação e token real do Keycloak por usuário |
| `src/it/java/.../FaturaLimiteIT.java` | Cenários reais por HTTP: caminho feliz, bordas, autorização, falha de dependência, idempotência e concorrência |
| `web/playwright.config.ts`, `web/e2e/` | Ponta a ponta com Playwright e relatório JUnit |
| `test-plan.exemplo.md` | O plano de testes que esses testes implementam |

## Como roda

```
orch test-run 1234 unit
orch test-run 1234 integration
orch test-run 1234 e2e
```

Para cada suíte o motor faz, nesta ordem: `up` (docker compose), espera a URL de saúde responder, `run`
(Maven ou Playwright), lê o JUnit XML gerado nesta execução, liga cada teste ao caso pelo `TEST-n` do nome,
guarda a execução em `tasks/1234/test-runs/`, guarda a evidência mascarada (com os logs da aplicação quando
algo falha) e preenche as linhas dos casos no `test-report.md`. O `down` roda sempre, mesmo em falha.

Para depurar com o ambiente de pé: `orch test-run 1234 integration --keep-up`, e depois
`docker compose -f docker-compose.test.yml down -v`.
