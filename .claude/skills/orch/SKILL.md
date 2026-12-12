---
name: orch
description: "Menu do fluxo orch: descobre o que o desenvolvedor quer fazer e chama o comando certo"
argument-hint: "[o que você quer fazer]"
disable-model-invocation: true
allowed-tools: "Bash(orch next *) Bash(orch workflow *) Bash(git branch *)"
metadata:
  version: 1.8.2
---
# /orch

## Contexto

- Branch atual: !`git branch --show-current || true`
- Onde o card da branch parou: !`orch ask next || true`

Ajude o desenvolvedor a escolher o próximo passo do fluxo.

1. Se `$ARGUMENTS` já disser o que ele quer, siga direto para o comando correspondente abaixo.
2. Senão, descubra o card pela branch atual (`git branch --show-current`; o número no nome é o card) e rode `orch next <card>` para ver onde o card parou.
3. Pergunte com a ferramenta de perguntas o que ele quer fazer, sugerindo primeiro o que o `orch next` indicou:

| Quero... | Comando |
|---|---|
| preparar o repositório | `/orch-init` |
| criar o card | `/orch-new` † |
| seguir o fluxo até o próximo gate | `/orch-run` † |
| saber onde o card parou | `/orch-next` † |
| responder as dúvidas em aberto | `/clarify` † |
| aprovar o que está esperando, aqui no chat | `/orch-approve` |
| devolver um artefato com motivo | `/orch-reject` † |
| validar os artefatos | `/orch-lint` † |
| verificar uma task do PAD | `/orch-verify` † |
| rodar uma suíte de testes | `/orch-test-run` † |
| rodar a análise estática | `/orch-code-scan` † |
| ver a matriz de rastreio | `/orch-trace` † |
| ver métricas e DORA | `/orch-report` † |
| acompanhar ou destravar o workflow | `/orch-workflow` † |
| ver ou preparar versões de skills | `/orch-skills` † |
| ver ou atualizar o card na ferramenta de gestão | `/orch-tracker` † |
| conferir a instalação e a configuração | `/orch-doctor` † |
| aprovar rápido, sem conversa (com confirmação) | `/orch-decide` † |
| escrever a mensagem de commit no padrão | `/orch-commit-msg` † |

Os comandos com † são do mod orch-studio do Claude Code (`orch mod install`): rodam na hora, sem o Claude, e não
gastam tokens. Você não os executa: diga ao desenvolvedor para digitá-los.

4. Se o comando escolhido tem †, diga ao desenvolvedor para digitá-lo e termine. Senão, siga as instruções dele.

## Regras

- Responda em português. O comando e a saída do motor ficam em inglês.
- Você roda dentro do Claude Code: o motor nunca pergunta nada a você. Aprovar é sempre o desenvolvedor, aqui no chat: ele digita `/orch-approve <card>` ou escolhe "Aprovar" quando `/orch-run` pergunta; sem isso, o motor recusa. Liberar versão de skill continua sendo no terminal dela.
- Nunca edite `status`, `approved_by` ou `approved_at` nos arquivos do card.
