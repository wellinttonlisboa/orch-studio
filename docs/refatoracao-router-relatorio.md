# Fase Router — TanStack Router, Query e Zustand (relatório)

## Objetivo

Substituir o roteador HTTP próprio (`web/src/ui/router.tsx`) por **TanStack Router** (rotas tipadas e mesmos caminhos de URL) e as leituras HTTP repetidas por **TanStack Query** com validação **Zod** (`schemas.ts` / OpenAPI). Estado de interface (paleta, configurações, sobre, notificações) passou para **Zustand**. Sem mudança visual; comportamento do `orch serve` (porta 4317, fallback `index.html`) preservado.

## O que mudou

### Navegação

| Antes | Depois |
| --- | --- |
| `history.pushState` + `parse()` + `useRoute` em `router.tsx` | Árvore em `web/src/ui/router/tanstack-tree.tsx`, `RouterProvider` em `main.tsx` |
| `Link` / `navigate` / `href` no mesmo arquivo | `web/src/ui/router/hrefs.ts`, `navigation.tsx`, `types.ts` |
| `App.tsx` montava as telas | `StudioApp.tsx` (shell + `Outlet` implícito por rota) |

O modelo `Route` legível pelo shell foi mantido via `parseRoute(pathname, search)` alimentado pelo estado do TanStack Router — as telas continuam ramificando por `route.name`.

### Dados

| Antes | Depois |
| --- | --- |
| `Studio.store` com projetos, quadro, cards, health, profile, summaries, knowledge, version | `Studio.store` só com **live**, **connected**, **busy**, **toasts**, **locked** |
| `studio.loadProjects()`, `loadBoard()`, … gravando no store | `queryClient.fetchQuery` / `invalidateQueries` em `application/studio.ts` |
| `useStudioState` para dados HTTP | Hooks em `ui/context.tsx`: `useProjects`, `useBoard`, `useCardDetail`, `useProjectHealth`, etc. |

Arquivos novos: `web/src/infrastructure/query/{keys,options,client}.ts`.

### UI (Zustand)

`web/src/ui/chrome-store.ts`: paleta ⌘K, diálogo de configurações, sobre e flag de notificações (rota reservada `/notifications`).

### Removido

- `web/src/ui/router.tsx` (roteador manual)
- Leituras HTTP duplicadas no `Store` da aplicação

### Testes

- `web/test/router.test.ts` — parse e `href`
- `web/test/projects-query.test.tsx` — Query + Zod
- `web/e2e/navigation.spec.ts` — Playwright (**skip** por padrão; `ORCH_STUDIO_E2E=1` com app rodando)

## Mapa de rotas

### Telas em produção hoje (URLs inalteradas)

| Tela | Rota |
| --- | --- |
| Projetos (home) | `/` |
| Início do projeto / kanban | `/p/:pid` |
| Novo card (diálogo) | `/p/:pid/new?sprint=` |
| Doctor bloqueando | qualquer `/p/:pid` com `health.ok === false` (e rota explícita abaixo) |
| Card · jornada | `/p/:pid/c/:card/:tela?step=` |
| Agente ao vivo | `/p/:pid/c/:card/live` |
| Revisão | `/p/:pid/c/:card/review?s=&layer=&file=` |
| Sprints | `/p/:pid/sprints[/:id]` |
| Arquivos / git | `/p/:pid/files?path=` ou `?panel=git&change=&commit=` |
| Sessões | `/p/:pid/sessions[/:id]` |
| Conhecimento | `/p/:pid/knowledge?tab=` |
| Terminal | `/terminal?view=journal&term=` |

### Reservadas (mockups aprovados; mesma UI até o redesign)

| Tela | Rota | Comportamento atual |
| --- | --- | --- |
| Splash | `/splash` | Igual `/` (projetos) |
| Erro de conexão | `/connection-error` | Empty dedicado |
| Configurações | `/settings?section=` | Projetos + abre configurações (Zustand) |
| Notificações | `/notifications` | Projetos + abre painel de notificações |
| Doctor (explícito) | `/p/:pid/doctor` | Força tela Doctor quando `health` exige |
| Não encontrado | qualquer path não mapeado | Empty “Página não encontrada” |

Overlays (paleta, configurações, sobre) continuam **sem rota obrigatória**; as rotas acima existem para deep link e fases seguintes.

### Query keys (TanStack Query)

| Key | Endpoint |
| --- | --- |
| `['orch','session']` | `GET /api/session` |
| `['orch','projects']` | `GET /api/projects` |
| `['orch','profile', pid]` | `GET /api/profile` |
| `['orch','health', pid]` | `GET /api/projects/:pid/health` |
| `['orch','summary', pid]` | `GET /api/projects/:pid/summary` |
| `['orch','board', pid]` | `GET /api/projects/:pid/cards` |
| `['orch','card', pid, card]` | `GET /api/projects/:pid/cards/:card` |
| `['orch','knowledge', pid]` | `GET /api/projects/:pid/knowledge` |

## Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm run test && npm run build
python -m pip install -e ".[dev]"
ORCH_HOME=$(mktemp -d) python scripts/export_openapi.py --check
ORCH_HOME=$(mktemp -d) pytest -q
# E2E opcional (com vite ou orch serve):
# cd web && ORCH_STUDIO_E2E=1 npx playwright test
```

Manual: `orch serve` → abrir link com `#token=` → navegar entre projetos, card, terminal; usar voltar do navegador e recarregar em rotas profundas (`/p/.../c/.../review`).

## Como reverter

1. **Git:** reverter o PR; restaura `router.tsx` e o carregamento via `Studio.store`.
2. **Dependências:** remover `@tanstack/react-router`, `@tanstack/react-query`, `zustand` (e Playwright/MSW se não usados em outro lugar) de `web/package.json`.

## Pendências para as telas (redesign)

| Tópico | Notas |
| --- | --- |
| Splash animada | Rota `/splash` reservada; hoje redireciona visualmente para projetos |
| Home / kanban novos | Trocar `HomePage` + `board.tsx` mantendo rotas `/p/:pid` |
| Overlays com URL | Opcional: sincronizar paleta/configurações com search params |
| Schemas OpenAPI gerados | Continuar migrando fetches de `schemas.ts` manual para `schemas.generated.ts` quando o CI incluir o diretório |
| E2E no CI | Subir `orch serve` fixture ou build estático + Playwright com `ORCH_STUDIO_E2E=1` |
| Code-splitting | Bundle único `app.js` cresceu (~TanStack); avaliar lazy routes na fase de telas |

## Arquivos principais

- `web/src/main.tsx`, `web/src/ui/StudioApp.tsx`, `web/src/ui/router/*`
- `web/src/infrastructure/query/*`, `web/src/ui/chrome-store.ts`
- `web/src/application/studio.ts`, `web/src/ui/context.tsx`
- `web/test/router.test.ts`, `web/test/projects-query.test.tsx`