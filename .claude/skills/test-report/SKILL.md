---
name: test-report
description: "Executa os testes e escreve o relatório (review.md, parte Relatório de testes): roda as suítes com orch test-run, registra os casos manuais e abre DEFECT-n."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write Bash(git add *) Bash(git commit *) Bash(./mvnw *) Bash(mvn *) Bash(./gradlew *) Bash(npm *) Bash(npx *) Bash(java *) Bash(javac *) Bash(gradle *) Bash(node *) Bash(python *) Bash(python3 *) Bash(pytest *) Bash(go *) Bash(dotnet *) Bash(make *)"
metadata:
  version: 2.1.2
---

# test-report

Produz o `review.md (parte Relatório de testes)`, depois do code review aprovado.

## Passos

1. `orch scaffold <card> test-report` se não existir.
2. Para cada suíte: `orch test-run <card> <suíte>`. Não edite à mão o resultado de caso automatizado.
3. Execute os casos manuais e registre resultado e evidência.
4. Caso que falhou ganha `- **DEFECT-n** (TEST-x) descrição, severidade, situação`.
5. Preencha Resumo e Pendências.

## Regras

- O nome do teste automatizado começa com o ID do caso: `@DisplayName("TEST-3 ...")`.
- Teste instável não é ignorado: vira defeito.

## Trilha small

Na trilha `small`, com todos os casos automatizados, o motor escreve este documento a partir das evidências
(`skill: engine`) e esta skill não roda. Se o desenvolvedor devolver o documento, esta skill roda normalmente.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill test-report --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
