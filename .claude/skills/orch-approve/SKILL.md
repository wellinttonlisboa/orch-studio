---
name: orch-approve
description: "Decide o gate aqui no chat: dúvidas uma a uma, resumo do que conferir e a escolha do desenvolvedor (aprovar, veredito, deploy, validação em homologação, devolver)"
argument-hint: "[card] [alvo]"
disable-model-invocation: true
allowed-tools: "Bash(orch ask *) Bash(orch run *) Bash(orch next *) Bash(orch gate *) Bash(orch questions *) Bash(orch answer *) Bash(orch approve *) Bash(orch reject *) Bash(orch verdict *) Bash(orch accept *) Bash(orch fix *) Bash(orch workflow *) Bash(orch lint *) Read AskUserQuestion"
metadata:
  version: 1.10.2
---
# /orch-approve

## Contexto

- Branch atual: !`git branch --show-current || true`
- Perguntas que faltam (`orch ask approve`): !`orch ask approve $ARGUMENTS || true`

O desenvolvedor digitou `/orch-approve`: ele quer decidir o gate aqui no chat. Se sobrar dúvida em aberto, ele responde antes. O que ele digitou já libera aprovar o que está esperando; mesmo assim, resuma o que conferir e siga "Decisões no chat".

## Dúvidas em aberto, uma a uma

1. Rode `orch questions <card> --json`. Se `questions` vier vazio, pule esta parte.
2. Faça **uma pergunta por vez**, na ordem do JSON, e espere a resposta antes da próxima:
   - **Com `options`**: use a ferramenta de perguntas (AskUserQuestion) com uma só pergunta: `question` é o texto da dúvida começando pelo id (`QUESTION-1: A rejeição deve ser um erro?`), `header` é o id, e as opções são as `options` (até 4; com mais, mostre a lista numerada em texto). O desenvolvedor sempre pode escolher "Outro" e digitar.
   - **Sem `options`**: se o que você leu dos artefatos e do código sugere respostas prováveis, ofereça até 3 delas como opções (o desenvolvedor escolhe "Outro" para digitar); só quando não houver resposta provável, escreva a pergunta no chat e peça para digitar.
3. Grave cada resposta assim que ela chegar: `orch answer <card> QUESTION-n --text "<resposta>"`, com **exatamente** a opção que ele escolheu ou o texto que digitou. O motor só aceita o que o desenvolvedor disse no chat; não resuma, não complete e não responda por ela.
4. Se o desenvolvedor quiser pular, deixe a dúvida aberta e siga; no fim, diga quais ficaram abertas (o gate não passa com dúvida aberta).

## Decisões no chat

O fluxo guia o desenvolvedor até o fim com perguntas e respostas: toda decisão é uma pergunta com opções prontas para clicar (uma escolha) ou marcar (várias), sempre com "Outro" para quem preferir digitar. Texto livre só quando não há opção que faça sentido. Uma pergunta por vez; depois de cada resposta, siga sozinho até a próxima decisão.

Depois de cada `orch run`, rode `orch gate <card> --json`. Ele traz `status` (`gate`, `blocked`, `ready`, `done`), `choice` (a decisão do desenvolvedor), `waiting` (o que espera aprovação), `open_questions`, `open_findings`, `failed_cases` e `proposed_verdict`.

Faça uma pergunta por vez, com a ferramenta de perguntas (AskUserQuestion), e espere a escolha. **Use exatamente os textos de pergunta abaixo**, trocando só `<card>` e o que está entre parênteses: é por eles que o motor reconhece a decisão do desenvolvedor. A opção sugerida vem primeiro, com "(sugerido)" no fim.

1. **Dúvidas primeiro.** Com `open_questions`, faça a seção anterior antes de qualquer decisão de gate.
2. **Conforme `choice`:**
   - `approve`: rode `orch approve <card> --dry-run`, leia só os arquivos que o `waiting` e o dry-run listam (bug e hotfix não têm análise nem plano de testes; não procure arquivos que não estão lá) e resuma em poucas linhas o que conferir (veja "O que conferir"). Com um item em `waiting`, pergunte `Aprovar <card> (<o que espera>)?` com as opções `Aprovar`, `Ainda não` e `Devolver para ajuste`. Com mais de um (prompts), pergunte `Quais aprovar em <card>?` permitindo várias escolhas, uma opção por alvo com o próprio alvo no rótulo (`PROMPT-2`) e a task na descrição; com mais de 4, use `Aprovar <card> (todos os prompts)?`. Depois da escolha, rode `orch approve <card> --yes`.
   - `homolog` e `deploy` (escolha `deploy`): pergunte `Deploy de <card>?` com `Publicado em homologação` ou
     `Publicado em produção` (o que o gate pede) e `Ainda não`. Com a escolha, pergunte a versão publicada (sugira a
     última tag ou commit) e rode `orch deploy <card> --env homolog|production --version <versão>`.
   - `validation` (escolha `validate`): rode `orch rollout <card>` e pergunte `Validação de <card>?` com várias
     opções, uma por item pendente (`CRITERION-n <resumo>` e `Regressão`). Pergunte a evidência de cada item (arquivo
     ou link) e rode `orch validate <card> <itens> --evidence <evidência>`. Item que falhou: `--failed --note "..."`.
   - `verdict`: leia o review.md (parte Parecer de finalização) e mostre o veredito que o auditor propôs (`proposed_verdict`) e por quê. Pergunte `Veredito de <card>?` com `Aprovado`, `Aprovado com ressalva` e `Reprovado`, a proposta primeiro. O motivo é a justificativa do parecer; só se o desenvolvedor escolher "Outro" e escrever algo, use o texto dela. Rode `orch verdict <card> <approved|approved_with_reservations|rejected> --reason "<justificativa do parecer ou o texto dela>"` e depois `orch approve <card> --yes`. Com caso falhando, "Aprovado" é recusado pelo motor: explique e pergunte de novo.
   - `failing-tests`: mostre `failed_cases` e os DEFECT do test-report. Pergunte `Casos falhando em <card>?` com `Mais uma rodada de correção`, `Seguir para o parecer com ressalva` e `Devolver o relatório`. Correção: `orch workflow retry <card>` e `orch run <card>`. Seguir: `orch approve <card> --yes`. Devolver: veja o item 3.
   - `blocked`: mostre o `reason`. Pergunte `O que fazer com <card>?` com `Decidir os achados` (só com `open_findings`), `Tentar de novo`, `Devolver um artefato` e `Cancelar o workflow`. Tentar: `orch workflow retry <card>` e `orch run <card>`. Cancelar: `orch workflow cancel <card>`. Achados: veja "Achados, um por vez".
   - `ready`: ainda há trabalho de agente; rode `orch run <card>`. `done`: diga que o card terminou.
3. **Achados, um por vez.** Para cada item de `open_findings` (os que impedem o review primeiro), pergunte `Achado FINDING-n de <card>?` com `Corrigir no código`, `Aceitar` e `Deixar aberto` (para blocker e major, `Corrigir no código` vem sugerido). Ponha o texto do próprio achado (o `line`) na descrição da pergunta: ele já explica o problema e a sugestão, então não resuma nem peça explicação. Junte as escolhas:
   - os de `Corrigir no código`: no fim, rode uma vez `orch fix <card> <FINDING-n...> --reason "<o que o desenvolvedor pediu, se pediu>"` (vale para minor e nit também) e depois `orch run <card>`;
   - cada `Aceitar`: rode `orch accept <card> FINDING-n`, sem perguntar motivo; o texto do achado fica como justificativa. Se o desenvolvedor escolheu "Outro" e escreveu algo, passe isso em `--reason`;
   - `Deixar aberto` não roda nada. Achado blocker ou major deixado aberto mantém o review parado: diga isso no fim.
   O desenvolvedor decide clicando; não peça texto que o achado já tem.
4. **Devolver.** Quando o desenvolvedor escolher devolver: com mais de um alvo, pergunte `Devolver qual artefato de <card>?` com os alvos como opções. Depois pergunte `Motivo para devolver <alvo> de <card>?` com até 3 motivos prováveis tirados do que você leu (o achado, a dúvida, a seção fraca) e "Outro" para digitar; rode `orch reject <card> <alvo> --reason "<motivo escolhido ou digitado>"` e `orch run <card>`.
5. **Seguir.** Depois de cada decisão que libera o fluxo, rode `orch run <card>` de novo e repita até `done` ou até o desenvolvedor escolher "Ainda não".
6. **Nunca decida por ele.** Não escolha opção, não rode `orch approve`, `orch verdict`, `orch accept`, `orch fix`, `orch deploy` ou `orch validate` sem a escolha dele (o motor e os hooks recusam) e nunca escreva em `.orch/grants/`.

## Tamanho no gate 1

No gate do card (feature ou bug), mostre o `size` e o `size_reason` na descrição da pergunta. Se o desenvolvedor quiser
outro tamanho, troque o `size` no frontmatter (small, medium ou large) antes de aprovar. Na trilha `small`, avise
que o motor escreverá test-report e signoff a partir das evidências.

## O que conferir

- spec (gate 1, o spec.md da feature ou do bug): o problema é o do card e cada critério é testável (Dado/Quando/Então);
- plan (gate 2, plan.md e tasks.md): todo CRITERION tem decisão, teste e task;
- prompts: escopo só da task e teste antes do código;
- review: nenhum blocker ou major aberto; test-report: casos verdes ou defeitos registrados;
- signoff: matriz de rastreio sem lacuna e veredito coerente com os testes;
- release: observação da produção feita e flag removida.

## Como perguntar

1. O bloco "Contexto" acima já traz o JSON de `orch ask approve` com as perguntas que faltam (`questions`): cada uma tem `question`, `choices`, `default` e, às vezes, `only_if`. Se o bloco vier vazio, rode `orch ask approve $ARGUMENTS`.
2. Faça as perguntas na ordem do JSON, de dois jeitos:
   - **Pergunta com até 4 `choices`** (tipo, severidade, ação, alvo): use a ferramenta de perguntas (AskUserQuestion), com as `choices` como opções e o `default` primeiro, marcado como "(sugerido)". Junte numa só chamada as perguntas de escolha que vierem seguidas.
   - **Pergunta com mais de 4 `choices`** (tasks, suítes, ações do workflow): mostre a lista numerada em texto e peça para o desenvolvedor digitar o número ou o nome.
   - **Card, título, motivo e comando de verificação**: peça sempre em texto para o desenvolvedor digitar, uma pergunta por mensagem, e espere a resposta, mesmo quando o JSON trouxer `choices` (no card, são os cards que já existem: mostre até 5 como referência). Não ofereça opções clicáveis para esses campos. Com `default`, mostre a sugestão e diga que ela pode responder "ok" para aceitar, por exemplo: `Título do card (sugestão: "Exportar a agenda do dia em CSV"; responda ok para aceitar):`.
   - Pule a pergunta com `only_if` quando a resposta anterior a dispensar (por exemplo, severidade só para bug e hotfix).
   - Use o que o desenvolvedor digitou exatamente como escreveu; não reescreva o título nem o motivo.
3. Se `ready` já vier `true`, não pergunte nada.
4. Monte o comando completo com as respostas, mostre-o ao desenvolvedor numa linha e rode-o. Nunca rode o comando faltando valores: sem terminal, o motor falha listando o que falta.

## Regras

- Responda em português. O comando e a saída do motor ficam em inglês.
- Você roda dentro do Claude Code: o motor nunca pergunta nada a você. A aprovação vale só com a ação do desenvolvedor no chat (digitar `/orch-approve <card>` ou escolher "Aprovar"); sem ela, o motor recusa. Liberar versão de skill continua sendo no terminal dela.
- Nunca edite `status`, `approved_by` ou `approved_at` nos arquivos do card.
