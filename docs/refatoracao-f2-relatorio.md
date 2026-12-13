# Fase F2 — Migrações SQLite e projetos abertos (relatório)

## Objetivo

Introduzir migrações SQL versionadas no banco local do terminal (`~/.config/orch/orch.db`) e mover a lista de projetos abertos de `projects.json` para o SQLite, com gravação dupla durante a transição. Sem mudança visual nem de contrato das rotas `/api`.

## Esquema

### Controle de versão

| Tabela | Colunas |
| --- | --- |
| `schema_migrations` | `version` (INTEGER PK), `applied_at` (TEXT ISO UTC) |

### Tabelas existentes (migração `001_local_baseline.sql`)

Inalteradas em comportamento: `health_runs`, `health_checks`, `terminal_commands`, `profiles` (mesmo layout que antes do `CREATE TABLE IF NOT EXISTS` embutido em `local_db.py`).

### Nova tabela (migração `002_open_projects.sql`)

| Coluna | Tipo | Notas |
| --- | --- | --- |
| `id` | TEXT PK | identificador do projeto no studio |
| `name` | TEXT | nome da pasta |
| `path` | TEXT UNIQUE | caminho absoluto |
| `opened_at` | REAL | unix timestamp |
| `owner` | TEXT | e-mail (git) de quem abriu |
| `owner_name` | TEXT | nome exibido |

Índice: `open_projects_opened` em `opened_at DESC`.

## Migrações

- Arquivos em `scripts/orchstudio/infrastructure/migrations/*.sql`, prefixo numérico (`001_…`, `002_…`).
- Runner: `scripts/orchstudio/infrastructure/migrations.py` → `run_migrations(path)`.
- Aplicadas na **primeira conexão** de `LocalDatabase` (servidor, doctor, perfil, terminais, registro de projetos).
- Cada arquivo roda em **transação** (`BEGIN IMMEDIATE`); versão registrada só após sucesso.
- **Idempotente**: reaplicar não altera o banco; migrações usam `IF NOT EXISTS`.
- Banco **já existente** (só com tabelas de saúde/perfil/terminal): `001` não apaga dados; `002` só adiciona `open_projects`.

## Projetos abertos: leitura, importação e gravação dupla

| Etapa | Comportamento |
| --- | --- |
| Importação inicial | Se `open_projects` está vazio e existe `projects.json` válido, importa uma vez na criação de `ProjectRegistry`. |
| Leitura | Prioridade: SQLite. Se o banco falhar (`sqlite3.Error`), fallback para `projects.json`. |
| Gravação | Escreve no SQLite; se `ORCH_PROJECTS_JSON_SYNC` estiver ativo **ou** o SQLite falhar, também atualiza `projects.json`. |

### Flag de troca definitiva

| Variável | Padrão | Efeito |
| --- | --- | --- |
| `ORCH_PROJECTS_JSON_SYNC` | `1` | Gravação dupla (banco + JSON). |

**Como confirmar a troca** (depois de validar que o studio lista e abre projetos normalmente):

```bash
export ORCH_PROJECTS_JSON_SYNC=0
# reinicie orch serve / sessões que usem o studio
```

Com `0`, novas alterações vão só para o banco. O arquivo `projects.json` antigo pode ser arquivado manualmente; não é apagado automaticamente.

### Reversão desta fase (código)

1. Reverter o PR no git.
2. O `projects.json` espelhado durante a transição continua utilizável pelo código anterior.
3. Opcional: copiar linhas de `open_projects` de volta para JSON (consulta SQLite) se tiver desligado o sync antes do revert.

### Reversão operacional (dados)

- Enquanto `ORCH_PROJECTS_JSON_SYNC=1` (padrão), JSON e banco permanecem alinhados.
- Para voltar a usar só JSON sem reverter código: pare o studio, copie o conteúdo de `open_projects` para `projects.json`, restaure versão antiga do orch.

## Testes

Novo arquivo `tests/test_migrations.py`:

- migração do zero e reaplicação idempotente;
- preservação de `health_runs` em banco pré-existente;
- importação de `projects.json` (ausente, vazio, corrompido);
- gravação dupla e `ORCH_PROJECTS_JSON_SYNC=0`;
- fallback de leitura e gravação com banco indisponível (mock).

Todos os testes usam diretório temporário (`ORCH_HOME` / `tempfile`), nunca `~/.config/orch`.

Suite completa: `pytest`, `ruff`, Biome/Vitest no CI existente.

## Arquivos principais

- `scripts/orchstudio/infrastructure/migrations.py`
- `scripts/orchstudio/infrastructure/migrations/001_local_baseline.sql`
- `scripts/orchstudio/infrastructure/migrations/002_open_projects.sql`
- `scripts/orchstudio/infrastructure/local_db.py` — migrações + CRUD `open_projects`
- `scripts/orchstudio/infrastructure/workspace.py` — `ProjectRegistry`, `projects_json_sync_enabled`
- `scripts/orchstudio/interface/server.py` — repassa `env` ao registro
- `pyproject.toml` — empacota `migrations/*.sql`

## Como validar localmente

```bash
python3 -m pip install -e ".[dev]"
python3 -m ruff check scripts tests
python3 -m pytest tests/test_migrations.py -v
python3 -m pytest -q

cd web && npm ci && npm run lint && npm run test && npm run build
ORCH_HOME=$(mktemp -d) orch serve   # porta 4317; abrir/fechar projetos no studio
```