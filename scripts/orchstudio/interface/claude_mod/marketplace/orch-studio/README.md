# orch-studio

O mod do orch-studio para o Claude Code no terminal (v2.1.287 ou mais novo). Instale com `orch mod install` (o
`install.sh` do Orch Studio já faz isso; a atualização pelo studio e o `orch init --update-files` também).

- `/orch-studio` abre o painel Orch Studio, com as abas Board, Card, Runs, Commit e Usage (teclas 1 a 5). Decide
  gates, roda agentes, faz stage, commit e push, e mostra os tokens por período, sem um turno do Claude. A tecla `o`
  abre a mesma tela no app Orch Studio (macOS) ou, sem o app, no navegador. A linha abaixo do prompt mostra o que roda e o que espera você.
- `/orch-next`, `/orch-lint`, `/orch-trace`, `/orch-report` e `/orch-doctor` rodam o `orch` na hora e mostram a resposta
  só para você: o Claude não lê, então não gastam tokens.
- `/orch-commit-msg` escreve a mensagem de commit no padrão do fluxo e copia; o commit continua sendo seu.
- `/orch-decide` e o botão da faixa aprovam o que espera você no card da branch, depois de uma confirmação num diálogo
  do Claude Code, que nenhum agente responde.
- A faixa acima do prompt mostra o card da branch, a etapa, o próximo passo, o lint e os tokens gastos nele aqui.
  Uma mudança feita fora da sessão (uma aprovação no Orch Studio) aparece num aviso.
- Cada turno soma os tokens ao card (`.orch/cache/terminal-usage.json`, só seu), e um turno longo termina com uma
  notificação do terminal.

Tudo passa pelo CLI (`orch mod ...`), a fonte única do fluxo. Agentes não rodam `orch mod`.
