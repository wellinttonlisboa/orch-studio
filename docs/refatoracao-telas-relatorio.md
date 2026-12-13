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
| Home redesenhada | Próxima tela na ordem da proposta. |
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