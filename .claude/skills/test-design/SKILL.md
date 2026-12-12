---
name: test-design
description: "Escreve o plano de testes (plan.md, parte Plano de testes): TEST-n com nível e cenário para cada CRITERION, cobertura de cenários e ambiente de integração."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
metadata:
  version: 2.2.2
---

# test-design

Produz o `plan.md (parte Plano de testes)`, depois da Análise técnica e antes do plano de desenvolvimento.

## Passos

1. Para cada CRITERION, pelo menos um caso automatizado: `| TEST-n | CRITERION-x | nível | Dado/Quando/Então | sim |`.
2. Níveis: unit para regra de negócio; integration com a aplicação de pé para contrato HTTP, banco, segurança e integrações; e2e para jornada crítica; manual só com motivo.
3. Feature exige unit e integration; bug e hotfix exigem integration.
4. Marque a cobertura de cenários: caminho feliz, bordas, validação, autenticação e autorização, persistência, falha de dependência, concorrência e idempotência, regressão.
5. Descreva o ambiente de integração (suíte do `.orch/config.json`) e a massa de dados, sempre sintética.
6. Escreva cada dúvida em "Dúvidas em aberto" como `- **QUESTION-n** [open] pergunta`, com até 4 linhas `  - opção: ...` quando houver respostas prováveis (a primeira é a sugerida); sem dúvida, escreva "Nenhuma". Pergunte só o que o desenvolvedor precisa decidir, nunca responda por ela, e siga as respostas já registradas (`- resposta:`) acima de qualquer outro trecho.

## Regras

- O nome do teste automatizado começa com o ID do caso: `@DisplayName("TEST-3 ...")`.
- O caso descreve o comportamento (Dado/Quando/Então), nunca a implementação.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill test-design --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
