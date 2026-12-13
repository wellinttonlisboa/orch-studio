# Fase F4b — Projeção SQLite, dono do card e sprints globais (relatório)

## Objetivo

Materializar no **SQLite do projeto** (`<repo>/.orch/orch.db`) a visão de leitura do Orch Studio (quadro/kanban, resumo do projeto, sprints), mantendo **arquivos em git** (`specs/`, `.orch/` exceto `orch.db` e cache) como transporte. Mover **sprints** para o banco global do terminal (`~/.config/orch/orch.db`), com referências gravadas nos cards. Garantir **dono do card** canônico (e-mail git) nos artefatos e nos eventos.

## O que mudou

### Projeção no banco do projeto

Novo módulo `infrastructure/studio_projection.py` com versão `PROJECTION_VERSION = 1` e tabelas:

| Tabela | Conteúdo |
| --- | --- |
| `cards` | Resumo JSON do quadro (mesmo contrato de `GET /api/projects/{pid}/cards`) + colunas `owner`, sprint, `updated_at` |
| `pending_decisions` | Decisões/perguntas abertas derivadas do gate e de `ListQuestions` |
| `agent_runs` | Execuções de workflow (`workflow.jsonl`) |
| `cost_daily` | Custo agregado por dia (`activity_completed.cost`) |

- **Rebuild idempotente:** `RebuildStudioProjection` / `orch index` / pós-comando (`_refresh_index`) e cada `StudioQueries.board()` reconstrói a projeção a partir dos arquivos (equivalente ao antigo “varrer specs/”, porém persistido nas tabelas acima).
- **Métricas:** o índice legado (`SqliteMetricsStore`) continua no mesmo `orch.db`; o rebuild de métricas substitui o arquivo e a projeção é reconstruída em seguida.

Endpoints que passam pela projeção (contrato OpenAPI inalterado):

- `GET /api/projects/{pid}/cards` (kanban)
- `GET /api/attention` (via `board()`)
- `GET /api/projects/{pid}/summary` (`costByDay` / `costBefore` via `cost_daily`)
- Relatórios de sprint continuam chamando `studio.board()` (agora projetado)

### Dono do card

- **Criação:** `CreateTask` grava `owner` (e-mail git, minúsculo) no frontmatter de `spec.md` e referência da sprint.
- **Canônico na projeção:** `infrastructure/card_owner.py` resolve dono na ordem: frontmatter → último evento `owner` → evento `create` → primeiro autor git em `specs/<card>/`.
- **Backfill:** durante o rebuild, cards sem `owner` no arquivo recebem derivação + escrita no frontmatter (idempotente).
- **Reatribuição:** `application/use_cases/card_owner.py` (`ReassignCardOwner`) — evento `type: owner` em `events.jsonl` + atualização do frontmatter.

Investigação F4a: [refatoracao-f4a-relatorio.md](./refatoracao-f4a-relatorio.md).

### Sprints globais

- Migração SQL **`004_global_sprints.sql`** — tabela `sprints` em `~/.config/orch/orch.db`.
- `GlobalSprintStore` substitui leitura/escrita em `.orch/sprints.json`; migração única do JSON legado para o global e **remoção do arquivo**.
- Cards guardam `sprint_id`, `sprint_name`, `sprint_start`, `sprint_end` no frontmatter; ao indexar, sprints referenciadas entram no global (`upsert_many`).
- **Sem leitura dupla:** `ManageSprints` usa apenas o store global.

## Migrações

| Versão | Banco | Arquivo |
| --- | --- | --- |
| 004 | Global (`ORCH_HOME/orch.db`) | `004_global_sprints.sql` |
| — | Projeto (`projection_meta.version`) | rebuild quando `PROJECTION_VERSION` mudar |

Pragmas (global e projeto): `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.

## Como validar

```bash
# Testes F4b e suíte
python3 -m pytest tests/test_f4b_projection.py tests/test_migrations.py -q
python3 -m pytest tests/ -q

# Fluxo manual
ORCH_HOME=~/.config/orch orch sprint add
orch new 1 --type feature --title Teste
orch index
sqlite3 .orch/orch.db "SELECT id, owner, sprint_id FROM cards"
sqlite3 ~/.config/orch/orch.db "SELECT id, name, start_date, end_date FROM sprints"
```

Clone/cópia: `tests/test_f4b_projection.py::F4bCloneTest` — projeto copiado + `ORCH_HOME` zerado, rebuild e paridade do quadro/dono/sprints.

## Como reverter

1. **Git:** reverter o PR; restaura leitura direta de arquivos em `StudioQueries.board()` e `JsonSprintStore`.
2. **Dados:** sprints já migradas permanecem no `orch.db` global; opcionalmente recriar `.orch/sprints.json` a partir de `SELECT` na tabela `sprints` (script manual; não incluído nesta fase).
3. **Projeção:** apagar tabelas `cards`, `pending_decisions`, `agent_runs`, `cost_daily`, `projection_meta` no `.orch/orch.db` do projeto — o app volta a funcionar lendo arquivos se o código legado for restaurado.

## Pendências (próximas fases)

| Fase | Tópico |
| --- | --- |
| D5 | Ingestão incremental da projeção (evitar rebuild completo a cada `board()`) |
| D6 | Settings no banco global |
| D7 | UTC consistente em timestamps da projeção |
| — | Renomear produto/arquivos (2.13.0, ver `docs/relatorio-rename-orch-studio-2.13.md`) |
| — | Endpoint CLI/API público para `ReassignCardOwner` (use case já existe) |

## Arquivos principais

- `scripts/orchstudio/infrastructure/studio_projection.py`, `global_sprints.py`, `card_owner.py`
- `scripts/orchstudio/application/use_cases/projection.py`, `card_owner.py`
- `scripts/orchstudio/infrastructure/migrations/004_global_sprints.sql`
- `scripts/orchstudio/infrastructure/local_db.py` (CRUD sprints)
- `scripts/orchstudio/interface/container.py`, `cli.py`
- `tests/test_f4b_projection.py`, `tests/sprint_fixture.py`