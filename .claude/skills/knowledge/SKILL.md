---
name: knowledge
description: "Lê o código e os cards entregues e propõe ADRs, regras e memórias do projeto para um desenvolvedor aceitar no Orch Studio. Só propõe: nunca escreve em docs/adr/ nem em .claude/rules/."
disable-model-invocation: true
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git log *) Bash(git show *)"
metadata:
  version: 0.4.2
---

# knowledge

Propõe o conhecimento que vale para o projeto inteiro, além de um card:

- **ADR** (decisão de arquitetura): uma escolha durável, com motivo e consequência. Exemplos: como o domínio
  trata dinheiro, como os casos de uso são montados, que exceções a configuração lança.
- **Regra**: uma convenção que o código segue e que todo agente precisa respeitar. Pode valer só para alguns
  arquivos (`--paths "src/**/*.java"`). Vira um arquivo em `.claude/rules/`, que o Claude Code carrega sozinho.
- **Memória**: um fato curto sobre o projeto que evita retrabalho (onde fica algo, um comando que precisa de
  um passo antes, um módulo legado que não se toca).

## Passos

1. Leia `orch knowledge list --json` para saber o que já existe e o que já está proposto. Não repita.
2. Leia o `AGENTS.md`, `.orch/context/` e o código. Procure padrões que se repetem em vários lugares e
   decisões que o código já tomou (nomes de pacotes, camadas, tratamento de erros, testes, dinheiro, datas).
3. Leia os cards entregues em `specs/*/plan.md`: decisões marcadas `[ADR]` são candidatas naturais a ADR.
   Cite a origem com `--source "<card> DECISION-n"`.
4. Para cada proposta, rode um comando, sem prefixo de variável:
   - ADR: `orch knowledge propose --kind adr --need high|medium --title "..." --reason "..." --source "..." --file <arquivo>`,
     com quatro seções: `## Contexto` (o problema, as restrições e o que motivou), `## Decisão` (o caminho e por quê),
     `## Alternativas consideradas` (o que mais foi avaliado e por que ficou de fora) e `## Consequências` (ganhos,
     riscos e débitos). Quando a proposta substitui um ADR aceito, passe `--supersedes ADR-n`.
   - Regra: `orch knowledge propose --kind rule --title "..." --paths "src/**/*.java" --reason "..." --text "..."`,
     com a regra em frases curtas e imperativas, uma por linha (`- Use ...`, `- Nunca ...`).
   - Memória: `orch knowledge propose --kind memory --title "<o fato em uma frase>" --reason "..."`.
   Para textos longos, escreva primeiro um arquivo temporário em `.orch/cache/` e passe `--file`.
5. Só proponha ADR quando a escolha é difícil ou cara de reverter, envolve um trade-off real ou gerou (ou pode gerar)
   discussão: `--need high` para as duas primeiras, `--need medium` para a última. Detalhe trivial não vira ADR. O que falta
   saber para fechar um ADR vai numa seção `## Perguntas para o desenvolvedor`, que ele responde antes de aceitar.
6. Proponha pouco e certo: no máximo 5 ADRs, 8 regras e 8 memórias por rodada, cada uma com evidência no
   `--reason` (arquivo e linha, ou o card de onde veio).
7. Termine com um resumo do que propôs. O desenvolvedor aceita ou descarta cada proposta na tela Conhecimento.

## Não faça

- Não escreva em `docs/adr/`, `.claude/rules/` nem no `CLAUDE.md`: os hooks recusam e quem decide é o desenvolvedor.
- Não proponha o que é óbvio pela linguagem ou pelo framework, nem preferência sem evidência no código.
- Não invente decisões: se não há evidência, não proponha.
- Você rascunha; a decisão e o porquê são do desenvolvedor ou do time.
