# Fase F1 — Vite 8 + Vitest (relatório)

## Objetivo

Migrar o build do front-end web de esbuild (`build.mjs`) para **Vite 8** e os testes de **node:test/tsx** para **Vitest**, sem alteração visual ou de comportamento da interface.

## Testes (contagem)

| Momento | Runner | Testes |
| --- | --- | --- |
| Antes (main, F0) | `tsx --test test/*.test.ts` (node:test) | **55** |
| Depois (F1) | `vitest run` | **55** |

Arquivos de teste: 12 (`web/test/*.test.ts`).

## O que mudou

### Build e dev

- Removidos `web/build.mjs`, `esbuild` e `tsx` (dependências e scripts).
- Adicionados `vite@^8.4.2`, `vitest@^5.1.2`, `@vitejs/plugin-react`.
- Novo `web/vite.config.ts`:
  - `npm run build` → saída em `scripts/orchstudio/interface/web` com `assets/app.js`, `assets/app.css`, `index.html`, ícones na raiz e `__init__.py` (contrato do `orch serve`).
  - `npm run dev` → Vite na porta **5173** com proxy de **`/api`** para `http://127.0.0.1:4317` (`changeOrigin`, `ws: true` para SSE/EventSource e eventual WebSocket).
- `web/index.html` aponta para `/src/main.tsx` (Vite injeta CSS/JS no build).

### Testes

- Imports `node:test` trocados por `vitest` nos 12 arquivos; asserções com `node:assert/strict` mantidas.
- Script `test`: `vitest run`.

### Documentação

- `web/README.md` e `README.md` (seção Orch Studio): comandos dev/build/test atualizados.

### CI

- `.github/workflows/ci.yml` inalterado: continua `npm run lint`, `typecheck`, `test`, `build` em `web/`.

### Verificação local

- `npm run build`, `npm test`, `npm run typecheck`, `npm run lint` em `web/`.
- `python3 -m pytest tests/test_server.py` — API e servidor HTTP do studio.

## Como rodar

```bash
cd web
npm ci

# Terminal 1: backend
orch serve   # porta 4317

# Terminal 2: front com proxy /api
npm run dev  # http://localhost:5173

npm run build   # artefatos em ../scripts/orchstudio/interface/web
npm test
npm run typecheck
npm run lint
```

Para servir só o build pelo Python (sem Vite): `npm run build` e `orch serve` — mesma origem que antes.

## Reversão

Reverter este PR restaura `build.mjs`, esbuild/tsx e os imports `node:test`; o histórico git preserva o caminho de rollback.