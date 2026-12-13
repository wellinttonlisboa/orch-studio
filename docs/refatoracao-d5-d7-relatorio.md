# Fase D5-D7 — Camada de dados (relatório)

## Objetivo

Ingestão incremental da projeção do studio, configurações locais no SQLite global e timestamps canônicos em UTC (sufixo `Z`), sem leitura dupla de JSON legado e sem mudança visual na UI.

## O que mudou

### D5 — Ingestão incremental (`studio_projection`)

- Tabela `projection_sources` (caminho relativo, `mtime_ns`, `size`, digest SHA-256, `card_id`).
- `SyncStudioProjection` / `board()` chamam `StudioProjectionStore.sync()` em vez de reconstruir tudo a cada leitura.
- Rebuild completo (`orch index`, `RebuildStudioProjection`, versão `PROJECTION_VERSION` desatualizada ou banco vazio) permanece equivalente e idempotente.
- Cards removidos de `specs/` são excluídos das tabelas de projeção; alteração em `.orch/team.json` reprocessa todos os cards.
- `PROJECTION_VERSION` passou para **`3`**.

### D6 — Settings no banco global

- Migração **`006_machine_settings.sql`**: tabela `machine_settings` em `~/.config/orch/orch.db`.
- Import único (hook na migração 006) e remoção dos arquivos:
  - `models.json`, `models-available.json`, `identity.json`, `terminal-studio.json`, `projects.json`
- Leitura/escrita apenas via `MachineSettingsStore` / `LocalDatabase` (`FileIdentityStore`, `JsonModelSettings`, terminal do mod Claude).
- `ProjectRegistry` grava e lê só o SQLite (sem espelho em `projects.json`).

### D7 — UTC

- `SystemClock.now()` e novos registros usam ISO 8601 UTC com sufixo `Z` (`domain/timeutil.py`).
- Migração **`007_utc_timestamps.sql`** + hook: `open_projects.opened_at` / `removed_at` em texto UTC; normalização de `ts` em `health_runs`, `terminal_commands`, `profiles`, `sprints`, `schema_migrations`.
- Rebuild da projeção normaliza `updatedAt` nos resumos e migra linhas JSONL em `specs/*/.state/*.jsonl` quando necessário (`utc_files.py`).

## Migrações

| Versão | Banco | Arquivo / efeito |
| --- | --- | --- |
| 006 | Global (`ORCH_HOME/orch.db`) | `006_machine_settings.sql` + import JSON legado |
| 007 | Global | `007_utc_timestamps.sql` + conversão UTC em `open_projects` e colunas `ts` |
| — | Projeto (`projection_meta.version`) | **`3`** — rebuild quando mudar; `projection_sources` nova |

## Como validar

```bash
python3 -m pytest tests/test_d5_d7.py tests/test_f4b_projection.py tests/test_migrations.py -q
python3 -m pytest tests/ -q
cd web && npm run test && npm run openapi:check
python3 scripts/export_openapi.py --check
```

Comparar incremental vs full: `tests/test_d5_d7.py::D5IncrementalProjectionTest::test_incremental_matches_full_rebuild`.

## Como reverter

1. **Git:** reverter o PR; restaura JSON em `~/.config/orch` e rebuild completo em cada `board()` se necessário.
2. **Dados:** export manual possível com `SELECT key, value_json FROM machine_settings`; projeção pode ser apagada (tabelas `cards`, `projection_sources`, etc.) e reconstruída com `orch index`.
3. **Migrações 006/007:** não há downgrade automático; backup de `orch.db` antes de atualizar.

## Pendências (próxima fase)

| Tópico | Notas |
| --- | --- |
| Router no front-end | Separar rotas React do bundle legado (`web/`) |
| Endpoint `ReassignCardOwner` | Use case já existe (F4b) |
| Docs/README | Ainda mencionam caminhos `.json` antigos em alguns parágrafos históricos |

## Arquivos principais

- `scripts/orchstudio/infrastructure/studio_projection.py`, `projection_sources.py`, `utc_files.py`, `machine_settings.py`
- `scripts/orchstudio/infrastructure/migrations/006_machine_settings.sql`, `007_utc_timestamps.sql`
- `scripts/orchstudio/application/use_cases/projection.py`
- `scripts/orchstudio/domain/timeutil.py`
- `tests/test_d5_d7.py`