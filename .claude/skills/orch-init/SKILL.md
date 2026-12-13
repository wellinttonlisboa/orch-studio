---
name: orch-init
description: "Prepara o repositório para o fluxo orch (templates, skills, CI e AGENTS.md)"
argument-hint: "[--claude] [--update-files]"
disable-model-invocation: true
allowed-tools: "Bash(orch ask *) Bash(orch init *) Bash(orch agents *) Skill"
metadata:
  version: 1.3.3
---
# /orch-init

## Contexto

- Branch atual: !`git branch --show-current || true`
- Perguntas que faltam (`orch ask init`): !`orch ask init $ARGUMENTS || true`

Prepara o repositório atual para o fluxo.

- Pergunte também, como sim ou não, se o desenvolvedor quer atualizar os arquivos do Orch Studio (`--update-files`): sobrescreve templates, skills, comandos e jobs de CI com os desta versão do orch.
- Rode o comando com `--claude`: aqui no chat o motor não abre outra sessão do Claude, só detecta a stack e o mapa das pastas a partir dos arquivos.
- Depois de rodar, mostre as notas do motor e rode `orch agents status`. Se sobrar bloco vazio no `AGENTS.md` (project, architecture, conventions), siga em seguida a skill `init` (ferramenta Skill, `init`), aqui mesmo, sem perguntar: ela lê o código e preenche os blocos e o `.orch/context/`. No fim, mostre o que foi preenchido.

## Como perguntar

1. O bloco "Contexto" acima já traz o JSON de `orch ask init` com as perguntas que faltam (`questions`): cada uma tem `question`, `choices`, `default` e, às vezes, `only_if`. Se o bloco vier vazio, rode `orch ask init $ARGUMENTS`.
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
- Você roda dentro do Claude Code: o motor nunca pergunta nada a você. Aprovar é sempre o desenvolvedor, aqui no chat: ele digita `/orch-approve <card>` ou escolhe "Aprovar" quando `/orch-run` pergunta; sem isso, o motor recusa. Liberar versão de skill continua sendo no terminal dela.
- Nunca edite `status`, `approved_by` ou `approved_at` nos arquivos do card.
