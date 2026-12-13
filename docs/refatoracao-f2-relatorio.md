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

## Complemento F2 — dono por máquina, soft delete e pragmas (migração `003`)

### Regra de negócio do dono

- Cada pasta aberta no Orch Studio tem **um único dono** (e-mail Git em minúsculas), gravado só no banco global desta máquina (`~/.config/orch/orch.db`, tabela `open_projects`). O dono **não** vai para arquivos do repositório nem para o git do projeto.
- **Abrir** (ou reabrir) a mesma pasta: atualiza `opened_at` e restaura a linha se estava removida da lista; o **dono não muda**, mesmo que outro desenvolvedor esteja logado no Git nesta máquina.
- **Abrir sem identidade** (sem `user.email` no Git do projeto nem globalmente, sem `identity.json` nem perfil local): falha com mensagem em português pedindo `git config --global user.email`.
- Ordem de resolução da identidade ao abrir: `git -C <pasta> config`, Git global, `identity.json`, último perfil em `profiles`.

### Migração `003_open_projects_owner_soft_delete.sql`

| Coluna / objeto | Efeito |
| --- | --- |
| `owner` | `NOT NULL` + `CHECK (trim(owner) <> '')`; valores sempre em minúsculas |
| `removed_at` | `REAL` opcional; preenchido em **forget** (remoção lógica) |
| Trigger `open_projects_owner_immutable` | `UPDATE` que altera `owner` é rejeitado |
| Backfill (Python, antes do SQL) | Linhas com `owner` vazio recebem identidade da máquina (mesma lógica do `claim()`); se não houver identidade, `legacy@orch.sem-identidade` (preserva a linha; `claim()` ou reabrir com Git configurado corrige depois) |

### Soft delete (`forget`)

- **forget** não apaga a linha: define `removed_at`.
- Projetos com `removed_at` não entram em `list_open_projects`, na API `/api/projects` nem no espelho `projects.json` (com sync ativo).
- Reabrir a mesma pasta zera `removed_at` e mantém o dono original.

### Pragmas SQLite (`LocalDatabase` e runner de migrações)

Toda conexão aplica:

| PRAGMA | Valor |
| --- | --- |
| `journal_mode` | `WAL` |
| `foreign_keys` | `ON` |
| `busy_timeout` | `5000` (ms) |

### Geração dupla `projects.json`

Inalterada: com `ORCH_PROJECTS_JSON_SYNC=1` (padrão), o JSON lista apenas projetos **ativos** (`removed_at IS NULL`); fallback e importação seguem iguais.

### Reversão deste complemento

1. Reverter o PR no git (código volta à migração `002` e forget físico).
2. **Dados:** antes do revert, com sync ligado, `projects.json` reflete só ativos; para manter histórico de removidos, exporte `open_projects` completo do SQLite.
3. **Voltar só o esquema** (avançado): restaure backup de `orch.db` ou recrie `open_projects` sem `removed_at` e sem `CHECK` (perde removidos lógicos). Preferível restaurar backup feito antes da migração `003`.
4. Linhas com dono `legacy@orch.sem-identidade` podem ser corrigidas manualmente no SQLite ou abrindo o projeto com Git configurado e usando fluxos que respeitam o dono existente (não alteram dono válido).