---
name: checklist
description: "Confere o spec.md contra os checklists de domínio de .orch/context/checklists/ (segurança, dados pessoais, qualidade do requisito) antes do gate 1: marca o que o texto cobre e transforma cada lacuna numa dúvida para o desenvolvedor."
disable-model-invocation: true
argument-hint: "<card>"
allowed-tools: "Read Grep Glob Bash(orch *) Bash(git status *) Bash(git diff *) Edit"
metadata:
  version: 1.0.2
---

# checklist
Testes unitários do texto: confere se o `spec.md` diz o que precisa dizer, antes de um desenvolvedor aprová-lo (gate 1).
Não confere código e não reescreve o requisito.

## Passos

1. Leia o `spec.md` inteiro, as respostas já registradas (`- resposta:`) e `.orch/context/glossary.md`.
2. Leia cada arquivo de `.orch/context/checklists/` (menos o README). Cada arquivo é um domínio.
3. Na seção "Checklist do requisito" do `spec.md` (crie o título `## Checklist do requisito` antes de "Dúvidas em
   aberto" se o card ainda não tem), escreva uma linha por item, agrupada pelo domínio (`### Segurança`):
   - `- [x] <item> (CRITERION-n, RULE-n ou seção que cobre)` quando o texto cobre;
   - `- [ ] <item> -> QUESTION-n` quando não cobre e importa para este card;
   - `- [n/a] <item>: <motivo em poucas palavras>` quando não se aplica.
   Um domínio inteiro que não se aplica vira uma linha só: `### Dados pessoais: n/a (o card não toca dado pessoal)`.
4. Cada lacuna vira uma dúvida em "Dúvidas em aberto": `- **QUESTION-n** [open] pergunta`, com até 4
   `  - opção: ...` prováveis (a primeira é a sugerida). Continue a numeração das dúvidas que já existem.
5. Rodando de novo (o spec mudou depois de uma resposta ou devolução), refaça a seção inteira a partir do texto atual;
   não duplique dúvidas que já estão registradas.

## Regras

- Não altere Origem, regras, critérios nem requisitos: só a seção "Checklist do requisito" e as dúvidas.
- Não responda dúvidas nem escreva `- resposta:`: quem responde é o desenvolvedor (`/clarify`).
- Seja breve: o checklist é para o desenvolvedor ler em um minuto no gate 1.

## Contrato com o motor

- O `ORCH_AGENT=1` já vem no ambiente: rode os comandos `orch` sem prefixo e um por vez. Nunca aprove artefatos nem rode `orch approve`.
- Registre início e fim: `orch event <card> --skill checklist --phase start|end`.
- Antes de terminar: `orch lint <card>` sem erros.
- Leia `AGENTS.md` e `.orch/context/` antes de começar.
