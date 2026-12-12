---
id: {{card}}
card_id: {{card}}
artifact: review
status: draft
rounds: 1
reviewer_context: fresh
base_ref:
head_ref:
skill: review
skill_version: {{skill_version}}
template_version: {{version}}
created_at: {{now}}
approved_by:
approved_at:
---
<!-- Cite IDs (CRITERION-n, TEST-n, TASK-n) em vez de repetir o texto deles. O tamanho do card (small, medium, large) define o limite de palavras. -->
# Code review: {{card}}

## Escopo revisado
<!-- Intervalo de commits (base_ref..head_ref), arquivos alterados, tasks do PAD cobertos. -->

## Análise estática
<!-- Preenchida pelo `orch code-scan`: quality gate do SonarQube e problemas das ferramentas (SARIF).
Problemas blocker e major viram FINDING-n em Achados automaticamente. Não edite esta seção à mão. -->

## Resumo
<!-- Em até 5 linhas: o código atende ao PAD e aos critérios? Qual o risco principal? -->

## Achados
<!-- Um por linha, com severidade e situação entre colchetes e a task afetada:
- **FINDING-1** [blocker] [open] (TASK-2) src/.../Arquivo.java:42 Descrição do problema. Sugestão de correção.
Severidade: blocker (impede o merge), major (deve corrigir), minor (pode corrigir), nit (estilo).
Situação: open, fixed (corrigido no implement) ou accepted (aceito com justificativa).
Problema de configuração ou ambiente leva [config] ou [env] depois da situação: vai para um desenvolvedor, não para o implement.
Escreva "Nenhum" se não houver achados. -->

## Checklist
<!-- Responda cada item com ok, achado (FINDING-n) ou não se aplica:
- Corretude e aderência ao PAD:
- Segurança (autorização, validação de entrada, injeção, segredos):
- Dados pessoais (LGPD):
- Tratamento de erros e casos de borda:
- Desempenho (consultas N+1, laços, memória):
- Testes (cobrem o comportamento, não só a implementação):
- Observabilidade (logs, métricas):
- Convenções de .orch/context/conventions.md:
- Código morto, duplicação, complexidade: -->

## Pontos positivos
<!-- O que está bem feito e deve ser mantido como padrão. -->
