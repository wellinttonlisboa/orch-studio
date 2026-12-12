Este repositório usa o fluxo de desenvolvimento com skills. O guia completo é o livro do fluxo;
as regras abaixo valem para qualquer agente ou desenvolvedor.

1. Leia este arquivo e `.orch/context/` antes de trabalhar. Os princípios de `.orch/context/principles.md` vencem qualquer outro texto; só um desenvolvedor os muda.
2. Toda mudança nasce de um card em `specs/<card>/`. Veja a etapa atual: `orch next <card>`.
3. Tipos de card e ordem das skills:
   - feature: specify, clarify, checklist, plan, test-design, tasks, prompt, analyze, implement, converge, review, test-report, signoff, release.
   - bug: triage, clarify, checklist, tasks, prompt, analyze, implement, converge, review, test-report, signoff, release.
   - hotfix: triage, tasks, implement, review, test-report, signoff, release e, depois, postmortem.
   Cada skill é um verbo, na ordem do fluxo: `specify` escreve o spec.md, `plan` a Análise técnica do plan.md, `implement` o código. A trilha do card (`size`) tira o que não cabe: small não tem checklist, prompts, analyze nem converge; medium não tem analyze.
4. Crie artefatos só com `orch scaffold` e nunca remova seções do template. Cada card tem até cinco documentos em `specs/<card>/`: `spec.md`, `plan.md` (partes Análise técnica e Plano de testes), `tasks.md`, `review.md` (partes Code review, Relatório de testes e Parecer de finalização) e `release.md` (partes Release e Postmortem). Num documento com partes, edite só a sua: do título `# <parte>` até o próximo título `# `; as chaves de estado do frontmatter da sua parte têm o prefixo dela (`analysis_status`, `test_design_skill`...). O texto original do card e os anexos ficam em `source/`.
5. Agentes nunca decidem pelo desenvolvedor: não aprovam, não respondem dúvidas, não aceitam achados (`[accepted]`), não mudam o veredito e não confirmam deploy. No Claude Code, o desenvolvedor decide no chat, escolhendo a opção nos diálogos do `/orch-run` ou na conversa do `/orch-approve` (veja `orch gate <card> --json`), e só então o motor aceita `orch approve`, `orch answer`, `orch accept`, `orch verdict` e `orch run --release`; com `ORCH_AGENT`, o motor sempre recusa.
6. Uma task do PAD vira um commit `#<card> TASK-n: descrição`, verificado antes com `orch verify`. Agentes nunca commitam: o implement deixa a task no working tree, o motor para no gate de commit e o desenvolvedor lê o diff e commita (`orch commit <card>`) ou pede um ajuste antes.
7. As skills review e signoff rodam em sessão nova, sem a conversa de quem implementou.
8. Rode `orch lint <card>` antes de terminar qualquer skill e registre início e fim com `orch event`.
9. Skills ficam em `.claude/skills/` e são versionadas: mudança em skill só entra com `orch skills release`, feita por um desenvolvedor.
10. O conhecimento do projeto vale para todo card: ADRs em `docs/adr/` (o índice está em `.claude/rules/adr-index.md`), regras e memórias em `.claude/rules/`. Siga-os ao analisar, planejar e implementar; se o card pedir algo que contraria um ADR ou uma regra, registre uma dúvida em vez de seguir em frente. Agentes só propõem conhecimento novo (`orch knowledge propose`); quem aceita é o desenvolvedor, no Orch Studio.
11. Não há QA separado: o dev que implementou valida a mudança antes do deploy.
12. Agentes passam sempre o comando completo: o motor nunca pergunta nada a agentes nem no CI e falha listando o que falta. Para saber o que falta, `orch ask <comando>` devolve as perguntas em JSON.
13. No Claude Code, desenvolvedores usam `/orch` (o menu), as skills `/orch-approve` e `/orch-init` e os comandos do mod orch-studio (`/orch-run`, `/orch-new`, `/clarify`, `/orch-next`, `/orch-reject`...), que perguntam em diálogos e rodam o `orch` sem um turno do Claude. Agentes não rodam comandos do mod nem `orch mod`.
14. Os hooks do `.claude/settings.json` bloqueiam aprovação, liberação de skill e escrita nos arquivos do motor (`.orch/skills.lock.json`, a pasta `.state/` de cada card e `evidence/`) e devolvem os erros do lint depois de cada edição em `specs/`. Não os desligue.
15. review, signoff e analyze rodam nos subagentes `orch-reviewer`, `orch-auditor` e `orch-analyst`, em contexto novo, e cada um só escreve o próprio artefato.
16. Dúvidas em aberto ficam sempre na seção "Dúvidas em aberto" do artefato, no formato `- **QUESTION-n** [open] pergunta` (a numeração recomeça em cada artefato), com `  - opção: ...` sugeridas quando houver. O desenvolvedor responde uma a uma (`/orch-run`, `/clarify` ou `orch answer <card>`); artefato com dúvida aberta não é aprovado. A resposta registrada vale mais que qualquer outro trecho do artefato: as skills seguintes seguem a resposta.

| Skill | Quando usar | Gera |
| --- | --- | --- |
| init | Ao adotar o fluxo e quando o projeto muda | AGENTS.md, `.orch/context/` |
| specify | Card novo de funcionalidade | spec.md |
| clarify | Dúvidas em aberto (o desenvolvedor responde, uma a uma) | respostas nos artefatos |
| checklist | spec.md escrito, antes do gate 1 | spec.md (Checklist do requisito) e dúvidas |
| triage | Bug ou incidente; postmortem depois de hotfix | spec.md, release.md (parte Postmortem) |
| plan | spec.md aprovado (pula com `analysis: skip` e motivo) | plan.md (parte Análise técnica, com a Conferência dos princípios) |
| test-design | Análise técnica escrita | plan.md (parte Plano de testes) |
| tasks | Especificação pronta | tasks.md (PAD) |
| prompt | Plano aprovado | prompts/ |
| analyze | Prompts gerados | prompts sem perguntas abertas, sem conflitos e de acordo com os princípios |
| implement | Prompt aprovado ou task do hotfix | código, testes, evidence/ |
| converge | Todas as tasks done | tasks.md (Convergência e tasks novas para as lacunas) |
| review | Todas as tasks done; lê o `orch code-scan` (SonarQube e SARIF) | review.md |
| test-report | Review aprovado | review.md (parte Relatório de testes) |
| signoff | Relatório de testes aprovado | review.md (parte Parecer de finalização) |
| release | Depois da validação do próprio dev, no deploy e na observação | release.md |
| retro | Fim da sprint | propostas de nova versão das skills e dos templates |

| Comando | Para quê |
| --- | --- |
| `orch run <card>` | Orquestra o card até o próximo gate humano |
| `orch next <card>` | Opcional: onde o card parou e o que vem depois |
| `orch lint [<card>]` | Validar artefatos e gates |
| `orch verify <card> TASK-n -- <comando>` | Verificar uma task e salvar a evidência |
| `orch test-run <card> <suíte>` | Testes com a aplicação de pé |
| `orch code-scan <card>` | Análise estática e quality gate do review |
| `orch trace <card>` | Matriz de rastreio |
| `orch report` | Métricas |
