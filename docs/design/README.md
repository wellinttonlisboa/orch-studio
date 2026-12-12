# Referência de design do Orch Studio

Este diretório guarda as propostas de redesign das telas do Orch Studio que foram aprovadas, para servir de referência fiel na implementação. Aqui estão o código-fonte publicado de cada página de proposta, capturas de tela das telas principais e as regras de design combinadas.

> **Os mockups são referência, não código de produção.** Os arquivos `.tsx` são páginas feitas para o ambiente de Pages (importam de `grok/canvas`) e não fazem parte do build do app. Use-os para consultar layout, estados, textos, cores e comportamento. A implementação deve seguir a stack nova (Vite, Tailwind v4 e os tokens), com componentes próprios.

## Páginas aprovadas

| Página | Conteúdo | Link |
| --- | --- | --- |
| Proposta da home | Projetos (home), com todos os estados, o painel de atualização e a faixa lateral nos cards | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/79bcfb88-0c83-46f0-b7bc-39398e2f7893) |
| Inventário, splash e tela do projeto | Inventário de telas e rotas, splash, tela do projeto e quadro de cards (kanban) | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/b88385f2-bacd-474d-aeae-6efb1b45af62) |
| Lote 1 | Jornada do card, revisão e agente ao vivo | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/6cf85f31-38c3-4985-8438-fdb93f83a3ed) |
| Lote 2 | Doctor, novo card e sprints | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/4ca9b7e5-17d0-4fb6-b918-d4f6fac86b30) |
| Lote 3 | Paleta ⌘K, configurações e popovers (notificações, menu Novo, detalhes do card e atualização) | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/b9575975-1a53-4ef8-accf-5c57557da1d5) |
| Lote 4 | Arquivos e git, sessões e conhecimento | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/587684b1-18d4-49f9-b753-c25aeb30abff) |
| Lote 5 | Terminal e projeto não encontrado | [abrir](https://cursor.com/canvas/store-7cbb63b8-9ac6-4d13-b799-acfba61a5ac1/dbb7126f-2d5c-4662-84ef-e26d81dcb7fb) |

## Arquivos

Os arquivos em `mockups/` são o código exatamente como está publicado em cada página. Cada um é autocontido (não importa partes externas), por isso não há pasta `parts/`.

| Arquivo | Página de origem |
| --- | --- |
| `mockups/home.tsx` | Proposta da home |
| `mockups/splash-projeto-kanban.tsx` | Inventário, splash e tela do projeto |
| `mockups/lote1.tsx` | Lote 1 |
| `mockups/lote2.tsx` | Lote 2 |
| `mockups/lote3.tsx` | Lote 3 |
| `mockups/lote4.tsx` | Lote 4 |
| `mockups/lote5.tsx` | Lote 5 |

As capturas em `screenshots/` foram geradas a partir desse código publicado, com as animações desligadas (estado final), em 1440 px de largura.

## Inventário de telas

| Tela | Rota | Arquivo atual | Mockup |
| --- | --- | --- | --- |
| Splash e chave da sessão | antes do app | `web/src/ui/main.tsx` | `mockups/splash-projeto-kanban.tsx` |
| Projetos (home) | `/` | `pages/Projects.tsx` | `mockups/home.tsx` |
| Início do projeto e quadro de cards | `/p/:pid` | `pages/Home.tsx`, `board.tsx`, `kpi.tsx` | `mockups/splash-projeto-kanban.tsx` |
| Novo card (diálogo) | `/p/:pid/new?sprint=` | `Home.tsx` · `NewCardDialog` | `mockups/lote2.tsx` |
| Doctor bloqueando | qualquer `/p/:pid` com `health.ok` falso | `components/health.tsx` | `mockups/lote2.tsx` |
| Preparar projeto (fundido no estado Preparando) | dentro do Início | `components/project-setup.tsx` | `mockups/splash-projeto-kanban.tsx` |
| Card · jornada | `/p/:pid/c/:card/:tela?step=` | `CardPage.tsx`, `screens.tsx`, `Refine.tsx`, `journey.tsx` | `mockups/lote1.tsx` |
| Agente ao vivo | `/p/:pid/c/:card/live` | `pages/Live.tsx` | `mockups/lote1.tsx` |
| Revisão | `/p/:pid/c/:card/review?s=&layer=&file=` | `pages/Review.tsx` | `mockups/lote1.tsx` |
| Sprints | `/p/:pid/sprints[/:id]` | `Sprints.tsx`, `components/sprints.tsx` | `mockups/lote2.tsx` |
| Arquivos e git | `/p/:pid/files?path=` ou `?panel=git` | `Files.tsx`, `git.tsx`, `diff.tsx`, `commit.tsx` | `mockups/lote4.tsx` |
| Sessões | `/p/:pid/sessions[/:id]` | `Sessions.tsx`, `chat.tsx` | `mockups/lote4.tsx` |
| Conhecimento | `/p/:pid/knowledge?tab=` | `pages/Knowledge.tsx` | `mockups/lote4.tsx` |
| Terminal | `/terminal?view=journal&term=` | `pages/Terminal.tsx` | `mockups/lote5.tsx` |
| Paleta ⌘K | sobreposta | `components/shell.tsx` | `mockups/lote3.tsx` |
| Configurações (inclui a seção Sobre) | sobreposta | `shell.tsx` · `SettingsDialog`, `profile.tsx`, `models.tsx` | `mockups/lote3.tsx` |
| Atualização | sobreposta | `components/update.tsx` | `mockups/home.tsx` e `mockups/lote3.tsx` |
| Notificações, menu Novo, detalhes do card | sobrepostas | `notifications.tsx`, `new-menu.tsx`, `board.tsx` · `CardDetails` | `mockups/lote3.tsx` |
| Projeto não encontrado | `/p/:pid` inválido | `App.tsx` | `mockups/lote5.tsx` |

## Ordem de implementação das telas

As telas entram depois da base técnica (stack, tokens e componentes compartilhados). Cada tela substitui a antiga por completo, sem deixar legado.

1. Projetos (home)
2. Splash
3. Início do projeto e quadro de cards (kanban)
4. Card · jornada
5. Revisão
6. Agente ao vivo
7. Doctor bloqueando (Preparar projeto já está fundido no estado Preparando)
8. Sprints
9. Modais: Novo card, Paleta ⌘K, Configurações e Atualização
10. Arquivos e git, e Sessões
11. Conhecimento
12. Terminal
13. Projeto não encontrado

## Regras de design

### Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| Superfície do card | `#151c36` | Cards, KPIs, fila, painel lateral, campos |
| Borda | `#2e3860` | Contorno sutil dos cards e campos |
| Texto primário | `#f7f8fc` | Títulos e números |
| Texto secundário | `#e3e7f3` | Texto de apoio |
| Rótulos | `#c5cbe0` | Rótulos de métricas, subtítulos, chips inativos |
| Metadados | `#b4bcd6` | Datas, caminhos, textos auxiliares |
| Barra de status | `#0a0e1d` | Fundo da barra de status |

### Cards

- Cards de projeto e de card são **neutros**; só o estado ganha cor, nas pílulas, nos pontos e na faixa lateral.
- **Faixa lateral de 3 px** em todo card de item (home e kanban), com a cor da classificação do estado.
- Todos os cards do kanban têm as mesmas dimensões (256 × 160 px).
- O tipo do card (feature, bug, hotfix) aparece num chip pequeno e neutro com ícone, e nunca muda a cor da faixa.
- Uma legenda das cores da faixa fica perto dos filtros.

### Cores por significado (fixas, não mudam com o valor)

| Significado | Cor | Observação |
| --- | --- | --- |
| Espera você | Âmbar `#f5a524` (texto `#f5c46a`) | O número "Esperam por você" é sempre âmbar, mesmo zerado |
| Erro | Vermelho `#f87171` (texto `#fca5a5`) | |
| Status informativo | Azul `#60a5fa` (texto `#93c5fd`) | Só para status (agente rodando, ao vivo); **nunca em ações** |
| Concluído ou saudável | Verde `#4ade80` (texto `#86efac`) | |
| Totais e neutros | Neutro `#8a93b8` | Cards em andamento, custo, parado ou sem atividade |

Faixa lateral: âmbar espera você, vermelho erro, azul agente rodando, verde em dia ou entregue, neutro parado ou sem atividade.

### Botões

- **Âmbar**: quando a ação espera você (por exemplo, revisar uma decisão; Commitar com alterações pendentes).
- **Violeta**: ação principal ou de preparação (Novo projeto, Novo card, Preparar projeto, Atualizar).
- **Contorno neutro**: navegação.
- **Destrutivo**: contorno neutro com ícone vermelho.

### Campos, ícones e barra superior

- Campos de busca e selects são **escuros**, com fundo `#151c36`, borda `#2e3860` e `color-scheme: dark`.
- Botões de ícone abertos (sino, configurações, atualização) ficam com **fundo branco** e o ícone em **`#4338ca` gravado no próprio SVG**, para não sumir. Só um fica aberto por vez.
- Avatar: fundo transparente, **borda branca** e iniciais WL em **`#c4b5fd`**.
- **TopBar única e compartilhada**, com **64 px** fixos e uma linha só; em larguras menores, esconde os itens secundários por *container queries* em vez de quebrar.
- Ícones modernos no estilo Lucide; o ícone de Terminal mantém o desenho anterior.
- Animações respeitam `prefers-reduced-motion`.
- Um componente vira compartilhado assim que uma segunda tela passa a usá-lo.

## Decisões de produto

- O diálogo **Sobre** foi removido: a versão fica no painel de atualização e os créditos viram uma seção **Sobre** dentro de Configurações.
- **Commitar** fica **âmbar** quando há alterações esperando commit e **desabilitado** quando não há.
- **Preparar projeto** foi fundido ao estado **Preparando** da tela do projeto, numa tela só com o fluxo de passos ligados.
- Tipos de card: apenas **feature**, **bug** e **hotfix**.
- O **limite de WIP** por coluna e o **arrasto** de cards no kanban são **propostas**; hoje o app não tem nenhum dos dois.

## Necessidades novas do back-end

- **Contagem de erros por projeto**: o resumo do projeto precisa trazer quantos cards estão com erro, para a classificação e a faixa vermelha na home.
- **Endpoint "Localizar pasta"**: para a tela de projeto não encontrado com pasta movida, procurando o repositório pelo remote.
- **Evento de notificações "Recentes"**: hoje o sino mostra só decisões; a seção Recentes pede um evento a mais no orch serve.
