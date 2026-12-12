## Casos de teste
| ID | Critério | Nível | Cenário (Dado/Quando/Então) | Automatizado |
| --- | --- | --- | --- | --- |
| TEST-1 | CRITERION-1 | unit | Dado valor acima de 1000, quando a regra de limite avalia, então exige autorização | sim |
| TEST-2 | CRITERION-1 | integration | Dado faturista autenticado, quando POST /api/faturas com 950, então 201 e a fatura é gravada | sim |
| TEST-3 | CRITERION-1 | integration | Dado valores de borda (999,99; 1000; 1000,01; 0; negativo), quando fatura, então 201, 201, 422, 400, 400 | sim |
| TEST-4 | CRITERION-2 | integration | Dado sem token ou papel ATENDIMENTO, quando fatura, então 401 ou 403 | sim |
| TEST-5 | CRITERION-3 | integration | Dado convênio indisponível ou lento, quando fatura, então 503 ou 504 e nada é gravado | sim |
| TEST-6 | CRITERION-1 | integration | Dada a mesma fatura repetida ou simultânea, quando envia, então um único registro | sim |
| TEST-7 | CRITERION-1, CRITERION-2 | e2e | Dado faturista na tela, quando fatura acima do limite, então vê o aviso; atendente não vê a opção | sim |

## Cobertura de cenários
- [x] Caminho feliz (TEST-2)
- [x] Limites e valores de borda (TEST-1, TEST-3)
- [x] Validação de entrada e mensagens de erro (TEST-3)
- [x] Autenticação e autorização (TEST-4, TEST-7)
- [x] Persistência (TEST-2, TEST-5)
- [x] Falha de dependência (TEST-5)
- [x] Concorrência e idempotência (TEST-6)
- [x] Regressão dos fluxos vizinhos (suíte de integração completa roda junto)

## Ambiente de integração
Suítes `unit`, `integration` e `e2e` do `.orch/config.json`, com `examples/integration/docker-compose.test.yml`.
Saúde: `http://localhost:8081/actuator/health`. Realm `test` com `faturista`, `atendente` e `auditor`.
