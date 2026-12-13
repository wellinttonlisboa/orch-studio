# Fase F3 — Tailwind v4, primitives e Ladle (relatório)

## Objetivo

Introduzir **Tailwind CSS v4** (plugin oficial do Vite), **tokens** em `@theme`, **componentes base** em `web/src/shared/ui/primitives` (Radix + cva + `cn()`), **catálogo Ladle** e **testes** com Testing Library — **sem mudar o visual** das telas atuais e **sem usar os primitives nas telas** (isso vem nas fases de redesign).

## Camada `legacy`

O CSS que as telas usam hoje foi movido para `web/src/ui/legacy.css` (cópia fiel do antigo `styles.css` monolítico). O novo `web/src/ui/styles.css` importa Tailwind e, em seguida:

```css
@import "./legacy.css" layer(legacy);
```

A camada **`legacy` é temporária**: a cada tela migrada para Tailwind/primitives, o trecho correspondente sai do `legacy.css` até o arquivo desaparecer. Nenhuma tela de produção importa primitives nesta fase.

### Preflight

O bundle completo `@import "tailwindcss"` inclui **Preflight** (reset global). Nos testes, isso alterou pixels mesmo com `layer(legacy)`. Por isso a entrada usa **`tailwindcss/theme.css`** e **`tailwindcss/utilities.css`** sem `preflight.css` — equivalente funcional ao núcleo Tailwind pedido, com **zero regressão visual**. Quando as telas saírem do legacy, o preflight poderá voltar de forma controlada.

## Dependências novas

| Pacote | Uso |
| --- | --- |
| `tailwindcss`, `@tailwindcss/vite` | Tailwind v4 + Vite |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Variantes e `cn()` |
| `@radix-ui/react-*` | Acessibilidade (dialog, menu, select, tabs, tooltip, avatar, toggle-group, slot) |
| `@ladle/react` | Catálogo de componentes |
| `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom` | Testes dos primitives |

## Tokens (`@theme` em `styles.css`)

| Token | Valor |
| --- | --- |
| `--color-bg` | `#070a16` |
| `--color-rail` | `#0b1020` |
| `--color-panel` | `#151c36` |
| `--color-panel-2` | `#1a2240` |
| `--color-raised` | `#1c2444` |
| `--color-line` | `#2e3860` |
| `--color-line-2` | `#3a4570` |
| `--color-text` | `#f7f8fc` |
| `--color-text-2` | `#e3e7f3` |
| `--color-muted` | `#c5cbe0` |
| `--color-faint` | `#b4bcd6` |
| `--color-statusbar` | `#0a0e1d` |
| `--color-you` / `--color-you-ink` | `#f5a524` / `#f5c46a` |
| `--color-agent` / `--color-agent-ink` | `#60a5fa` / `#93c5fd` |
| `--color-ok` / `--color-ok-ink` | `#4ade80` / `#86efac` |
| `--color-bad` / `--color-bad-ink` | `#f87171` / `#fca5a5` |
| `--color-violet` / `--color-violet-2` | `#8b7bff` / `#5b6cff` |
| `--color-icon-ink` | `#4338ca` |
| `--radius-card` | `12px` |
| `--font-sans` | Inter, ui-sans-serif, system-ui, sans-serif |
| `--font-mono` | JetBrains Mono, ui-monospace, monospace |

## Primitives (`web/src/shared/ui/primitives`)

| Componente | Variantes / notas |
| --- | --- |
| **Button** | `attention` (âmbar), `primary` (violeta), `neutral`, `ghost`, `danger` (contorno + ícone vermelho); tamanhos `sm`, `md`. Sem azul em ação. |
| **IconButton** | `tone`: `closed` / `open` (fundo branco + ícone `#4338ca`); tamanhos `sm`, `md`; `label` obrigatório. |
| **Input** | Escuro, `color-scheme: dark`. |
| **Select** | Radix Select, painel escuro. |
| **Chip** | `neutral`, `you`, `ok`, `bad`, `status` (azul só status). |
| **Badge** | `you`, `ok`, `bad`, `neutral`; `sm`, `md`. |
| **Avatar** / **AvatarStack** | Borda branca, iniciais `#c4b5fd` semibold. |
| **Tooltip** | Radix Tooltip. |
| **Dialog** | Radix Dialog. |
| **Menu** | Radix Dropdown Menu. |
| **Tabs** | Radix Tabs. |
| **Segmented** | Radix Toggle Group. |

Utilitário: `web/src/shared/lib/cn.ts` (`clsx` + `tailwind-merge`).

## Catálogo Ladle

Stories: `web/src/shared/ui/primitives/primitives.stories.tsx` (uma exportação por variante relevante).

```bash
cd web
npm run ladle        # dev (porta padrão do Ladle)
npm run ladle:build    # build estático em web/build/
```

Configuração: `web/.ladle/config.mjs`, `web/vite.ladle.config.ts`, provider global em `web/.ladle/components.tsx` (importa `styles.css`).

## Testes

| Momento | Total Vitest |
| --- | --- |
| Após F1 (main) | **55** |
| F3 | **65** (+10 nos primitives) |

Arquivo novo: `web/test/primitives.test.tsx` (`@vitest-environment jsdom`). Demais testes permanecem em ambiente `node`.

## Prova de que o visual não mudou

Comparação **pixel a pixel** (1440×900) entre o build de **main** e o de **F3**, servindo os estáticos pelo `orch serve` e projeto demo (`tests/demo_project.py`):

| Tela | Rota | Pixels diferentes |
| --- | --- | --- |
| Splash (sem token) | `/` | **0** |
| Projetos | `/#token=…` | **0** |
| Quadro do projeto | `/p/orch-demo-…` | **0** |
| Terminal | `/terminal?view=journal` | **0** |

Capturas em `docs/refatoracao-f3/screenshots/` (`*-antes-main.png` × `*-depois-f3.png`).

Scripts usados: `web/scripts/visual-compare.mjs`, `web/scripts/capture-studio.mjs` (reprodutíveis localmente).

## CI

`.github/workflows/ci.yml`: passo **`npm run ladle:build`** no job `web`, após `npm run build`.

## Como rodar a checagem local

```bash
cd web
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run ladle:build

# Raiz do repositório
python3 -m pip install -e ".[dev]"
pytest
```

Build de produção continua em `scripts/orchstudio/interface/web`.

## Reversão

Reverter o PR remove Tailwind, primitives, Ladle e restaura `styles.css` monolítico; `legacy.css` some junto. Commits isolados facilitam rollback parcial.