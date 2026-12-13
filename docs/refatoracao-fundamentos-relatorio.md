# Fundamentos do design — relatório (Orch Studio)

## Objetivo

Introduzir a **fonte visual aprovada** (proposta versionada), os **tokens** Tailwind v4, os **ícones** e os **14 componentes compartilhados** do catálogo, e ligar o **shell** (TopBar 64 px + rail) ao router — **sem migrar as telas de conteúdo** ainda.

## O que mudou

### Referência versionada

- `docs/design/proposta-telas.tsx` — cópia fiel da proposta aprovada (`grok/canvas`, estilos inline). **Não entra no build** do Vite.

### Tokens (`web/src/ui/styles.css` + `:root` em `legacy.css`)

| Token Tailwind | Hex (escuro) | Uso |
| --- | --- | --- |
| `bg` | `#070a16` | Fundo |
| `rail` | `#0b1020` | Rail |
| `panel` / surface | `#151c36` | Superfície |
| `panel-2` | `#1a2240` | Painel 2 |
| `raised` | `#1c2444` | Elevado / segmento ativo |
| `line` | `#2e3860` | Borda |
| `line-2` | `#3a4570` | Linha 2 |
| `statusbar` | `#0a0e1d` | Barra de status |
| `text` / `text-2` | `#f7f8fc` / `#e3e7f3` | Texto |
| `muted` / `faint` | `#c5cbe0` / `#b4bcd6` | Rótulos / metadados |
| `you` / `you-ink` | `#f5a524` / `#f5c46a` | Precisa de você |
| `ok-ink` | `#86efac` | Concluído |
| `bad-ink` | `#fca5a5` | Erro |
| `agent-ink` | `#93c5fd` | Status (nunca em ações) |
| `violet` / `violet-2` | `#8b7bff` / `#5b6cff` | Ação principal |

**Tema claro:** `html[data-theme="light"]` em `styles.css` e `prefs.ts` (`AppTheme`). Campos `input` / `select` / `textarea` e `.color-scheme-dark` mantêm **color-scheme escuro** no tema claro, como na proposta.

### Ícones (`web/src/shared/ui/icons/`)

- Traço **1.5**, pontas e junções arredondadas, paths extraídos da proposta (`Ico` + catálogo `EX`).
- `OrchMark` — 36 px no rail e na barra.
- `term` — path legado preservado: `M4 6l6 6-6 6M13 18h7`.
- `web/src/ui/icons.tsx` **permanece** enquanto as telas antigas importam `Icon`; o **shell** e o **DS** usam `DsIcon`.

### Componentes compartilhados (`web/src/shared/ui/ds/`)

Implementação com **cva**, Radix (ToggleGroup no SegGroup, primitivos existentes no que couber) e testes Vitest em `web/test/ds/`.

| Proposta (catálogo) | Código | Notas |
| --- | --- | --- |
| `Button` | `ds/button.tsx` | `primary`, `you`→`attention`, `neutral`, `ghost`, `destructive`; 36 e 32 px |
| `IconButton` | `ds/icon-button.tsx` | 36/32; aberto = fundo branco, ícone `#4338ca` |
| `TopActions` | `ds/top-actions.tsx` | Doctor, sino, **Configurações**, menu conta (tema escuro/claro/sistema) |
| `SegGroup` | `ds/seg-group.tsx` | 36 px, raio 10, gap 8, ativo `#1c2444` |
| `FilterField` | `ds/filter-field.tsx` | Placeholder “Buscar ou filtrar…”, Filtros e tokens |
| `PeopleCombo` | `ds/people-combo.tsx` | Multi-seleção, “Eu” primeiro, teclado, tokens resumidos |
| `StatusChip` | `ds/status-chip.tsx` | Faixa 3 px; âmbar para “Precisa de você” |
| `TypeChip` | `ds/type-chip.tsx` | Só `feature`, `bug`, `hotfix` |
| `Card` / KPI | `ds/kpi-card.tsx` | Neutro + faixa 3 px |
| `ListRow` / tabela | `ds/data-table.tsx` | Cabeçalho + linhas |
| `PageHead` / `Panel` | `ds/page-head.tsx`, `panel.tsx` | Cabeçalhos de página e painel lateral |
| `Toast` | `ds/toast.tsx` | Aviso curto |
| `EmptyState` / `Skeleton` | `ds/empty-state.tsx`, `skeleton.tsx` | |
| `Kbd` / `Count` / `ProgressBar` | `ds/kbd.tsx`, `count.tsx`, `progress-bar.tsx` | Auxiliares do catálogo |

**Regras de cor** (tones em `ds/tones.ts`): âmbar só para ação do usuário; vermelho erro; azul status; verde concluído; neutro totais.

### Shell (`web/src/ui/components/shell.tsx`)

- **TopBar** 64 px (`shell-topbar`), logo + `OrchMark` 36 px, menu do projeto, abas, busca central, **TopActions** à direita (Configurações **entre** sino e avatar).
- **Rail:** `OrchMark` 36 px; ícones do projeto com `DsIcon`; **Configurações saiu do rail**; Terminal com badge **azul** (`rail-badge.term-count`); Update/Sobre no rodapé.
- **Avatar WL:** contorno branco, iniciais `#c4b5fd` semibold (`TopActions`).
- Router e telas existentes inalterados no conteúdo; apenas o invólucro.

### Catálogo Ladle

- `web/.ladle/component-catalog.stories.tsx` — linhas do catálogo da proposta.
- `web/.ladle/shell-preview.stories.tsx` — shell estático para capturas.

## Como validar

```bash
cd web && npm ci && npm run openapi:check && npm run lint && npm run typecheck && npm test && npm run build && npm run ladle:build
cd .. && python -m pip install -e ".[dev]" && python scripts/export_openapi.py --check && python -m ruff check scripts tests && pytest tests/ -q
# App local (outro terminal)
orch serve   # porta 4317
```

## Como reverter

1. **Git:** fechar o PR e `git revert` do merge (ou reset na branch de fundamentos).
2. **Tema:** remover `data-theme` de `prefs.ts` e blocos `html[data-theme="light"]` em `styles.css` / `legacy.css`.
3. **Shell:** restaurar `shell.tsx` e `App.tsx` da `main` se o shell novo quebrar algum fluxo.
4. **Referência:** apagar `docs/design/proposta-telas.tsx` só se a proposta não for mais necessária (não afeta o runtime).

## Pendências (primeira tela: splash)

| Item | Detalhe |
| --- | --- |
| Splash | Substituir `main.tsx` / aviso de chave pelo `SplashDemo` da proposta (`STEPS`, estados erro/token/movimento reduzido). |
| Telas | Trocar `Icon` → `DsIcon` e botões legacy → `ds/Button` tela a tela (começando por Projetos/home). |
| `icons.tsx` | Remover quando nenhuma tela importar `Icon`. |
| Doctor popover | Alinhar copy e checks ao `HealthDialog` / API real (hoje TopActions usa o mesmo domínio de saúde). |
| Notificações | Tela completa da proposta (popover já no TopActions). |
| Sobre | Versão/update: popover da rail vs decisão de retirar “Sobre” das Configurações. |

## Decisões tomadas neste PR

1. **Paleta clara** inferida onde a proposta só descreve semântica; superfícies claras sem alterar campos de texto (escuros).
2. **`you` no DS** mapeia para variante `attention` dos primitivos (mesma cor âmbar).
3. **Rail completo** mantido (Sprints, Arquivos, etc.) — a proposta simplifica só nos mockups; funcionalidade atual preservada.
4. **Doctor + notificações** reutilizam componentes de domínio existentes; `TopActions` recebe `notifications` como `ReactNode` para não duplicar `notifications.tsx`.
5. **Proposta** fica fora do `tsconfig` de build (arquivo em `docs/design/`).

## Capturas (PR)

![Shell compartilhado](../docs/design/screenshots/fundamentos-shell.png)

![Catálogo de componentes](../docs/design/screenshots/fundamentos-catalogo.png)