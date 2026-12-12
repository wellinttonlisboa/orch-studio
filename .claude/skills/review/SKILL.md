---
name: review
description: "Faz o code review do diff completo em sessão nova: lê o resultado da análise estática (orch code-scan, SonarQube e SARIF), revisa desenho, segurança, testes e convenções e registra achados FINDING-n com severidade."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Bash(git log *) Bash(git show *) Edit Write"
context: fork
agent: orch-reviewer
background: false
metadata:
  version: 1.7.2
---

# review

## Passos

1. Rode `orch code-scan <card>` se o motor ainda não rodou depois do último implement. Se ele responder que não há
   análise configurada, escreva em "Análise estática" que ela não se aplica a este repositório e siga sem FINDING
   sobre isso; um scan antigo, de antes da configuração mudar, não vale.
2. Leia a seção "Análise estática" do review.md: quality gate e problemas por ferramenta. Problemas blocker e major
   já entram como FINDING; confirme ou, se for falso positivo, diga por quê na linha. Quality gate reprovado por
   problema no código vira um FINDING `[open]` que cita "quality gate".
3. Revise o diff completo contra feature/bug, análise e plano:
   - corretude e casos de borda; segurança (autorização, injeção, dados pessoais em log);
   - transações, concorrência e idempotência; erros e observabilidade;
   - testes cobrem o comportamento, não só a implementação; convenções do repositório.
4. Registre cada achado: `- **FINDING-n** [blocker|major|minor|nit] [open] (TASK-x) arquivo:linha o problema e a sugestão`.
   FINDING é só o que o implement corrige no código e nos testes. Problema de configuração do fluxo (`.orch/config.json`),
   do ambiente (ferramenta que não roda, repositório sem git) ou que precisa de decisão de um desenvolvedor não é FINDING:
   descreva no Resumo e termine com `orch event <card> --skill review --phase end --outcome blocked --note "<o que a
   desenvolvedor precisa fazer>"`. O motor para e pergunta ao desenvolvedor, em vez de mandar o implement tentar o que ele não consegue.

## Configuração e ambiente

Problema que não se corrige no código (configuração do fluxo, ferramenta, ambiente) e que você ainda quer registrar
como FINDING leva a marca `[config]` ou `[env]` depois da situação: `- **FINDING-n** [major] [open] [config] ...`.
O motor não manda esses achados para o implement: para e pergunta ao desenvolvedor.

## Modo recheck

Quando o motor pede um recheck, olhe só os FINDING listados e o diff da correção (`git diff` desde o commit do
review anterior). Marque cada um `[fixed]` ou mantenha `[open]` com uma frase; não refaça o review inteiro nem
abra achados novos fora do diff da correção.

## Tamanho do texto

Respeite o limite de palavras da trilha. Um achado é uma linha; cite arquivo:linha em vez de colar código.

## Regras

- Rode em sessão nova, sem a conversa de quem implementou.
- Achado de estilo que a ferramenta já cobre não vira FINDING manual.
- blocker e major abertos voltam para o implement; minor e nit voltam quando o desenvolvedor pede (`orch fix`). Aceitar um
  achado (`[accepted]`) é decisão de um desenvolvedor, no chat (`Achado FINDING-n de <card>?`) ou no terminal
  (`orch accept`); você nunca marca `[accepted]`.
- Achado que deixou de valer numa nova rodada (o código, a configuração ou o ambiente mudou) fica `[fixed]`, com
  uma frase dizendo o que mudou. Escreva o achado de forma que ele se explique sozinho: é esse texto que o desenvolvedor lê
  para decidir.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill review --phase start|end`.
- Crie artefatos só com `orch scaffold`; não remova seções do template.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
