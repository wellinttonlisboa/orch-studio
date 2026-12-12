---
name: init
description: "Prepara ou atualiza o repositório para o fluxo: analisa o projeto e escreve AGENTS.md e .orch/context/. Use ao adotar o fluxo e quando stack, arquitetura ou convenções mudarem."
disable-model-invocation: true
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Bash(java *) Bash(javac *) Bash(./mvnw *) Bash(mvn *) Bash(./gradlew *) Bash(gradle *) Bash(npm *) Bash(npx *) Bash(node *) Bash(python *) Bash(python3 *) Bash(pytest *) Bash(go *) Bash(dotnet *) Bash(make *) Bash(find *) Bash(ls *) Edit Write"
metadata:
  version: 1.3.1
---

# init

Lê o código e escreve o que o `orch init` não consegue detectar sozinho: o que o sistema faz, arquitetura,
convenções e glossário. O `orch init` já preencheu, a partir dos arquivos, a stack e o mapa das pastas no
`AGENTS.md`, o `.orch/context/stack.md`, o `.orch/context/testing.md` e as suítes de teste do `.orch/config.json`.

## Passos

1. Rode `orch agents status` para ver os blocos vazios e, se já houve análise, os arquivos alterados desde então.
2. Leia o que o `orch init` detectou (blocos stack e map do `AGENTS.md`, `.orch/context/stack.md` e `testing.md`).
3. Analise o código: ponto de entrada, módulos e camadas, regras de negócio, integrações, persistência,
   autenticação, tratamento de erro e logs, padrão dos testes e das mensagens de commit (`git log`).
4. Rode os comandos de build e de teste detectados. Se algum falhar ou faltar, descubra o certo e corrija
   `.orch/context/stack.md`, `testing.md` e `test_suites` do `.orch/config.json`.
5. Escreva cada bloco num arquivo temporário e grave com `orch agents set <bloco> --file <arquivo>`:
   - `project`: o que o sistema faz, para quem e os módulos principais, em até 10 linhas;
   - `stack`: confirme ou corrija o detectado (linguagens, versões, comandos que você executou);
   - `map`: o papel de cada pasta importante, inclusive as que ficaram sem papel na detecção;
   - `architecture`: camadas, fluxo principal de dados, integrações e onde fica cada coisa;
   - `conventions`: nomes, erros, logs, testes e commits, como estão no código.
6. Preencha `.orch/context/architecture.md`, `conventions.md` e `glossary.md` (termos do domínio e onde aparecem
   no código). Ajuste a convenção de commit para `#<card> TASK-n: descrição` se o time ainda não tiver outra.

## Regras

- Escreva só o que viu no código ou executou; o que não der para confirmar vira uma linha "A confirmar: ..."
  no bloco, nunca suposição.
- Nunca altere a área "Notas do time" do AGENTS.md nem o texto fora dos blocos `orch`.
- Comando de build ou teste só entra se tiver rodado com sucesso; se não rodar, escreva por quê.

## Contrato com o motor

- Não há card: não rode `orch event`, `orch scaffold` nem `orch lint <card>`.
- Grave os blocos só com `orch agents set`; o bloco `flow` e o `meta` são do motor.
- Antes de terminar, rode `orch agents status` e confira que nenhum bloco ficou vazio.
