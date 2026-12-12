---
name: implement
description: "Implementa uma task do plano a partir do prompt aprovado: escreve os testes, depois o código, roda orch verify e só marca done com saída 0, sem commitar (o desenvolvedor aprova o commit). Também corrige achados do review e defeitos dos testes."
disable-model-invocation: true
argument-hint: "<card> --task TASK-n [--mode fix-review|fix-defects]"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write Bash(./mvnw *) Bash(mvn *) Bash(./gradlew *) Bash(npm *) Bash(npx *) Bash(java *) Bash(javac *) Bash(gradle *) Bash(node *) Bash(python *) Bash(python3 *) Bash(pytest *) Bash(go *) Bash(dotnet *) Bash(make *)"
metadata:
  version: 1.8.2
---

# implement
## Modo task

1. Leia o prompt da task e os arquivos citados.
2. Escreva os testes da task primeiro; confirme que falham pelo motivo certo.
3. Implemente o mínimo para passar, seguindo as convenções do repositório.
4. `orch verify <card> TASK-n -- <comando do prompt>`; repita até sair 0.
5. Marque a task `done` no tasks.md e termine sem commit: o desenvolvedor lê o diff e commita (`orch commit`), ou pede um ajuste antes.
6. Mudança de rota vira `DEVIATION-n` no plano. Se ela muda uma decisão de arquitetura (contraria um ADR ou cria uma escolha difícil de reverter), proponha o ADR com `orch knowledge propose --kind adr --need high --source "<card> DEVIATION-n"` (use `--supersedes ADR-n` quando substituir um) e siga as regras de `.claude/rules/`.

## Modo fix-review e fix-defects

1. Corrija **todos** os FINDING ou DEFECT recebidos numa rodada só, cada um com teste que prove a correção.
2. Rode a verificação das tasks afetadas e termine sem commit: o desenvolvedor lê a correção e commita.
3. Se um FINDING ou DEFECT não se corrige no código nem nos testes (configuração do fluxo em `.orch/config.json`,
   ambiente, decisão de um desenvolvedor), não mude nada e termine com
   `orch event <card> --skill implement --phase end --outcome blocked --note "FINDING-n: <por que só um desenvolvedor resolve>"`.
   O motor para na hora e pergunta ao desenvolvedor; terminar com `ok` sem mudar nada só repete a rodada.

## Regras

- Nunca desligue teste, regra de análise ou lint para passar.
- Nunca rode `git commit`, `git push` nem outro comando que escreva no histórico: o motor recusa, e o commit é do desenvolvedor.
- Três tentativas sem sucesso: o motor bloqueia o prompt; pare e escale.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill implement --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
