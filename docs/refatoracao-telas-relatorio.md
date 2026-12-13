# Telas — relatório de refatoração (Orch Studio)

Relatório por tela do redesign aprovado em `docs/design/proposta-telas.tsx`. Cada PR de tela atualiza uma seção aqui.

---

## Splash (`SplashDemo` → produção)

### Objetivo

Substituir o aviso sem chave em texto simples (`main.tsx`) pela **splash animada** aprovada, com etapas reais de bootstrap (token → sessão → projetos → perfil → doctor quando aplicável), estados de **erro de conexão** e **sem chave**, e suporte a **movimento reduzido** — tudo com tokens e componentes do design system.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Bootstrap | `BootstrapRoot` em `web/src/ui/splash/BootstrapRoot.tsx` roda antes do shell: lê token, executa `runSplashBootstrap` (TanStack Query + Zod) e só então monta `RouterProvider` + `StudioApp`. |
| UI | `web/src/ui/pages/SplashScreen.tsx` — marca `SplashMark`, wordmark animado (`/orch-logo.png`), barra de progresso, cards de erro/token com `Button` e `DsIcon`. |
| Estilos | Animações e layout em `web/src/ui/styles.css` (classes `splash-*`), alinhadas à proposta; `prefers-reduced-motion` e prop `reducedMotion` → classe `splash-static`. |
| Ícone | `web/src/shared/ui/icons/splash-mark.tsx` — variante animada da marca (trilhas + tubos). |
| Dados | `GET /api/session` validado com `schema.sessionInfo` (Zod); demais etapas usam `sessionQueryOptions`, `projectsQueryOptions`, `profileQueryOptions`, `healthQueryOptions`. |
| Rota `/splash` | Reservada no router; após o app carregar, redireciona para `/` (projetos). O fluxo visual de abertura fica em `main.tsx`, não dentro do shell. |
| `/connection-error` | Passa a exibir a mesma splash em modo erro (tela cheia, sem rail), com recarregar a página ao tentar de novo. |
| Catálogo | Story Ladle `web/.ladle/splash.stories.tsx` para pré-visualizar os quatro estados. |
| Testes | `web/test/splash.test.tsx` — Vitest + Testing Library + MSW (UI: token, erro, progresso, movimento reduzido; bootstrap: sucesso, falha de sessão, handler MSW). |

### O que foi removido

- Bloco `<main>` com `<h1>` e parágrafo cinza em `web/src/main.tsx` quando não há token.
- Tratamento de `route.name === "splash"` como alias da lista de projetos no `StudioApp` (splash não aparece mais dentro do shell).
- Página `Empty` legada em `/connection-error` (substituída pela splash).

### Decisões tomadas

1. **Bootstrap fora do router** — A proposta coloca a splash “antes do app”; o TanStack Router só inicia após o bootstrap bem-sucedido, preservando pathname/query para deep links.
2. **Doctor na última etapa** — Só roda `health` quando a URL já aponta para um projeto **inicializado** (`/p/:pid/...`), como na tabela da proposta.
3. **Versão no rodapé** — Vem de `GET /api/session` (`version`), não do `package.json` do front.
4. **`sessionInfo` em `schemas.ts`** — Evita acoplar o runtime HTTP ao cliente OpenAPI gerado (`@zodios/core`) no typecheck.
5. **Ritmo das etapas** — Mantidos tempos da proposta (1,15 s na primeira etapa, 95 ms nas seguintes) após cada fetch; com movimento reduzido, pausas mínimas.

### Pendências

| Item | Notas |
| --- | --- |
| Sincronizar `/splash` com URL durante o bootstrap | Opcional: mostrar `/splash` na barra de endereço antes do app (hoje o pathname do deep link é preservado). |
| E2E da splash no CI | Gravar fluxo com `orch serve` + Playwright (semelhante a `navigation.spec.ts`). |

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Iniciando | `docs/design/screenshots/splash-iniciando.png` |
| Servidor não responde | `docs/design/screenshots/splash-erro-servidor.png` |
| Sem a chave | `docs/design/screenshots/splash-sem-chave.png` |
| Movimento reduzido | `docs/design/screenshots/splash-movimento-reduzido.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → link com #token= → splash → projetos
# Capturas Ladle: cd web && node scripts/capture-splash.mjs
```

---

## Home (`Mockup` → rota `/`)

### Objetivo

Substituir a lista legada de projetos pela **home** aprovada na proposta: KPIs, fila de decisões (`GET /api/attention`), barra de filtros (situação, busca com tokens, equipe), legenda com faixa de 3 px, cartões em grade (340 px) ou lista, painel lateral, onboarding e skeleton — com tokens e componentes compartilhados.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | `web/src/ui/pages/home/ProjectsHome.tsx` (rota `/` via `Projects.tsx`). |
| Dados | `ProjectSummary` ganhou `blocked`, `findingsOpen`, `lastActivityAt`, `live`, `doctorPending`; cliente `attention()` + Zod (`attentionResponse`, `attentionItem`). |
| Backend | `scripts/orchstudio/interface/project_summary.py` e OpenAPI (`blocked` em `ProjectSummaryExtra`). |
| DS | `LegendButton` (`legend-button.tsx`); `DataTableRow` aceita `onClick` para a lista. |
| Estilos | Layout e fila de decisões em `web/src/ui/styles.css` (`home-*`); removidos blocos `.projects-page` / `.pcard` de `legacy.css` (banner de atualização permanece para `update.tsx`). |
| Catálogo | `web/.ladle/home.stories.tsx` — estados para captura e revisão visual. |
| Testes | `web/test/home-screen.test.tsx` — domínio (`homeStrip`, filtros), UI (KPIs, fila, skeleton, vazio, grade) e Zod da API; MSW. |

### O que foi removido

- Implementação anterior da lista de projetos (classes `projects-page`, `pcard`, `pgrid`, etc.) e CSS associado em `legacy.css`.
- Dependência de estilos legados na home (classe `home-page` + Tailwind tokens).

### Decisões tomadas

1. **Barra de controles da proposta Home** — `SegGroup` de situação (Todos / Precisa de você / Com erro / Agentes / Em dia / Parados), `FilterField` e `PeopleCombo` no popover de Filtros, como no `Mockup` — não o par Meus cards/Todos do kanban (que pertence ao quadro do projeto).
2. **Faixa lateral 3 px** — Prioridade visual: você → erro (`blocked` ou `doctorPending`) → agente ao vivo → iniciar / sem sprint → em dia; âmbar fixo para “Precisa de você”; vermelho na legenda para erro, parados e achados mesmo com contagem 0.
3. **Doctor e atualização** — Ícone do Doctor e popover “Atualizar também os arquivos do Orch Studio” ficam no shell (`TopActions` / rail), como na proposta; a home consome `filesOutdated` por projeto no menu do cartão.
4. **`/api/attention`** — Fila de decisões agregada; cartões de projeto continuam usando `summary` por pid (TanStack Query em paralelo).
5. **Carregamento** — Skeleton só enquanto não há lista de projetos (`!data && !error`), não a cada refetch.

### Pendências

| Item | Notas |
| --- | --- |
| Estado “Atualização disponível” na home | Visual do popover de update no rail; captura pode vir do story do shell quando o PR de popovers fechar o loop. |
| Ordenação “recentes” | Campo `lastActivityAt` já no schema; desempate fino quando o backend popular com consistência. |

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Com decisões | `docs/design/screenshots/home-com-decisoes.png` |
| Agentes rodando | `docs/design/screenshots/home-agentes.png` |
| Tudo em dia | `docs/design/screenshots/home-em-dia.png` |
| Com erro | `docs/design/screenshots/home-com-erro.png` |
| Primeiro uso | `docs/design/screenshots/home-primeiro-uso.png` |
| Carregando | `docs/design/screenshots/home-carregando.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → / (home)
# Capturas: npx ladle serve --host 127.0.0.1 --port 61024 &  →  cd web && node scripts/capture-home.mjs
```

---

## Projeto / kanban (`ProjectMockup` → rota `/p/:pid`)

### Objetivo

Substituir o antigo `Home.tsx` monolítico pelo quadro aprovado na proposta: KPIs, fila “Precisa de você”, **ControlBar** compartilhado com a home (situação + filtros), escopo Meus/Todos, agrupamento por estado ou tipo (feature / bug / hotfix), vista quadro ou lista, painel lateral, estado **Preparando** (stepper de quatro etapas, sem tela `Preparar projeto` separada), Commitar âmbar com pendências no git, skeleton de carregamento e vazio “Sem cards seus”.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | `web/src/ui/pages/project/ProjectKanbanPage.tsx` (rota `/p/:pid` via `Home.tsx` reexportando `HomePage`). |
| Domínio | `web/src/domain/kanban.ts` — faixa visual, filtros, colunas fixas por estado e por tipo. |
| UI | `KanbanCard.tsx` (256×160 px, faixa 3 px neutra), `ProjectSetupPanel.tsx`, diálogo Novo card em PR próprio (`web/src/ui/pages/new-card/`). |
| Compartilhado | `web/src/ui/components/control-bar.tsx` usado em `ProjectsHome` e no kanban (sem duplicar markup). |
| Dados | TanStack Query: `GET /api/projects/:pid/cards`, `summary`, `git`, `init`; validação Zod em `cardSummary`. |
| Estilos | Blocos `kanban-*` e setup em `web/src/ui/styles.css`. |
| Shell | Menu do projeto: pasta/branch, pasta ausente desativada, **Ver todos os projetos**. |
| Catálogo | `web/.ladle/project-kanban.stories.tsx` e `web/scripts/capture-project-kanban.mjs`. |
| Testes | `web/test/project-kanban.test.tsx` — domínio, UI (KPIs, Commitar, loading, vazio, Ver todos); MSW em `/cards`. |

### O que foi removido

- Implementação anterior em `pages/Home.tsx` (~900 linhas) e `components/project-setup.tsx`.
- `Tile`, `CardDetails` e demais peças exclusivas do board antigo em `board.tsx` (mantidos `BoardColumn`, `StepBar`, etc., para outras rotas).

### Decisões tomadas

1. **ControlBar idêntico à home** — mesma fileira de situação (faixa 3 px) e popover de filtros; no kanban, fileira extra com Meus/Todos, estado/tipo e quadro/lista.
2. **Rótulo “Entregue”** — filtro `ok` no quadro (não “Em dia” da home de projetos).
3. **Preparando** — painel com quatro passos; `NewButton` bloqueado via `useWorkBlock` enquanto init/health exigem ação.
4. **Commitar** — `variant="you"` no `PageHead` quando `pendingCount(git) > 0`; navega para o painel git.
5. **Doctor parado** — continua no fluxo global (`StudioApp` → saúde); não duplicado no kanban.
6. **API do quadro** — cliente usa `GET …/cards` (nome `board()` no port).

### Pendências

| Item | Notas |
| --- | --- |
| Detalhes do card (popover ⋯) | PR de popovers / lote 3. |
| `components/kpi.tsx` legado | Ainda usado em Sprints, Review e telas de tela cheia; substituir quando essas rotas forem refeitas. |

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Com decisões | `docs/design/screenshots/projeto-com-decisoes.png` |
| Agentes rodando | `docs/design/screenshots/projeto-agentes.png` |
| Tudo entregue | `docs/design/screenshots/projeto-em-dia.png` |
| Com erro no card | `docs/design/screenshots/projeto-com-erro.png` |
| Sem cards meus | `docs/design/screenshots/projeto-sem-cards-meus.png` |
| Preparando (ligar) | `docs/design/screenshots/projeto-preparando.png` |
| Preparando (sem Claude) | `docs/design/screenshots/projeto-preparando-claude.png` |
| Carregando | `docs/design/screenshots/projeto-carregando.png` |
| Commitar pendente | `docs/design/screenshots/projeto-commitar.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → /p/:pid
# Capturas: cd web && node scripts/capture-project-kanban.mjs
```

---

## Novo card (`NewCardMockup` → rota `/p/:pid/new?sprint=`)

### Objetivo

Substituir o antigo `new-card-dialog.tsx` (markup e CSS legado) pelo diálogo aprovado na proposta: origem **Escrever** ou **Do tracker** (`FilterField` com filtros Abertos/Todos), tipos feature/bug/hotfix, sprint vinda do banco global (`~/.config/orch/orch.db` via `GET …/sprints`), anexos, validação Zod, estados enviando/sucesso/erro e bloqueio **Preparando** dentro do diálogo (âmbar + **Analisar**).

### O que mudou

| Área | Detalhe |
| --- | --- |
| UI | `web/src/ui/pages/new-card/NewCardDialog.tsx` + `new-card-form.ts`; aberto pela rota `/p/:pid/new` em `ProjectKanbanPage.tsx`. |
| Domínio | `web/src/domain/new-card.ts` — `suggestCardId`, severidades, dica de fim de sprint. |
| Dados | TanStack Query: `sprints`, `board`, `trackerSearch` (`GET …/tracker?q=&state=`); criação `POST …/cards`; Zod em `trackerSearch` e `newCardFormSchema`. |
| Back-end | `trackers.search()` (Redmine, GitLab, Jira) e rota de busca no `server.py`. |
| Estilos | Classes `new-card-*` e inputs escuros em `web/src/ui/styles.css`. |
| Catálogo | `web/.ladle/new-card.stories.tsx` e `web/scripts/capture-new-card.mjs`. |
| Testes | `web/test/new-card-domain.test.ts`, `web/test/new-card-screen.test.tsx` (MSW); `tests/test_server.py` para busca sem tracker. |

### O que foi removido

- `web/src/ui/pages/project/new-card-dialog.tsx` e blocos legados em `legacy.css` (type-choice, context-box, tracker-card, dropzone, attachment, road/journey do diálogo antigo).
- Preview “caminho até produção” do diálogo legado (não está no mockup novo).

### Decisões tomadas

1. **Bloqueio no diálogo** — `useWorkBlock` passa mensagem; botão criar desabilitado, banner com **Analisar** (sem fechar a rota `/new`).
2. **Tracker** — busca com `q`; `tracker: none` mostra texto orientando a usar Escrever; seleção de linha preenche título/tipo.
3. **ID do card** — `suggestCardId` (próximo numérico livre ou extração do key do tracker).
4. **Severidade** — apenas bug/hotfix (S1–S4 + auto); feature mantém tamanho opcional.
5. **Rodapé** — rótulo do botão conforme preferência `startOnCreate` (**Criar e começar** vs **Criar card**).
6. **OpenAPI** — busca de tracker reutiliza contrato JSON validado no cliente; sem alteração tipada extra além do handler HTTP existente.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Escrever | `docs/design/screenshots/novocard-escrever.png` |
| Bug + severidade | `docs/design/screenshots/novocard-bug.png` |
| Buscar no tracker | `docs/design/screenshots/novocard-tracker.png` |
| Projeto sem contexto | `docs/design/screenshots/novocard-bloqueado.png` |
| Validação | `docs/design/screenshots/novocard-validacao.png` |
| Enviando | `docs/design/screenshots/novocard-enviando.png` |
| Sucesso | `docs/design/screenshots/novocard-sucesso.png` |
| Erro ao criar | `docs/design/screenshots/novocard-erro.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → /p/:pid/new
# Capturas: cd web && node scripts/capture-new-card.mjs
```

---

## Sprints (`SprintsMockup` → rotas `/p/:pid/sprints` e `/p/:pid/sprints/:id`)

### Objetivo

Substituir `Sprints.tsx` e `components/sprints.tsx` pela tela aprovada: sprints **globais** (texto e coluna Projetos), lista com sprint de hoje, KPIs, burn-down violeta, tabela responsiva, detalhe em tabela de cards (com projeto), diálogos Nova/Editar/Encerrar/**Remover**, estados vazio, sem sprint hoje, carregando e erro — TanStack Query + Zod e design system.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/sprints/` (`SprintsListPage`, `SprintDetailPage`, `SprintDialogs`, `BurndownChart`). |
| Domínio | `web/src/domain/sprints-page.ts` — filtros, chips de situação, faixa de distribuição. |
| Dados | `sprintReportQueryOptions`, `sprintDetailQueryOptions`; `GET …/sprints?report=1` e `GET …/sprints/:id`. |
| Back-end | `sprint_report.report(…, studio=self)` agrega cards de **todos os projetos**; `projects[]` por sprint; `projectId`/`projectName` em cada card; `sprint_action` move cards no projeto correto ao encerrar. |
| Schemas | Zod: `projects` em `sprintNumbers`; `projectId`/`projectName` em `sprintCard`. |
| Estilos | Blocos `sprints-*` em `web/src/ui/styles.css`. |
| Catálogo | `web/.ladle/sprints.stories.tsx` e `web/scripts/capture-sprints.mjs`. |
| Testes | `web/test/sprints-screen.test.tsx` (MSW, lista/vazio/loading/erro/detalhe/remover); `web/test/sprints-screen.test.ts` (domínio + Zod). |

### O que foi removido

- `web/src/ui/pages/Sprints.tsx` e `web/src/ui/components/sprints.tsx`.
- Bloco `/* sprints */` em `web/src/ui/legacy.css` (`.sprints-page`, `.sprint-hero`, `.sprint-table`, `.sprint-columns`, `.stepper`, `.offdays`, etc.).
- Vista em colunas kanban no detalhe da sprint (substituída pela tabela da proposta).

### Decisões tomadas

1. **Coluna Projetos** — contagens por repositório vindas do relatório global; chips `nome + n` na lista.
2. **Encerrar sprint** — todos os cards abertos vão para a sprint escolhida (sem checkboxes, como no mockup).
3. **Remover** — `Button` `destructive` com ícone vermelho; sprint só sem cards em qualquer projeto.
4. **Burn-down** — linha real em violeta (`--color-violet`), ideal tracejado neutro.
5. **Filtro** — Todas / Abertas / Encerradas (rótulos da proposta, equivalente ao antigo all/coming/ended).
6. **Copy dos dias fora** — banco global `~/.config/orch/orch.db`, não `.orch/sprints.json`.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Lista | `docs/design/screenshots/sprints-lista.png` |
| Detalhe | `docs/design/screenshots/sprints-detalhe.png` |
| Primeira sprint | `docs/design/screenshots/sprints-vazio.png` |
| Nenhuma sprint hoje | `docs/design/screenshots/sprints-sem-hoje.png` |
| Carregando | `docs/design/screenshots/sprints-carregando.png` |
| Erro | `docs/design/screenshots/sprints-erro.png` |
| Remover sprint | `docs/design/screenshots/sprints-remover-dialog.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → /p/:pid/sprints
# Capturas: cd web && node scripts/capture-sprints.mjs
```

---

## Card · jornada (`CardMockup` → rota `/p/:pid/c/:card`)

### Objetivo

Refatorar a página do card (`CardPage.tsx` monolítico) para o shell aprovado: cabeçalho com `TypeChip`, meta de dono e sprint, jornada em grid com faixa de 3 px, KPIs na qualidade (achados abertos sempre em tom de alerta), barra de ação com `ActionBar` do design system, diálogo de detalhes e reatribuição de dono, estados de carregamento e erro — alinhado à Home e ao kanban (TanStack Query + Zod + componentes `shared/ui/ds`).

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/card/` com `CardJourneyPage.tsx`; `CardPage.tsx` reexporta. |
| Design system | `action-bar.tsx`, `dialog.tsx` exportados em `ds/index.ts`. |
| UI | `CardHeader`, `CardJourney`, `CardMetrics`, `CardActionBar`, `CardDetailsDialog`, `ReassignOwnerDialog`, `RejectDialog`, `SizeBadge`, estados de loading/erro. |
| API | `POST …/cards/{id}/reassign-owner` (corpo `ReassignCardOwnerBody`); cliente `studio.reassignOwner()`. |
| Estilos | Blocos `card-head`, `card-journey-*`, `card-page`, `card-metrics` em `web/src/ui/styles.css`; removidos `.card-head` e `.actionbar` de `legacy.css`. |
| Catálogo | `web/.ladle/card-journey.stories.tsx` e `web/scripts/capture-card-journey.mjs`. |
| Testes | `web/test/card-journey.test.tsx`; `tests/test_fastapi_api.py::test_reassign_owner`. |

### O que foi removido

- Implementação monolítica em `pages/CardPage.tsx` (cabeçalho, `ActionBar`, `RejectDialog` e `SizeBadge` migrados).
- Uso do componente legado `Journey` (`components/journey.tsx`) nesta rota — a jornada do card usa `card-journey-*`.

### Decisões tomadas

1. **Query no nível da página** — `useQuery(cardQueryOptions)` para loading/erro; `studio.watch` mantido para SSE.
2. **KPI “Achados abertos”** — tom `bad` fixo, inclusive com zero, como na proposta de qualidade.
3. **Detalhes do card** — diálogo DS ao clicar no título (grade tamanho, sprint, branch, etapa, custo, pasta) com atalho para reatribuir dono.
4. **Branch no cabeçalho** — exibição `card/{id}` e cópia pelo botão neutro.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Refinamento | `docs/design/screenshots/card-refinamento.png` |
| Carregando | `docs/design/screenshots/card-carregando.png` |
| Erro | `docs/design/screenshots/card-erro.png` |

### Como validar

```bash
cd web && npm ci && npm run lint && npm run typecheck && npm test
cd .. && export ORCH_HOME=$(mktemp -d) && python scripts/export_openapi.py --check && pytest tests/test_fastapi_api.py -q
# Capturas: cd web && node scripts/capture-card-journey.mjs
```

---

## Revisão (`ReviewMockup` → rota `/p/:pid/c/:card/review`)

### Objetivo

Substituir `Review.tsx` e o grafo legado em `components/trace.tsx` pela tela aprovada: navegação lateral fixa (210 px), fila **Precisa de você** no projeto, KPIs com faixa de 3 px na visão geral, painel de atenção em âmbar, revisão guiada por camadas (diff, testes e achados), testes em tabela, **rastreio** critério → task → teste, linha do tempo, custos por fase/modelo, barra de ação (aprovar, commitar, pedir ajuste, veredito) e estados vazio, carregando e erro — com TanStack Query + Zod em `GET …/review`.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/review/` (`ReviewPage`, `ReviewNav`, `ReviewQueue`, `ReviewActionBar`, `ReviewTrace`, seções `review-overview`, `review-guided`, `review-tests-section`, `review-history`, `review-costs`, `review-shared`). |
| Dados | `reviewQueryOptions` + chave `queryKeys.review`; refetch quando o card muda. |
| Domínio | Seção `trace` no lugar da aba Achados; `criterionTraceRows()` e `reviewQueueCards()`; URLs antigas `?s=findings` redirecionam para revisão guiada. |
| UI | Todas as seções com componentes `shared/ui/ds` (`Panel`, `KpiCard`, `DataTable`, `SegGroup`, `StatusChip`, `Button`, `EmptyState`, `CostShareBar`, `CodeLog`); diff continua em `components/diff.tsx` (compartilhado com commit/git). |
| Estilos | Somente tokens e classes `review-*` em `web/src/ui/styles.css` (layout, nav, fila, KPI, camadas guiadas, grade de custos). **Sem** classes `rv-*`. |
| Catálogo | `web/.ladle/review.stories.tsx` e `web/scripts/capture-review.mjs`. |
| Testes | `web/test/review-screen.test.tsx` (MSW); domínio em `web/test/review.test.ts`. |

### O que foi removido

- `web/src/ui/pages/Review.tsx` (~1200 linhas, sete abas).
- `web/src/ui/components/trace.tsx` (grafo de cinco colunas — substituído pelo rastreio critério → task → teste da proposta).

### Decisões tomadas

1. **Achados e commits** — sem aba própria; achados na visão geral, revisão guiada e testes, como na proposta.
2. **Achados abertos no KPI** — tom `bad` fixo, mesmo zerado.
3. **Fila de revisão** — cards do quadro com decisão `commit`, `verdict` ou `failing-tests`; botão **Revisar em sequência** como no kanban.
4. **Pedir ajuste na revisão** — `RejectDialog` / evento `ADJUST_EVENT` para aprovações; commit e veredito com `ReviewActionBar` dedicada na aba Revisão.
5. **Grafo legado** — `traceGraph()` permanece no domínio para testes; a UI usa só `criterionTraceRows()`.
6. **Sem legado visual** — removidos `rv-*` do CSS e da UI; `Stat`/`Icon`/`Rail` da revisão antiga não são mais usados nesta tela.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Visão geral | `docs/design/screenshots/revisao-geral.png` |
| Revisão guiada | `docs/design/screenshots/revisao-guiada.png` |
| Testes | `docs/design/screenshots/revisao-testes.png` |
| Rastreio | `docs/design/screenshots/revisao-rastreio.png` |
| Linha do tempo | `docs/design/screenshots/revisao-tempo.png` |
| Custos | `docs/design/screenshots/revisao-custos.png` |
| Nada para revisar | `docs/design/screenshots/revisao-vazio.png` |
| Carregando | `docs/design/screenshots/revisao-carregando.png` |
| Erro | `docs/design/screenshots/revisao-erro.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Capturas: cd web && node scripts/capture-review.mjs
```

---

## Doctor (`DoctorMockup` → rota `/p/:pid/doctor` e bloqueio do projeto)

### Objetivo

Substituir `components/health.tsx` (HealthPage, HealthDialog e painel legado) pela tela aprovada: faixa de cabeçalho com tom semântico, tabela fixa de verificações (ícone, nome, detalhe, situação, ação), estados de pendência obrigatória, contexto ausente, primeira verificação, em dia com avisos, tudo em dia, verificando, vazio, carregando e erro de conexão — com TanStack Query + Zod em `GET/POST …/health`. O check de arquivos do projeto usa a chave `files` e `orch init --update-files`. O popover do Doctor na `TopActions` permanece; o diálogo completo reutiliza o mesmo painel da tela.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/doctor/` — `DoctorPage`, `DoctorHeadBanner`, `DoctorChecksTable`, `DoctorTerminalHint`, `HealthDialog`. |
| Domínio | `web/src/domain/doctor-page.ts` — lista plana de checks, títulos e cópia do cabeçalho. |
| Integração | `StudioApp` monta `DoctorPage` quando `health.ok` é falso ou a rota é `doctor`; shell e home importam `HealthDialog` do pacote novo. |
| Estilos | Blocos `doctor-*` em `web/src/ui/styles.css` (stack, grade da tabela, pulso “verificando”). |
| Catálogo | `web/.ladle/doctor.stories.tsx` e `web/scripts/capture-doctor.mjs`. |
| Testes | `web/test/doctor-screen.test.tsx` (UI por estado + diálogo; MSW). |

### O que foi removido

- `web/src/ui/components/health.tsx` e imports do `Icon` / `Dialog` legados nessa tela.
- Classes `.stopped-page`, `.health-group`, `.health-row`, `.health-summary`, `.health-btn` e afins em `legacy.css`.

### Decisões tomadas

1. **Tabela única** — Mesma grade da proposta (`30px · 170px · 1fr · 150px · 170px`), máquina e repositório na ordem do domínio `ordered()`, sem agrupadores visuais duplicados.
2. **Verificando** — Enquanto `busy === health-check"`, checks ainda pendentes em `files`, `context` e `sprint` mostram situação “verificando” com pulso azul (agente), como no mockup.
3. **Bloqueio** — Mantida a regra atual: projeto inicializado com `!health.ok` troca qualquer rota do projeto pela tela Doctor; `/doctor` explícita também mostra a tela (inclusive tudo em dia).
4. **`files` / `--update-files`** — Copy e ações automáticas seguem o backend (`doctor.py`); nenhum texto “kit” na UI.
5. **Diálogo** — `HealthDialog` no DS (`shared/ui/ds/dialog.tsx`) com resumo compacto + mesma tabela da página.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Pendência obrigatória | `docs/design/screenshots/doctor-parado.png` |
| Falta o contexto | `docs/design/screenshots/doctor-contexto.png` |
| Primeira verificação | `docs/design/screenshots/doctor-primeira.png` |
| Em dia com avisos | `docs/design/screenshots/doctor-avisos.png` |
| Tudo em dia | `docs/design/screenshots/doctor-tudo-ok.png` |
| Verificando | `docs/design/screenshots/doctor-verificando.png` |
| Carregando | `docs/design/screenshots/doctor-carregando.png` |
| Erro de conexão | `docs/design/screenshots/doctor-erro.png` |
| Diálogo (avisos) | `docs/design/screenshots/doctor-dialogo-avisos.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → projeto com pendência do doctor ou /p/:pid/doctor
# Capturas: cd web && node scripts/capture-doctor.mjs
```

---

## Agente ao vivo (`LiveMockup` → rota `/p/:pid/c/:card/live`)

### Objetivo

Substituir `Live.tsx` e o CSS legado (`.live-*`) pela tela aprovada: faixa de status (agente rodando, concluído, erro), transcrição com ferramentas agrupadas, coluna fixa de 300 px (tarefas, arquivos, atividades), estados vazio, carregando, erro de API e **desconectado** (SSE) — com TanStack Query + Zod em `GET …/live` e componentes `shared/ui/ds`.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/live/` (`LivePage`, `LiveTranscript`, `LiveSidebar`, `LiveStatusStrip`, `LiveToolBlock`). |
| Dados | `liveQueryOptions` + chave `queryKeys.live`; histórico inicial via API e itens em tempo real no store (`studio.watch` / SSE). |
| OpenAPI | Rota tipada `GET /api/projects/{pid}/cards/{card}/live` (`LiveFeedOut`) em `fastapi_app.py`; schema Zod `liveFeed`. |
| UI | `Panel`, `Button`, `StatusChip`, `ActionBar`, `EmptyState`, `Skeleton`; transcrição alinhada à proposta (ícones, “agora”, Parar neutro com ícone vermelho). |
| Estilos | Classes `live-*` e utilitários de sessão `chat-agent-*` em `web/src/ui/styles.css` (sem `.live-hero` / `.live-grid` legados). |
| Catálogo | `web/.ladle/live.stories.tsx` e `web/scripts/capture-live.mjs`. |
| Testes | `web/test/live-screen.test.tsx` (MSW, um caso por estado); `tests/test_fastapi_api.py::test_card_live_openapi_shape`. |

### O que foi removido

- `web/src/ui/pages/Live.tsx` (~490 linhas, CSS classes `.live`, `.live-hero`, `.live-grid`, etc.).
- Blocos `.live-*` correspondentes em `web/src/ui/legacy.css` (mantidos apenas estilos de chat renomeados para `chat-agent-*`).

### Decisões tomadas

1. **Parar** — `Button` `variant="neutral"` com ícone `stop` em vermelho (`bad-ink`), como na proposta (não botão `danger` preenchido).
2. **Desconectado** — banner quando `connected === false` no store (mesmo sinal da barra de status do shell), sem bloquear a leitura do histórico já carregado.
3. **Query + SSE** — `liveQueryOptions` para loading/erro e bootstrap; o store continua recebendo eventos do agente para atualização ao vivo.
4. **`LiveToolBlock` compartilhado** — sessões (`chat.tsx`) reutilizam o mesmo componente com prop `compact`.
5. **OpenAPI explícito** — contrato documentado para o feed ao vivo (antes só via catch-all `/api/{path}`).

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Agente rodando | `docs/design/screenshots/aovivo-rodando.png` |
| Terminou | `docs/design/screenshots/aovivo-terminou.png` |
| Parou com erro | `docs/design/screenshots/aovivo-erro.png` |
| Sem execução | `docs/design/screenshots/aovivo-sem-execucao.png` |
| Carregando | `docs/design/screenshots/aovivo-carregando.png` |
| Desconectado | `docs/design/screenshots/aovivo-desconectado.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → /p/:pid/c/:card/live
# Capturas: cd web && node scripts/capture-live.mjs
```

---

## Notificações (`NotificationsMockup` → `/notifications` e popover do sino)

### Objetivo

Substituir `components/notifications.tsx` (popover legado com `localStorage` e `Icon`) pela tela cheia e o **popover do sino** da proposta: filtros Todas / Não lidas / Precisa de você, agrupamento por data ou projeto, marcar uma ou todas como lidas, badge âmbar ou vermelho no sino, estados vazio, carregando e erro — com TanStack Query + Zod em `GET /api/notifications` e `POST /api/notifications/read`.

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | `web/src/ui/pages/notifications/NotificationsPage.tsx` (rota `/notifications`). |
| Popover | `NotificationsBell` no `TopActions` (substitui o componente legado). |
| DS | `notification-row.tsx` — linha com faixa 3 px, ícone semântico e marcar como lida. |
| Domínio | `web/src/domain/notifications.ts` — filtros, agrupamento, texto do badge do sino. |
| Backend | `scripts/orchstudio/interface/notifications.py` — cards `you` / `blocked`, entregas com deploy em produção (14 dias), leitura em `notifications-read.json` no ORCH_HOME. |
| OpenAPI | `GET /api/notifications`, `POST /api/notifications/read` em `fastapi_app.py` e `openapi/orch-studio.openapi.json`. |
| Estilos | Blocos `notif-*` em `styles.css`; removido bloco `.notif-*` de `legacy.css`. |
| Catálogo | `web/.ladle/notifications.stories.tsx` e `web/scripts/capture-notifications.mjs`. |
| Testes | `web/test/notifications-screen.test.tsx`; `tests/test_fastapi_api.py::test_notifications_read`. |

### O que foi removido

- `web/src/ui/components/notifications.tsx` e chave `orch:notifications:cleared`.
- CSS legado `.notif-pop`, `.notif-item`, `.top-round` do bloco de notificações em `legacy.css`.

### Decisões tomadas

1. **Entregue (verde)** — Incluído para cards `done` com registro de deploy em produção nos últimos 14 dias (decisão em aberto da proposta: seguir o padrão proposto).
2. **Leitura no servidor** — IDs lidos em `ORCH_HOME/notifications-read.json`, não mais `localStorage`, para o mesmo estado em qualquer aba e alinhado à API.
3. **Badge do sino** — Contagem só para não lidas com `kind` diferente de `ok`; vermelho se houver `bad`, senão âmbar; ponto neutro quando só restam lidas parciais (incluindo entregas).
4. **Popover** — Até quatro não lidas, rodapé com contagem e **Ver todas** → `/notifications`; âmbar/verde/vermelho só no significado da linha, não em ações.
5. **Rota `/notifications`** — Página dedicada no shell global (sem projeto), como na proposta; atalho **G N** no sino.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Todas | `docs/design/screenshots/notificacoes-todas.png` |
| Não lidas | `docs/design/screenshots/notificacoes-nao-lidas.png` |
| Precisa de você | `docs/design/screenshots/notificacoes-precisa-de-voce.png` |
| Por projeto | `docs/design/screenshots/notificacoes-por-projeto.png` |
| Popover do sino | `docs/design/screenshots/notificacoes-popover-sino.png` |
| Vazio | `docs/design/screenshots/notificacoes-vazio.png` |
| Carregando | `docs/design/screenshots/notificacoes-carregando.png` |
| Erro | `docs/design/screenshots/notificacoes-erro.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → sino ou /notifications
# Capturas: cd web && npx ladle preview --port 61029 &  →  node scripts/capture-notifications.mjs
```

---

## Paleta de comandos ⌘K (`PaletteMockup` → sobreposta)

### Objetivo

Substituir a paleta legada embutida em `shell.tsx` (`Palette`, classes `.palette` e busca antiga na TopBar) pelo **CommandPaletteDialog** da proposta: aberta vazia com grupos (Esperam você, Ações, Ir para, Cards, Projetos, Studio), **busca** com resultados de arquivos/cards/conhecimento via API, ações **bloqueadas** com motivo, **nada encontrado**, **erro** de busca, navegação **↑↓ / Enter / Esc** e rodapé com versão — abrindo com **⌘K/Ctrl+K** e pelo campo de busca central da TopBar.

### O que mudou

| Área | Detalhe |
| --- | --- |
| UI | `web/src/ui/components/command-palette/CommandPaletteDialog.tsx` + estilos `cmd-pal-*` em `styles.css`. |
| Domínio | `web/src/domain/command-palette.ts` — montagem dos grupos e mapeamento da busca. |
| Backend | `scripts/orchstudio/interface/command_palette.py` — `GET /api/command-palette?q=&pid=` (arquivos git, cards, ADRs). |
| OpenAPI | `CommandPaletteResponse` em `schemas_api.py`, rota em `fastapi_app.py`. |
| Dados | TanStack Query `commandPaletteSearchQueryOptions`; decisões do topo via `useAttention()`; quadro via `useBoard()`. |
| Shell | TopBar mantém o botão central; `StudioApp` monta o diálogo pelo `chrome-store`. |
| Terminal | Diálogo “Abrir terminal” reutiliza overlay/linhas `cmd-pal-*` (sem classes `.palette` legadas). |
| Catálogo | `web/.ladle/command-palette.stories.tsx` e `web/scripts/capture-command-palette.mjs`. |
| Testes | `web/test/command-palette-screen.test.tsx`; `tests/test_fastapi_api.py::test_command_palette_search`. |

### O que foi removido

- Função `Palette` e markup legado em `web/src/ui/components/shell.tsx`.
- Blocos `.palette`, `.palette-item`, `.palette-why`, `.palette-input`, `.palette-list`, `.palette-foot` em `legacy.css`.

### Decisões tomadas

1. **Busca no servidor** — Com texto na busca, `GET /api/command-palette` devolve arquivos (árvore git), cards e ADRs que batem; lista estática continua no cliente (ações, navegação, projetos).
2. **Bloqueio de ações** — Mesmo `useWorkBlock` do menu Novo; texto curto na linha: “Analise o projeto antes”.
3. **Configurações** — Ação Studio abre Configurações na seção **Interface** (como o ícone de engrenagem na TopBar).
4. **Erro** — Falha na busca mostra faixa de alerta com “Tentar de novo” sem fechar a paleta; histórico local permanece visível quando existir.
5. **Overlay** — Fundo `#04060ccc` e diálogo 620px como no `PaletteMockup`; linhas de 40px, raio 10px, ícone 26px.

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Aberta | `docs/design/screenshots/paleta-aberta.png` |
| Buscando | `docs/design/screenshots/paleta-buscando.png` |
| Ações bloqueadas | `docs/design/screenshots/paleta-acoes-bloqueadas.png` |
| Nada encontrado | `docs/design/screenshots/paleta-nada-encontrado.png` |
| Erro na busca | `docs/design/screenshots/paleta-erro.png` |
| Navegação por teclado | `docs/design/screenshots/paleta-teclado.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → ⌘K ou clique na busca central
# Capturas: cd web && node scripts/capture-command-palette.mjs
```

---

## Configurações (`SettingsMockup` → sobreposta)

### Objetivo

Substituir `SettingsDialog`, `profile.tsx` e `models.tsx` legados (classes `.settings-*`, `.mode-card`, `.model-tile`, `switch` e `Segmented` antigos) pelo diálogo aprovado: navegação lateral com Perfil, Interface, Modelos e Fluxo dos agentes; overlay 900×600; campos com `color-scheme-dark` no tema claro; estados de **carregando**, **salvando**, **salvo**, **validação** e **erro ao salvar** — com TanStack Query + Zod nas rotas existentes (`GET/POST /api/profile`, `GET/POST /api/models`).

### O que mudou

| Área | Detalhe |
| --- | --- |
| Página | Pacote `web/src/ui/pages/settings/` — `SettingsDialog` e seções `SettingsProfileSection`, `SettingsInterfaceSection`, `SettingsModelsSection`, `SettingsFlowSection`. |
| DS | `Toggle`, `SettingsField`, `SettingsRow`; tabela de etapas com `DataTable`; `SegGroup` para idioma, escopo, modo de modelos. |
| Dados | `modelsQueryOptions` + chave `queryKeys.models`; perfil continua `profileQueryOptions`. |
| Estilos | Classes `settings-nav-btn` e `settings-row` em `styles.css`. |
| Shell | `StudioApp` importa o diálogo do pacote novo; `chrome-store` tipa `SettingsSection` a partir dele. |
| Catálogo | `web/.ladle/settings.stories.tsx` e `web/scripts/capture-settings.mjs`. |
| Testes | `web/test/settings-screen.test.tsx`, `web/test/ds/toggle.test.tsx` (MSW + estados da proposta). |

### O que foi removido

- `web/src/ui/components/profile.tsx`, `web/src/ui/components/models.tsx` e `SettingsDialog` embutido em `shell.tsx`.
- Blocos `.settings-*`, `.models`, `.mode-card`, `.model-tile`, `.step-list`, `.profile-*` e `.switch` usados só pelas configurações em `legacy.css`.

### Decisões tomadas

1. **Layout da proposta** — Nav 230 px, rodapé do perfil com Descartar / Salvar no git; versão `orch` no rodapé da nav (sem seção Sobre).
2. **Modelos** — `SegGroup` Automático / Fixo / Por etapa e tabela plana de etapas (labels de `STEP_LABEL`); escopo **Só para mim / Time · git** visível no diálogo global, como no mockup.
3. **Erro ao salvar** — Faixa `role="alert"` no perfil com mensagem da API e **Tentar de novo** (ex.: merge em andamento no git).
4. **Interface** — Preview de tema de código com classes `hljs` e inputs escuros no tema claro (`color-scheme-dark`).
5. **Fluxo** — Preferências `startOnCreate` e `autoContinue` em `prefs.ts` via `Toggle` do DS (sem `switch` legado).

### Capturas (PR)

| Estado | Arquivo |
| --- | --- |
| Perfil | `docs/design/screenshots/configuracoes-perfil.png` |
| Interface | `docs/design/screenshots/configuracoes-interface.png` |
| Modelos | `docs/design/screenshots/configuracoes-modelos.png` |
| Fluxo dos agentes | `docs/design/screenshots/configuracoes-fluxo.png` |
| Carregando | `docs/design/screenshots/configuracoes-carregando.png` |
| Erro ao salvar | `docs/design/screenshots/configuracoes-erro-salvar.png` |
| Validação | `docs/design/screenshots/configuracoes-validacao.png` |
| Salvo | `docs/design/screenshots/configuracoes-salvo.png` |
| Tema claro (interface) | `docs/design/screenshots/configuracoes-tema-claro.png` |

### Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → ícone Configurações ou ⌘,
# Capturas: cd web && node scripts/capture-settings.mjs
```

---

## Popovers and modals (`PopoversMockup` → shared DS)

### Goal

Standardize **menus, popovers, dialogs, and toasts** on the Radix + `cva` kit under `web/src/shared/ui/ds/`, replace scattered legacy (`.menu`, `.overlay`, `.dialog`, `split-button.tsx`, `common.tsx` Dialog/Toasts), and align with the approved mockup: project menu, New menu, card details/update, WL account menu, Doctor, plus existing command palette and Settings dialogs on shared primitives.

### What changed

| Area | Detail |
| --- | --- |
| DS | `menu.tsx`, `popover.tsx`, Radix `dialog.tsx`, `split-button.tsx`; `top-actions.tsx` uses Menu/Popover. |
| Overlays | `web/src/ui/overlays/` — `project-switcher.tsx`, `project-card-menu.tsx`, `update-rail-popover.tsx`, `update-about.tsx`, `about-dialog.tsx`. |
| Shell | `ProjectSwitcher` in the top bar; update on the rail via popover; `NewRailButton` / `NewButton` on the DS menu. |
| Toasts | `toast-stack.tsx` replaces legacy `Toasts`. |
| i18n | `overlay.ts` — UI keys (`overlay.*`); `api-errors.ts` + `resolve-api-message.ts` — stable API codes for pt-BR, en, es (no raw backend prose in overlays/toasts). |
| Migration | `Knowledge`, `Terminal`, `Refine`, `screens`, home, `git`, `Sessions`, `update.tsx` → DS `Dialog`. |
| Tests | `web/test/overlays-ds.test.tsx` — menu open/action/Esc, popover Esc, dialog Esc. |
| Catalog | `web/.ladle/popovers.stories.tsx`, `web/scripts/capture-popovers.mjs`. |

### Removed

- `web/src/ui/components/split-button.tsx`; `Dialog`/`Toasts` from `common.tsx`.
- `.overlay`, `.dialog*`, `.toasts`, `.menu*`, `.new-menu`, `.split-btn` in `legacy.css`; `.menu-item-ds` in `styles.css`.
- Monolithic `AboutDialog` in `update.tsx` (shared panel + popover/dialog).

### Decisions

1. **Project menu** — 48 px rows, branch on the right; “View all projects” uses the folder icon only (mockup).
2. **Rail update** — Popover with `UpdateAboutPanel`; status bar opens the same panel in a centered dialog.
3. **Destructive actions** — `MenuItem` `danger`; neutral-outline buttons with red icon (no filled red/blue primaries).
4. **WL avatar** — Transparent fill, white ring, initials `#c4b5fd` semibold.
5. **Palette & Settings** — Keep screen-specific dialogs; share Radix primitives and tokens only.

### Screenshots (PR)

| State | File |
| --- | --- |
| New menu | `docs/design/screenshots/popovers-menu-novo.png` |
| Project menu | `docs/design/screenshots/popovers-menu-projeto.png` |
| Account menu (WL) | `docs/design/screenshots/popovers-menu-conta.png` |
| Update (rail) | `docs/design/screenshots/popovers-atualizacao.png` |
| Card details | `docs/design/screenshots/popovers-detalhes-card.png` |
| Destructive confirm | `docs/design/screenshots/popovers-confirmar.png` |
| Toast | `docs/design/screenshots/popovers-toast.png` |

### How to validate

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build
cd .. && python3 -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python3 scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) python3 -m ruff check scripts tests && ORCH_HOME=$(mktemp -d) python3 -m pytest tests/ -q
# Manual: orch serve → New, project, account, rail update menus
# Screenshots: cd web && npm run ladle:build && node scripts/capture-popovers.mjs
```