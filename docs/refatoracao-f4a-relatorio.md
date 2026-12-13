# Fase F4a — FastAPI incremental e novos endpoints (relatório)

## Objetivo

Começar a migração do back-end do `orch serve` (porta 4317, pacote `orchstudio` 2.12.0) para **FastAPI + Pydantic v2**, sem alterar o comportamento do app React nem quebrar rotas `/api` existentes. Inclui contrato OpenAPI versionado, geração de schemas Zod 4 no `web/`, endpoints pedidos pelos mockups da home e da tela de projeto não encontrado, testes pytest e investigação sobre o **dono do card** (sem implementar F4b).

## Estratégia de migração (reversível)

| Camada | Papel |
| --- | --- |
| **FastAPI** (`fastapi_app.py`) | Terminação HTTP: host `127.0.0.1`, header `Host`, token `X-Orch-Token`, SSE `/api/projects/{pid}/stream`, estáticos do `interface/web`, documentação em `/api/docs` e `/api/openapi.json`. |
| **`Studio.get` / `Studio.post`** (`server.py`) | Continua sendo a **fonte da regra de negócio** e o roteador lógico de todas as rotas `/api` já existentes. |
| **`api_dispatch.py`** | Despacho e mapeamento de erros compartilhado entre FastAPI e (opcionalmente) o handler legado. |

**Padrão:** FastAPI na frente, **delegação rota a rota** — cada request entra no mesmo `Studio.get`/`post` de antes; só mudou o servidor HTTP (uvicorn em vez de `ThreadingHTTPServer`).

### Autenticação e token

- Igual à F3: token por sessão, só no link `#token=…` e no header `X-Orch-Token`.
- Ao subir o studio, o token é gravado em `$ORCH_HOME/studio-token` com permissão **600** (via `write_secret_file`). O `terminal-studio.json` do mod Claude Code também passa a usar o mesmo helper.

### Reverter esta fase

1. **Só o servidor HTTP:** `export ORCH_LEGACY_HTTP=1` e reinicie `orch serve` — volta o `ThreadingHTTPServer` antigo (mesmo `Studio`, mesmas rotas).
2. **Código:** reverter o PR no git; dependências FastAPI saem do `pyproject.toml`.

## Rotas HTTP

### Já servidas pelo FastAPI (via delegação a `Studio`)

Todas as rotas que o legado atendia em `Studio.get` / `Studio.post`, incluindo entre outras:

- `GET/POST /api/projects`, `GET/POST /api/projects/{pid}/…` (cards, git, health, sprints, sessions, knowledge, …)
- `GET /api/session`, `/api/folders`, `/api/profile`, `/api/models`, `/api/terminals`, `/api/update`, …
- `GET /api/projects/{pid}/stream` (SSE, implementação dedicada no FastAPI com o mesmo `LiveFeed`)

### Novas nesta fase (também em `Studio.get`/`post`)

| Método | Caminho | Descrição |
| --- | --- | --- |
| `GET` | `/api/attention` | Fila global do que precisa do usuário em todos os projetos abertos. |
| `GET` | `/api/projects/{pid}/locate` | Candidatos de pasta após movimento (nome + `git remote origin`). |
| `POST` | `/api/projects/{pid}/relocate` | Corpo `{ "path": "/novo/caminho" }` — atualiza `open_projects` mantendo **id** e **owner**. |

### Campos novos em `GET /api/projects/{pid}/summary`

Sem quebrar o front atual (campos extras no JSON):

| Campo | Significado |
| --- | --- |
| `findingsOpen` | Soma de `facts.findingsOpen` dos cards do quadro. |
| `lastActivityAt` | Maior `updatedAt` entre os cards. |
| `live` | `{ "card", "text" }` do card em `situation: agent`, ou `null`. |
| `doctorPending` | Quantidade de itens obrigatórios pendentes do `orch doctor`. |

### Ainda não migradas “de código” (próximas fases)

- Handlers legados duplicados em `make_handler` permanecem para `ORCH_LEGACY_HTTP=1`; a meta F4b+ é ir extraindo use cases tipados e removendo o roteador monolítico de `server.py`.
- OpenAPI documenta explicitamente os endpoints novos + `session`; o restante aparece como rotas catch-all delegadas (sem schema por operação ainda).

## Exemplos de resposta

### `GET /api/attention`

```json
{
  "projects": [{ "pid": "wallet-a1b2c3", "projectName": "wallet", "count": 2 }],
  "total": 2,
  "items": [
    {
      "pid": "wallet-a1b2c3",
      "projectName": "wallet",
      "card": "42",
      "title": "Extrato por período",
      "type": "feature",
      "phase": "specify",
      "kind": "decision",
      "ask": "Aprovar feature",
      "since": "2026-12-13T10:00:00-03:00",
      "ageSeconds": 3600,
      "href": "/p/wallet-a1b2c3/c/42"
    }
  ]
}
```

`kind` pode ser: `decision`, `failure`, `wait`, `workflow`, `project` (pasta ausente / não preparado), `doctor`.

### `GET /api/projects/{pid}/locate`

```json
{
  "candidates": [
    {
      "path": "/home/dev/code/wallet",
      "name": "wallet",
      "origin": "github.com:org/wallet",
      "score": 5,
      "reason": "mesmo remote origin"
    }
  ]
}
```

### `POST /api/projects/{pid}/relocate`

```json
{ "path": "/home/dev/new-path/wallet" }
```

Resposta: o mesmo objeto de projeto de `GET /api/projects` (com `path` atualizado e `owner` inalterado).

## OpenAPI e Zod 4

| Artefato | Caminho |
| --- | --- |
| Contrato OpenAPI | `openapi/orch-studio.openapi.json` |
| Geração Python | `python scripts/export_openapi.py` |
| Checagem CI (Python) | `python scripts/export_openapi.py --check` |
| Schemas Zod gerados | `web/src/infrastructure/openapi/schemas.generated.ts` |
| Geração web | `cd web && npm run openapi:zod` |
| Checagem CI (web) | `npm run openapi:check` |

O app **ainda não** importa os schemas gerados nos fetches (`schemas.ts` manual continua a anticorrupção). O `tsconfig` **exclui** `src/infrastructure/openapi` até a F4b+ ligar os tipos novos.

**Zod 4:** dependência `zod@^4` no `web/`; `schemas.ts` foi ajustado (`z.record(chave, valor)` e `satisfies z.ZodType<…>`).

## Testes

- `tests/test_fastapi_api.py` — atenção, summary, locate, relocate, token 600, paridade de `/api/session` com handler legado.
- `tests/test_server.py` — suite existente inalterada (handler legado direto).
- Sempre `ORCH_HOME` temporário nos testes.

```bash
ORCH_HOME=$(mktemp -d) python3 -m pytest tests/test_fastapi_api.py -q
```

## Investigação: dono do card (F4b, não implementado)

### O que o front-end chama de `owner` / `ownerName` / `initials`

No quadro e em Sprints, o dono **não** vem de um arquivo único “dono do card”. O fluxo atual:

1. **`specs/<card>/.state/events.jsonl`** — no evento `type: "create"`, o campo **`user`** (e-mail git, minúsculo) vem do `Identity.stamp()` ao gravar o evento; o campo **`actor`** é o `user.name` do git no momento da criação.
2. **`.orch/team.json`** (no repositório, versionado no git quando commitado) — mapa `users[email].name` para exibir `ownerName`; clientes/terminais também são registrados aqui.
3. **Código que monta o dono na API do studio** — `sprint_report._card` e `claude_mod/pane.board` leem o evento `create` e fazem `owner = created["user"]`, `ownerName` = `team[owner].name` ou `created["actor"]`.

Ou seja: a fonte canônica hoje é o **primeiro evento `create` em `events.jsonl`**, enriquecido com **`team.json`**.

### Isso viaja pelo git?

| Dado | Caminho | Git |
| --- | --- | --- |
| Evento `create` com `user` | `specs/<card>/.state/events.jsonl` | Sim, se o time commitar `.state` (não é ignorado pelo template padrão do orch; fica sob `specs/`). |
| Nome exibido | `.orch/team.json` | Sim, quando commitado (README documenta o arquivo). |
| Dono do **projeto** no studio | SQLite `open_projects.owner` / `projects.json` | **Não** — é local da máquina (`ORCH_HOME`), distinto do dono do **card**. |

### Implicação para F4b

- A projeção no banco do projeto deve usar **`user` do evento `create`** (e-mail git) como criador canônico, alinhado ao que Sprints já mostra.
- Teste de clone em máquina zerada depende de **`events.jsonl` (+ opcionalmente `team.json`)** estarem no repositório remoto.
- Hoje não há campo `owner` nos artefatos markdown do card; apenas telemetria/eventos.

## Arquivos principais tocados

- `scripts/orchstudio/interface/fastapi_app.py`, `api_dispatch.py`, `attention.py`, `schemas_api.py`
- `scripts/orchstudio/interface/server.py` — rotas novas, `serve()` com uvicorn, `ORCH_LEGACY_HTTP`
- `scripts/orchstudio/infrastructure/workspace.py` — `relocate`, `write_secret_file`
- `scripts/orchstudio/infrastructure/project_locate.py`
- `scripts/export_openapi.py`, `openapi/orch-studio.openapi.json`
- `web/package.json`, `web/src/infrastructure/schemas.ts` (Zod 4), `web/scripts/generate-openapi-zod.mjs`
- `.github/workflows/ci.yml` — checagens OpenAPI
- `tests/test_fastapi_api.py`

## CI

Ruff, pytest, Biome, Vitest, build Vite e checagens OpenAPI (Python + Zod gerado) devem permanecer verdes no GitHub Actions. `.gitlab-ci.yml` não foi alterado.