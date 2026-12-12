---
id: {{prompt}}
card_id: {{card}}
artifact: prompt
step: {{step}}
status: draft
attempts: 0
analyze_rounds: 0
skill: prompt
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# {{prompt}}: {{step}}

## Objetivo
<!-- O que este prompt entrega, em uma frase. -->

## Contexto mínimo
<!-- Apenas o que precisa ser lido: arquivos, trechos da análise (DECISION-n), convenções de .orch/context/. -->

## Tarefa
<!-- Instruções passo a passo. Escreva primeiro os testes listados abaixo, depois o código. -->

## Testes a fazer passar
<!-- TEST-n do plano de testes cobertos por esta task. -->

## Restrições e o que não fazer
<!-- Arquivos que não podem ser tocados, padrões obrigatórios, limites de escopo. -->

## Critério de pronto
<!-- Condições objetivas e verificáveis. -->

## Como verificar
<!-- Comando exato. A saída vai para evidence/{{step}}.log:
    orch verify {{card}} {{step}} -- <comando> -->

## Perguntas e respostas
<!-- Perguntas que os artefatos e o código já respondem, registradas pela skill analyze com a fonte:
- Pergunta? Resposta (fonte: arquivo, DECISION-n, CRITERION-n). -->

## Dúvidas em aberto
<!-- Uma dúvida por item, só o que o desenvolvedor precisa decidir. Sugira opções quando houver (até 4):
- **QUESTION-n** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (WalletAlreadyExistsException)
  - opção: Idempotente, devolve a carteira existente
O desenvolvedor responde uma a uma (/orch-run, /clarify ou orch answer <card>) e a resposta entra embaixo, como "- resposta:".
Nunca responda por ele. Sem dúvidas, escreva "Nenhuma". O artefato só é aprovado sem dúvida [open]. -->
