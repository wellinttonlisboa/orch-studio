# Orch Studio

O guia completo está no livro "Guia de desenvolvimento com skills: do backlog ao parecer final".
O Orch Studio traz a parte executável: templates, contexto do projeto, o motor `orch`, testes e CI.

## Pré-requisitos: Claude Code

O fluxo roda com o Claude Code no terminal. Instale uma vez por máquina e entre com a conta da empresa:

```
curl -fsSL https://claude.ai/install.sh | bash          # macOS, Linux, WSL (atualiza sozinho)
brew install --cask claude-code                         # macOS com Homebrew (atualize com brew upgrade)
winget install Anthropic.ClaudeCode                     # Windows (atualize com winget upgrade)

claude --version
claude            # na primeira vez, faz o login no navegador
```

Homebrew e WinGet não se atualizam sozinhos; o instalador nativo sim. O instalador do `orch` termina com
`orch doctor --fix` (veja "O doctor é obrigatório" abaixo).

## Instalação do CLI

O `orch` é um CLI instalado uma vez por máquina; os repositórios guardam só os arquivos do fluxo.
Precisa de Python 3.10+ e git. Não tem dependências fora da biblioteca padrão.

```
# do registro de pacotes do GitLab (recomendado, versão fixa)
pipx install --index-url "$ORCH_KIT_INDEX" orch-studio==1.0.0

# ou de um checkout do Orch Studio: instala e liga o autocompletar do seu shell
./install.sh            # macOS, Linux, WSL, Git Bash
.\install.ps1           # Windows PowerShell

orch --version
orch completion bash --install     # ou zsh, fish; idempotente
```

`ORCH_KIT_INDEX` é o endereço do registro PyPI do projeto do Orch Studio no GitLab
(`https://<gitlab>/api/v4/projects/<id>/packages/pypi/simple`). Uma tag `vX.Y.Z` no Orch Studio publica a versão nova.
Sem pipx, `python -m pip install --user` funciona igual. Para atualizar: `pipx upgrade orch-studio`.

O comando do Python muda de máquina para máquina: os instaladores usam o primeiro Python 3.10+ que acharem entre
`python3`, `python` e `py -3` (no Windows, `python`, `py -3` e `python3`). Para escolher outro, defina
`ORCH_PYTHON` (por exemplo `ORCH_PYTHON=python ./install.sh`). Depois de instalado, o comando é sempre `orch`, e os
hooks do Claude Code chamam `orch`, não o Python.

### Desinstalar

```
./uninstall.sh                                               # macOS, Linux, WSL, Git Bash
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1     # Windows PowerShell
```

O desinstalador tira o autocompletar do perfil do shell (`orch completion <shell> --uninstall`), remove o pacote com
pipx ou pip e, no Windows, tira do PATH do usuário a pasta que o `install.ps1` colocou, se não sobrar outro programa
nela. Sem os scripts: `pipx uninstall orch-studio` ou `python -m pip uninstall orch-studio`.

Desinstalar não mexe nos repositórios: `.orch/`, `.claude/`, `cards/`, `AGENTS.md` e `CLAUDE.md` são de cada projeto
e continuam versionados nele. Para atualizar, não precisa desinstalar antes: rodar o instalador de novo substitui a
versão.

O autocompletar sai do próprio parser: completa comandos, opções, ações (`orch workflow <tab>`) e os cards
da pasta `cards/` do repositório em que o terminal está.

### Quem usa este terminal

O desenvolvedor é sempre o do git, nunca a conta do sistema: o `user.email` é o id do desenvolvedor (o mesmo em qualquer máquina)
e o `user.name` é o nome. O orch lê o git a cada comando, então trocar o git já troca o desenvolvedor (o git do repositório
vale mais que o global, como no próprio git). Sem e-mail no git não há desenvolvedor, e o doctor para o orch até ele
existir. O login e a máquina só descrevem o terminal, que tem um id próprio criado na instalação
(`~/.config/orch/identity.json`, ou `$ORCH_HOME`, fora do git). Todo registro que o orch grava (eventos do card, passos
do motor, deploys) leva o desenvolvedor, o terminal e um id próprio, para métricas por desenvolvedor e, mais adiante, para juntar os
registros de todos os terminais num banco central sem duplicar.

```bash
orch whoami                                                   # quem é você para o orch, e o terminal
orch whoami --name "Ana Souza" --email ana@empresa.com        # grava no git config --global
orch whoami --email ana@cliente.com --repo                    # só neste repositório
orch whoami --avatar foto.png                                 # a foto (PNG, JPEG ou WebP, até 512 KB); --no-avatar tira
```

No studio, **Configurações › Perfil** faz o mesmo: nome e e-mail gravados no git (todos os repositórios ou só o
aberto), a foto recortada em quadrado de 256 px, e os dados deste terminal. A foto fica no banco deste terminal
(`~/.config/orch/orch.db`), pronta para sincronizar com um banco central.

### O doctor é obrigatório

Depois de instalar ou atualizar o orch, nenhum comando roda antes do `orch doctor`, e nenhum roda enquanto houver uma
pendência obrigatória. O doctor separa o que é **desta máquina** (Python, git, o usuário do git, Claude Code, o mod:
vale para todos os repositórios e se resolve uma vez) do que é **do repositório** (arquivos do Orch Studio, hooks,
subagentes, skills, sprint, repositório git). Cada item diz como sai:

- **Automática:** o `orch doctor --fix` resolve sozinho (atualizar os arquivos do Orch Studio, instalar o mod, ligar o CLAUDE.md).
- **Parcial:** o orch sugere e você confirma (a sprint: começa hoje, com a duração da anterior; `--yes` aceita).
- **Você faz:** o comando aparece pronto para copiar (instalar o Python, `git config --global user.email ...`).

```bash
orch doctor            # confere e guarda o resultado
orch doctor --fix      # resolve o que pode; pergunta antes do que só sugere
```

Cada verificação fica guardada no banco deste terminal (`~/.config/orch/orch.db`): o que falhou, o que foi resolvido,
como e por quem. As da máquina valem até a próxima versão do orch ou do Python; as do repositório, até a próxima
versão do orch ou o próximo `orch doctor`. O instalador roda `orch doctor --fix` (a parte da máquina) e o `orch init` e o
`orch init --update-files` rodam o doctor do repositório. Enquanto houver pendência, um comando recusado lista o que
falta e sai com código 3; o studio mostra a tela de pendências no lugar do projeto, e o painel do mod mostra as
pendências no topo do Board (`x` resolve o que pode). Ficam de fora o próprio `doctor`, `whoami`, `init`, `sprint`,
`skills`, `mod`, `serve` e os hooks do Claude Code. No CI (com `CI` definido) não há a trava: o pipeline faz as
próprias verificações. Avisos (o mod desatualizado, uma ferramenta de gestão sem token) não travam nada.

## Preparar um repositório

```
cd meu-servico
orch init --claude
```

O `init` cria o que falta e nunca sobrescreve o que o repositório já tem:

```
.orch/config.json        aprovadores, bots, mascaramento, ferramenta de gestão, suítes, orquestrador
.orch/templates/         templates de todos os artefatos (em português)
.orch/context/           contexto do projeto lido por todas as skills
.orch/skills.lock.json   registro das versões liberadas de cada skill
.orch/sprints.json       sprints do projeto (orch sprint add); todo card pertence a uma
.orch/team.json          desenvolvedores e terminais que trabalharam no projeto (gravado sozinho)
.orch/ci/gitlab-ci.yml   jobs do pipeline; inclua com include: local: .orch/ci/gitlab-ci.yml
.claude/skills/         as skills do fluxo e as skills /orch-* dos desenvolvedores, versionadas
.claude/agents/         subagentes orch-reviewer, orch-auditor e orch-analyst (contexto novo)
.claude/settings.json   hooks e permissões do Claude Code (mesclado com o que o time já tem)
AGENTS.md, CLAUDE.md    guia dos agentes; a skill init preenche os blocos do projeto
.gitignore              .orch/orch.db, .orch/cache/ e os locks do orquestrador
```

O `AGENTS.md` e o `.orch/context/` são preenchidos em duas camadas:

1. **Detecção pelos arquivos (sempre, sem IA):** o `orch init` lê o repositório e escreve a stack (linguagens,
   ferramenta de build, frameworks, comandos de build e teste), o mapa das pastas, o `.orch/context/stack.md`, o
   `.orch/context/testing.md` e as suítes de `test_suites`. Reconhece Maven, Gradle, npm, yarn, pnpm, Python, Go,
   .NET, Make e Java compilado com `javac` (acha a classe de teste com `main` e usa `results: exit_code`). Só escreve
   onde ainda está o texto padrão do Orch Studio ou o bloco vazio: o que o time ou a skill init escreveram fica.
2. **Leitura do código pela skill `init`:** o que a detecção não sabe (o que o sistema faz, arquitetura,
   convenções, glossário) e a confirmação dos comandos, executando-os. No terminal, `orch init --claude` roda a
   skill numa sessão própria do Claude Code quando há código e blocos vazios (alguns minutos; `--no-analysis`
   pula). No Claude Code, `/orch-init` roda a skill na própria conversa.

O `CLAUDE.md` importa o `AGENTS.md`, os princípios, a arquitetura e as convenções (`@AGENTS.md`,
`@.orch/context/principles.md`, `@.orch/context/architecture.md`, `@.orch/context/conventions.md`): o conteúdo fica num lugar só, lido pelo Claude Code e por outros agentes; notas
exclusivas do Claude Code podem ir abaixo dessas linhas. O guia de testes (`testing.md`) entra pela regra
`.claude/rules/orch-testing.md`, que o Claude Code só carrega ao ler ou editar um arquivo de teste.
`CLAUDE.local.md` e `.claude/settings.local.json` vão para o `.gitignore`: são de cada desenvolvedor.

Os comandos funcionam de qualquer pasta dentro do repositório; fora de um, o `orch` avisa e pede `orch init`.

Ao atualizar o CLI, `orch init --update-files` traz os templates, as skills, os subagentes e os jobs de CI da versão
nova e mescla no `.claude/settings.json` os hooks e permissões que faltarem.
Configuração, contexto e registro de versões continuam os do repositório. Skill que mudar aparece em
`orch skills check` e é liberada por um desenvolvedor com `orch skills release`, como qualquer mudança de skill.

## Conteúdo do Orch Studio

```
pyproject.toml, setup.py  pacote do CLI (o build embute templates, contexto, skills e CI)
install.sh, install.ps1  instalam com pipx (ou pip --user); o install.sh liga o autocompletar e, no Mac, instala o Orch Studio
uninstall.sh, uninstall.ps1  desinstalam e desfazem o que o instalador mudou
scripts/orchstudio/         o motor (Python 3.10+, só biblioteca padrão, código em inglês)
scripts/orch.py          atalho para rodar do checkout sem instalar: python scripts/orch.py <comando>
.orch/, .claude/skills/  a fonte dos arquivos que o init copia
ci/gitlab-ci.yml        jobs para os repositórios (copiado para .orch/ci/)
.gitlab-ci.yml          pipeline do próprio Orch Studio: testes e publicação do pacote nas tags
tests/                  testes unitários, ponta a ponta e de instalação do CLI
examples/integration/   compose, Keycloak, WireMock, testes RestAssured e Playwright com a aplicação de pé
```

## O fluxo, passo a passo (nomes do spec-kit)

Cada skill é um verbo, na ordem em que o fluxo roda; a trilha do card (`size`) tira o que não cabe:

```
specify -> clarify -> checklist -> [gate 1] -> plan -> test-design -> tasks -> [gate 2] -> prompt -> analyze
-> implement -> converge -> review -> test-report -> signoff -> release
```

| Passo | O que faz | Trilha |
| --- | --- | --- |
| specify | Escreve o spec.md: origem, regras, critérios, requisitos, tamanho | todas |
| clarify | O desenvolvedor responde as dúvidas em aberto, uma a uma (`/clarify`) | todas |
| checklist | Confere o spec.md contra `.orch/context/checklists/` (segurança, dados pessoais, qualidade); lacuna vira dúvida | medium, large |
| plan | Análise técnica com a Conferência dos princípios (`.orch/context/principles.md`) | medium, large |
| analyze | Lê os prompts juntos: lacunas, conflitos, princípios | large |
| implement | Uma task por vez, testes antes, `orch verify`, sem commitar | todas |
| converge | Depois da última task, confere cada critério contra código e testes; lacuna vira task nova | medium, large |

Os documentos do card seguem o spec-kit: `spec.md`, `plan.md` (Análise técnica e Plano de testes) e `tasks.md`,
mais `review.md` e `release.md`. O gate 1 aprova o `spec` e o gate 2 aprova o `plan` (plan.md e tasks.md juntos).

Specify, clarify e checklist deixam o card pronto para o gate 1, inclusive quando quem escreve é quem define o
produto. Ao atualizar (`orch init --update-files`), o repositório migra para esses nomes de uma vez: pastas das skills,
registro, `design.md` que vira `plan.md`, front matter (`design:` vira `analysis:`), chaves de atividade e
artefatos dos logs, regras de modelo, permissões e templates.

**Princípios do projeto.** `.orch/context/principles.md` é a constituição: poucas regras verificáveis, versionadas.
Só desenvolvedores o mudam (o hook recusa a edição de um agente); o plan e o analyze conferem cada princípio.

**Overrides.** O `--update-files` sobrescreve templates, skills, subagentes e jobs de CI com os do Orch Studio, menos o que o
time guardou em `.orch/overrides/`: `.orch/overrides/templates/feature.md` vale no lugar de `.orch/templates/feature.md`,
`.orch/overrides/skills/review/SKILL.md` no lugar da skill do Orch Studio (que mantém a versão do repositório no registro).

## Tipos de card

| Tipo | Quando | Fluxo |
| --- | --- | --- |
| `feature` | Funcionalidade nova | specify, clarify, checklist, plan, test-design, tasks, prompt, analyze, implement, converge, review, test-report, signoff, release |
| `bug` | Defeito sem urgência | triage, clarify, checklist, tasks, prompt, analyze, implement, converge, review, test-report, signoff, release |
| `hotfix` | Produção parada ou dado em risco | triage, tasks, implement, review, test-report, signoff, release, postmortem |

## Tamanho do card: small, medium, large

O triage ou o spec define `size` e `size_reason` no frontmatter; o desenvolvedor confirma ou muda no gate 1. Card sem
`size` é `medium`. O tamanho escolhe a trilha e o quanto de documento o card gera:

| Trilha | Quando | O que muda |
| --- | --- | --- |
| `small` | Até 2 arquivos, 1 módulo, sem dado, contrato ou segurança | Sem análise, sem prompts, sem crítica; o motor escreve test-report e signoff a partir das evidências; até 2 rodadas de correção |
| `medium` | Padrão | Prompts por task, sem crítica |
| `large` | Migração, contrato público, segurança, dinheiro | Fluxo completo |

Outras regras para gastar menos em qualquer trilha:

- Achado de configuração ou ambiente (`[config]`, `[env]`) vai para um desenvolvedor, não para o implement.
- O implement corrige todos os achados abertos numa rodada só; o review seguinte confere só esses achados e o diff
  da correção (modo recheck).
- triage, spec e release perguntam antes de escrever: com dúvida que muda o escopo, só as dúvidas são escritas.
- Cada documento tem um limite de palavras pela trilha (`orch lint` avisa) e cita IDs em vez de repetir texto.

## Comandos

| Comando | Para quê |
| --- | --- |
| `orch init [--claude] [--update-files]` | Prepara o repositório, cria ou atualiza o `AGENTS.md` e instala templates, skills, subagentes, configurações do Claude Code e jobs de CI |
| `orch doctor [--fix] [--yes] [--json]` | Confere a máquina e o repositório, guarda o resultado e, com `--fix`, resolve o que pode; com pendência, nenhum outro comando roda |
| `orch agents status` / `orch agents set <bloco> --file x.md` | Blocos do `AGENTS.md` |
| `orch new <card> --type feature\|bug\|hotfix --title "..." [--severity S1-S4] [--sprint <id>]` | Cria o card (`--type` obrigatório) na sprint escolhida ou na atual, e mostra o próximo comando: `orch run <card>`. Sem sprint aberta, o card não é criado |
| `orch sprint [list\|current\|add\|edit\|close\|move\|remove]` | Sprints dos cards: `add [<id>] [--start AAAA-MM-DD] [--days N\|--end AAAA-MM-DD] [--name ...] [--goal ...] [--off d1,d2]` (sem argumentos, a seguinte à última), `edit <sprint> ...` (as seguintes sem cards andam junto), `close <sprint> --to <sprint>` (leva os abertos), `move <card> <sprint> [--reason ...]`, `remove <sprint>` (só vazia). Ficam em `.orch/sprints.json` |
| `orch whoami [--name ...] [--email ...] [--repo] [--avatar arquivo] [--no-avatar] [--json]` | O desenvolvedor (do git) e o terminal; muda nome e e-mail no git config e a foto |
| `orch scaffold <card> <artefato>` / `orch scaffold <card> prompt --task TASK-1` | Cria um artefato a partir do template |
| `orch lint [<card>] [--strict]` | Valida artefatos, gates e aprovações |
| `orch approve <card> [alvo] [--yes] [--dry-run]` | Aprova o que está esperando um desenvolvedor: lista o artefato e pede confirmação; `--yes` pula a pergunta e `--dry-run` só mostra. O alvo é opcional: `spec` (gate 1, o spec.md), `plan` (gate 2, plan.md e tasks.md), `PROMPT-n`, `review`... Só desenvolvedores: recusado para bots e sessões com `ORCH_AGENT`; dentro do Claude Code, só depois de o desenvolvedor digitar `/orch-approve <card>` ou escolher "Aprovar" no chat |
| `orch gate <card> [--json]` | O que o card espera e qual decisão é do desenvolvedor (`approve`, `deploy`, `verdict`, `failing-tests`, `blocked`), com dúvidas, achados e casos falhando. É o que o `/orch-run` lê para perguntar no chat |
| `orch verdict <card> <approved\|approved_with_reservations\|rejected> --reason ...` | O desenvolvedor escolhe o veredito final (o auditor só propõe); grava no signoff com nome e data. Só desenvolvedores |
| `orch accept <card> FINDING-n... --reason ...` | O desenvolvedor aceita achados do review com motivo; a linha fica `[accepted]` e assinada. Só desenvolvedores |
| `orch questions <card> [--all] [--json]` | Lista as dúvidas em aberto (`QUESTION-n`) dos artefatos, com as opções sugeridas |
| `orch answer <card> [QUESTION-n] [--text ...]` | O desenvolvedor responde as dúvidas uma a uma: no terminal, escolhe o número da opção ou digita; com `--text`, grava uma resposta. Recusado com `ORCH_AGENT` |
| `orch reject <card> <alvo> --reason "..."` | Devolve para rascunho |
| `orch event <card> --skill X --phase start/end [--tokens-in --tokens-out --cost]` | Registra execução de skill |
| `orch verify <card> TASK-n -- <comando>` | Roda a verificação e salva a evidência mascarada |
| `orch test-run <card> <suíte> [--keep-up]` / `orch test-run --list` | Sobe a aplicação, roda a suíte, liga os resultados aos casos, preenche o relatório e derruba o ambiente |
| `orch run <card> [--dry-run] [--until <etapa>]` | Orquestra o card: roda skills e suítes até o próximo gate humano e retoma de onde parou |
| `orch deploy <card> --env homolog\|production --version <v>` | O desenvolvedor registra o deploy: homologação primeiro, produção só com tudo validado |
| `orch validate <card> <CRITERION-n\|regression>... [--evidence <arq>] [--failed --note "..."]` | O dev valida cada critério em homologação, com evidência |
| `orch rollout <card>` | Onde a mudança está: homologação, validação de cada critério e produção |
| `orch workflow status\|history\|cancel\|retry\|unlock\|list [<card>]` | Acompanha e controla o workflow |
| `orch code-scan <card>` | Análise estática do review: quality gate do SonarQube e ferramentas SARIF; problemas blocker e major viram FINDING-n |
| `orch skills list\|check\|history\|release <skill> --bump patch\|minor\|major --note "..."` | Versões das skills; liberar é coisa de desenvolvedor |
| `orch next <card>` | Opcional: onde o card parou e o que vem depois |
| `orch trace <card>` | Matriz de rastreio |
| `orch index` / `orch report [--card <card>]` | SQLite e métricas, incluindo DORA, por sprint e por desenvolvedor. O `.orch/orch.db` é atualizado sozinho depois de todo comando que muda um card (`new`, `event`, `approve`, `answer`, `run`...); `orch index` o reconstrói do zero a partir dos arquivos |
| `orch mr-check` | No CI: exige aprovação humana no MR |
| `orch tracker show <card>` / `orch tracker sync <card> [--attach] [--dry-run]` | Mostra o card na ferramenta de gestão ou publica nele a etapa e os anexos |
| `orch hook pre-tool-use\|post-tool-use\|session-start\|stop` | Hooks do Claude Code, ligados no `.claude/settings.json` |
| `orch eval compare REF CAND --skill X --skill-version V` / `orch eval report` | Avalia versões de skills |
| `orch ask <comando> [valores já conhecidos]` | Mostra em JSON o que o comando ainda perguntaria (para assistentes como o Claude Code) |
| `--no-input` (em qualquer comando) | Nunca pergunta: falha listando o que falta |

## Perguntas no terminal

Os comandos usados por desenvolvedores perguntam o que faltar, em vez de exigir tudo na linha: `orch new`, `approve`, `reject`, `run`, `next`, `trace`, `code-scan`, `verify`, `test-run`, `workflow`, `skills`, `tracker` e `init`.

- **Com um desenvolvedor no terminal**, o motor pergunta só o que falta, com opções numeradas e uma sugestão entre colchetes (Enter aceita). Depois mostra o comando completo equivalente (`Same as: ...`).
- **Sugestões:** o card vem do nome da branch (`tracker.card_pattern`: `feature/4821-...` sugere 4821; com `([A-Z][A-Z0-9]+-\d+)`, `feature/APP-12-...` sugere APP-12). Com uma ferramenta de gestão configurada, o `orch new` sugere o título e o tipo do próprio card. A severidade é perguntada só em bug e hotfix, com S3 e S1 sugeridos. A sprint é perguntada com a atual sugerida, entre ela e as que ainda vão começar.
- **Sem terminal** (CI, agentes com `ORCH_AGENT`, Claude Code ou `--no-input`), nada é perguntado: o comando falha com código 2 listando o que falta, por exemplo `missing --type, --title`.
- **`orch ask <comando>`** devolve as mesmas perguntas em JSON, para o Claude perguntar na conversa. No Claude Code, card, título, motivo e comando de verificação são digitados; tipo, severidade e ação aparecem como opções (até 4; listas maiores também são digitadas).

## Claude Code: o harness do fluxo

O `orch init` deixa o Claude Code pronto para o fluxo. Cada peça usa um recurso do próprio Claude Code:

| Recurso | Onde | O que faz |
| --- | --- | --- |
| `CLAUDE.md` | raiz | Importa o `AGENTS.md`, a arquitetura e as convenções: as regras valem para o Claude e para qualquer agente |
| Regra de testes | `.claude/rules/orch-testing.md` | Com `paths:` nos arquivos de teste: o guia de testes só entra no contexto quando o Claude mexe em teste |
| Skills do fluxo | `.claude/skills/<skill>/` | specify, clarify, checklist, plan, test-design, tasks, prompt, analyze, implement, converge, review, test-report, signoff, release, retro, init e triage. Cada uma é um verbo, na ordem em que o fluxo roda (os nomes seguem o spec-kit). Têm `argument-hint`, `allowed-tools` e `disable-model-invocation: true`: não entram sozinhas numa conversa; o orquestrador as roda, e o desenvolvedor as chama pelo nome. A versão fica em `metadata.version` |
| Plugins | `.claude/settings.json` (`enabledPlugins`) | O `orch init` habilita os plugins oficiais da stack: `jdtls-lsp` (Java, Kotlin; precisa do `jdtls`, `brew install jdtls`), `typescript-lsp`, `pyright-lsp` e sempre `security-guidance`. Cada desenvolvedor instala com `/plugin` no Claude Code; um plugin que o time desligar (`false`) não volta a ser ligado |
| Skills dos desenvolvedores | `.claude/skills/orch*/` | `/orch` (menu) e um `/orch-*` por operação. Com `disable-model-invocation: true`, só o desenvolvedor chama. Cada uma injeta o contexto antes de o Claude ler (`` !`orch ask new $ARGUMENTS` ``), pede para digitar card, título e motivo, mostra tipo e severidade como opções para clicar e roda o comando completo |
| Subagentes | `.claude/agents/` | `orch-reviewer`, `orch-auditor` e `orch-analyst`. As skills review, signoff e analyze rodam neles (`context: fork`): contexto novo, sem a conversa de quem escreveu o código, e um hook que só deixa escrever o próprio artefato |
| Hooks | `.claude/settings.json` | `SessionStart`: conta ao Claude em que etapa está o card da branch. `PreToolUse`: bloqueia aprovação, liberação de skill, edição que aprove artefato e escrita nos arquivos do motor. `PostToolUse`: depois de editar um artefato, devolve os erros do lint. `UserPromptSubmit`: quando o desenvolvedor digita `/orch-approve <card>`, libera uma aprovação. `PostToolUse` da pergunta: quando ela escolhe "Aprovar", libera uma aprovação. `Stop`: numa sessão de agente, não deixa terminar com o lint falhando |
| Permissões | `.claude/settings.json` | Libera as consultas do `orch` e do git sem perguntar, pergunta antes de cancelar workflow, publicar no tracker ou dar push e nega leitura de `.env` e chaves |
| Headless | orquestrador e CI | `orch run` chama `claude -p` com o modelo escolhido para cada atividade (`models`, veja abaixo) e limite de turnos (`max_turns`); o job manual `orch-agent` faz o mesmo no GitLab CI |

| Skill | Para quê |
| --- | --- |
| `/orch` | Menu: descobre onde o card parou e indica a skill ou o comando certo |
| `/orch-init` | Preparar o repositório (o Claude analisa o código) |
| `/orch-approve` | Aprovar aqui no chat, com o resumo do gate, as dúvidas e os achados |

O resto do que um desenvolvedor faz no fluxo virou comando do mod (abaixo): roda sem um turno do Claude.

### O mod orch-studio: o fluxo dentro do terminal, sem gastar tokens

Um mod é código que roda dentro do próprio Claude Code (v2.1.287 ou mais novo). O `install.sh` instala o nosso,
`orch-studio`, para o seu usuário (`orch mod install`; `ORCH_NO_MOD=1` pula), e a atualização pelo studio e o
`orch init --update-files` o atualizam junto. Numa sessão já aberta, `/reload-plugins` carrega a versão nova.

| Comando ou peça | O que faz |
| --- | --- |
| `/orch-next`, `/orch-lint`, `/orch-trace`, `/orch-report`, `/orch-doctor` | Rodam o `orch` na hora e mostram a resposta só para você: o Claude não lê, então não gastam tokens. Sem argumento, usam o card da branch |
| `/orch-new`, `/orch-reject`, `/orch-workflow`, `/orch-tracker`, `/orch-test-run`, `/orch-code-scan`, `/orch-verify`, `/orch-skills` | Perguntam o que falta em diálogos do Claude Code (as perguntas do `orch ask`, com as sugestões do motor), confirmam o que muda o fluxo (devolver, cancelar, repetir, destravar, atualizar o card) e rodam o comando completo. Liberar versão de skill continua no seu terminal; uma suíte que passa de 10 minutos também |
| `/orch-run [card]` | Leva o card ao próximo gate. Com trabalho de agente, inicia `orch run --detach` (o motor em segundo plano, log em `.orch/cache/runs/<card>.log`, o mesmo que o studio mostra): a faixa mostra a atividade e avisa quando parar. Num gate, pergunta em diálogos: dúvidas, aprovar (com um resumo de 3 linhas de um modelo rápido), commit, achados, veredito, testes falhando, deploy, validação, bloqueado e devolver. Cada escolha deixa a autorização que o comando do motor gasta |
| `/clarify [card]` | Pergunta as dúvidas em aberto, uma a uma, com as opções sugeridas (ou o que você digitar), e grava exatamente a sua resposta |
| `/orch-decide` | Aprova o que espera você no card da branch, depois de uma confirmação num diálogo do Claude Code |
| `/orch-commit-msg [SESSION-n]` | Escreve a mensagem de commit no padrão do fluxo com um modelo rápido e copia; o commit continua seu |
| `/orch-studio [board\|card\|runs\|commit\|usage]` | Abre o painel Orch Studio (ao lado da conversa num terminal largo, acima do prompt num estreito; também na aba Code do app Desktop e no VS Code). Cinco abas, nas teclas 1 a 5: **Board** (sprint atual, cards agrupados em esperando você, rodando, na fila e entregues, com quatro barras Refine · Plan · Build · Ship; `m` só os meus, `f` tipo, `n` novo card), **Card** (as quatro partes com os passos que rodaram, modelo e tempo, e o gate: `a` aprova, `r` devolve com motivo, `d` decide nos diálogos, `s` põe os agentes para rodar), **Runs** (o que roda agora com as últimas linhas, `l` log, `x` cancela; dúvidas esperando com `c`), **Commit** (staged, changes e untracked como no studio: Enter abre o diff, `+`/`−` por arquivo, `s`/`u` tudo, mensagem sugerida pelo card, `c` commit, `p` push e `x` descartar, os dois últimos com confirmação) e **Usage** (Today, 7 days, 30 days, Sprint com a anterior e a seguinte, ou Custom: total, agentes, terminal, por dia, por card e por etapa; em Sprint, também os números da tela de Sprints: objetivo, dia, cards, entregues, esperando você, com agentes, aprovado de primeira, ciclo, custo e abertos por dia). `o` abre a mesma tela no app Orch Studio quando ele está instalado (macOS, pelo link `orchstudio://`); sem o app, no navegador, subindo o `orch serve` em segundo plano quando precisa (`ORCH_STUDIO_BROWSER=1` força o navegador). Tudo vem de `orch mod pane`, sem tokens |
| Linha de status | Abaixo do prompt: o que roda agora, quantos cards esperam você e o dia da sprint |
| Faixa acima do prompt | Card da branch, tipo e etapa, próximo passo, erros de lint, tokens gastos nele no terminal e o botão Aprovar |
| Tokens por card | Cada turno soma os tokens ao card em `.orch/cache/terminal-usage.json` (só seu, fora do git) |
| Avisos | Um turno de mais de um minuto termina com uma notificação do terminal; uma mudança feita fora da sessão (uma aprovação no studio) aparece num aviso |

O mod só fala com o fluxo por `orch mod ...`, e agentes não rodam `orch mod` (o hook recusa). A aprovação pelo mod
passa pela mesma regra do motor: só um desenvolvedor, com o próprio usuário do git. Os hooks de `.claude/settings.json`
continuam sendo as travas, porque valem também onde mods não rodam. `orch doctor` avisa quando o mod falta ou está
numa versão diferente da do `orch`.

### Dúvidas e aprovação sem sair do Claude

As skills que escrevem artefatos registram as dúvidas no formato abaixo, com opções sugeridas quando há:

```
## Dúvidas em aberto
- **QUESTION-1** [open] A rejeição deve ser um erro ou idempotente?
  - opção: Erro (rejeita a criação da segunda carteira)
  - opção: Idempotente (devolve a carteira existente)
```

Quando o card para num gate, o `/orch-run` faz as dúvidas **uma por vez** em diálogos: com opções, aparece a pergunta para
clicar (e "Outro" para digitar); sem opções, o desenvolvedor digita. Cada resposta é gravada com `orch answer`, que marca
`[answered]` e acrescenta `- resposta: ... (desenvolvedor, data)`. Artefato com dúvida aberta não é aprovado, e a resposta
vale mais que qualquer outro trecho: as skills seguintes seguem o que o desenvolvedor respondeu.

Esgotadas as dúvidas, o `/orch-run` lê o gate do card (`orch mod brief`) e faz a pergunta da decisão daquele ponto
num diálogo do Claude Code. A escolha do desenvolvedor vira uma liberação de uso único, válida por 10 minutos, em
`.orch/grants/` (fora do git): o mod a registra com `orch mod grant`, e na conversa do `/orch-approve` um hook faz o
mesmo. Só então o motor aceita o comando. Depois o `/orch-run` põe o run de novo em segundo plano até a próxima parada.

| Parada | Pergunta no chat | Opções | O que roda |
| --- | --- | --- | --- |
| entrada, spec, review, test-report, release, postmortem | `Aprovar <card> (...)?` | Aprovar, Ainda não, Devolver para ajuste | `orch approve` |
| prompts | `Quais aprovar em <card>?` (várias escolhas) | um PROMPT-n por opção | `orch approve` dos escolhidos |
| homolog, deploy | `Deploy de <card>?` | Publicado em homologação; Publicado em produção; Ainda não | `orch deploy <card> --env homolog\|production --version <v>` |
| validation | `Validação de <card>?` | um item por CRITERION-n e Regressão | `orch validate <card> <itens> --evidence <arquivo>` |
| signoff | `Veredito de <card>?` (a proposta do auditor primeiro) | Aprovado, Aprovado com ressalva, Reprovado | `orch verdict` e `orch approve` |
| casos falhando após as correções | `Casos falhando em <card>?` | Mais uma rodada de correção, Seguir para o parecer com ressalva, Devolver o relatório | `orch workflow retry`, `orch approve` ou `orch reject` |
| workflow bloqueado | `O que fazer com <card>?` | Tentar de novo, Aceitar achados, Devolver um artefato, Cancelar o workflow | `orch workflow retry`, `orch accept`, `orch reject` ou `orch workflow cancel` |
| aceitar achados | `Aceitar quais achados de <card>?` (várias escolhas) | um FINDING-n por opção, depois o motivo digitado | `orch accept` |
| devolver com mais de um alvo | `Devolver qual artefato de <card>?` | os alvos, depois o motivo digitado | `orch reject` |

`/orch-approve <card>` digitado também libera a aprovação do que está esperando. As respostas das dúvidas só são
gravadas se forem exatamente a opção escolhida ou o texto digitado pelo desenvolvedor no chat. As dúvidas dos prompts e do
plano de testes seguem o mesmo formato QUESTION-n.

Continua sendo só de desenvolvedores: o agente não consegue escolher a resposta de uma pergunta nem digitar um prompt; o hook
`PreToolUse` nega `orch approve`, `orch verdict`, `orch accept`, `orch deploy`, `orch validate` e `orch answer` sem a decisão do desenvolvedor,
nega escrever em `.orch/grants/` e nega editar à mão respostas, aprovações, achados aceitos ou um veredito já escrito; os subagentes ignoram liberações; com `ORCH_AGENT` (orquestrador e CI) o motor sempre recusa; e o lint acusa
aprovação sem `approved_by` de um desenvolvedor. Liberar versão de skill continua sendo no terminal.

Os hooks chamam `orch hook`, então o `orch` precisa estar no PATH (o `pipx install` resolve). Num repositório que já
tinha `.claude/settings.json`, o `init` só acrescenta as entradas do Orch Studio; o `orch doctor` avisa se faltar alguma.

### Sprints

Todo card nasce numa sprint, e nunca numa que acabou. No studio, **Sprints** (a bandeira na barra lateral) mostra a
sprint atual em destaque, com o dia útil, o objetivo, cards, esperando você, com agentes, aprovado de primeira,
ciclo médio, custo, os cards abertos por dia e onde eles estão (Refine, Plan, Build, Ship, entregues), e a lista de
todas as sprints. O detalhe de uma sprint mostra os cards em colunas, os desenvolvedores e **Encerrar**, que leva os cards
abertos para outra sprint (cada card registra a passagem; os entregues e os números ficam).

```bash
orch sprint add --start 2026-12-21 --days 10 --goal "Exportação de extratos" --off 2026-12-25,2027-01-01
orch sprint edit 26 --days 12          # a 27 anda para frente se não tiver cards; com cards, a mudança é recusada
orch sprint close 25 --to 26           # encerra hoje e leva os cards abertos
orch sprint move 612 26 --reason "depende do PIX"
orch sprint remove 27                  # só uma sprint sem cards
```

Os dias fora (feriados) não contam como dias úteis. Uma sprint que já começou só muda o fim, o nome, o objetivo e os
dias fora; uma encerrada fica como está. No novo card, a sprint atual vem escolhida (pelo detalhe de uma sprint,
**Novo card nesta sprint** escolhe aquela), e a janela de Nova sprint é a mesma da tela de Sprints. No card, o ícone
ao lado da sprint move o card para outra.

### Primeiro card no Claude Code

```
orch sprint add --start 2026-12-14 --days 10   # uma vez por sprint (sem sprint aberta, nenhum card é criado)
git switch -c feature/4821-agenda-csv
claude                      # a sessão já começa sabendo a etapa do card da branch
/orch-new                    # o mod pergunta tipo, título e sprint nos diálogos (sugere 4821 pela branch), sem tokens
/orch-run                    # specify e checklist em segundo plano; a faixa avisa quando parar
/orch-run                    # dúvidas e o gate 1 em diálogos (ou /orch-approve, para conversar)
/orch-run                    # plan, plano de testes e tasks; depois o gate 2 aprova o plan
...                         # prompts, implement, converge, code-scan, review (subagente), testes, signoff (subagente)
/orch-tracker sync           # publica a etapa no card, se houver ferramenta de gestão
```

Atalhos úteis do Claude Code: `Shift+Tab` alterna os modos de permissão (o modo plano ajuda a ler a análise sem
editar nada), `/resume` e `claude -c` retomam uma conversa, `/clear` limpa o contexto entre etapas e `/help` lista
as skills.

## Orch Studio: tudo pelo navegador (`orch serve`)

`orch serve` abre o Orch Studio, o app do fluxo inteiro no navegador, do card até produção, sem terminal:

- **Projetos:** abre qualquer pasta de repositório (com navegador de pastas), troca de projeto pelo menu ou pelo
  ⌘K. "Preparar para o orch" faz o mesmo que `orch init --claude`: instala os arquivos do Orch Studio, liga o projeto ao Claude Code
  (`CLAUDE.md`, `.claude/`) e, se houver código, a skill de init lê o projeto em segundo plano e preenche o
  `AGENTS.md` e o `.orch/context/`. O Início mostra o andamento (dá para parar) e oferece "Analisar o projeto"
  enquanto faltar contexto. O custo dessa análise não entra no custo de IA do projeto, que soma só os cards.
- **Início:** o que precisa de você (uma decisão por linha), os agentes trabalhando, o quadro por situação e o
  custo de IA; clicar num card abre o painel lateral.
- **Card:** as 10 etapas (refinamento, análise técnica, plano de testes, plano de desenvolvimento, prompts,
  implementação, review e testes, veredito, homologação, produção), cada uma com o documento do agente, as
  dúvidas para responder e a barra de decisão (aprovar com ⌘↵, devolver com motivo, continuar com os agentes).
- **Implementação ao vivo:** o que o Claude está fazendo agora (texto, ferramentas, resultado), por task.
- **Revisão do card:** tudo para julgar o código, em seis seções:
  - *Visão geral:* o que o card entrega, o que precisa da sua atenção (achado aberto, teste falhando, critério sem
    teste, arquivo fora do plano ou sem commit, documento esperando você), os gates do fluxo e cada critério com
    os testes que o provam.
  - *Revisão guiada:* uma camada por task, na ordem do plano, mais "Fora do plano" e "Todos os arquivos"; cada
    camada tem Mudanças (diff com os achados na linha), Testes, Achados, Commits e Prompt, o que ela prova e
    como foi feita (execuções, modelos, custo, correções). `J`/`K` passam de camada e `V` marca como revisada
    (a marca fica no navegador).
  - *Testes:* por critério, com nível, suíte, quando rodou e a saída guardada.
  - *Achados:* filtro aberto, corrigido ou aceito, mais a análise estática; um clique leva ao arquivo.
  - *Histórico:* os commits do card e a linha do tempo por dia (decisões, agentes, esperas).
  - *Custos:* custo, retrabalho, tokens, lead time e espera, por fase, modelo, skill e causa do retrabalho.
- **Homologação e produção:** registrar a publicação, validar cada critério com evidência, publicar em produção.
- **Arquivos:** árvore do projeto com o status do git, leitura de código e markdown, "Abrir no editor" (Cursor,
  VS Code, IntelliJ ou Zed; escolha com `ORCH_EDITOR`).

```bash
orch serve                 # abre o navegador no projeto em que você está
orch serve --project ~/code/wallet --port 4317 --no-open
```

Como se conecta:

- O servidor escuta só em 127.0.0.1, confere o cabeçalho Host e exige a chave que vem no link impresso no
  terminal (`#token=...`); a página nunca contém a chave. Ele se recusa a abrir dentro de uma sessão de agente
  (`ORCH_AGENT`, `CLAUDECODE`) e os hooks negam `orch serve` para agentes: o app é do desenvolvedor.
- A API JSON chama os mesmos casos de uso do terminal; cada decisão fica registrada com o seu usuário do git e
  `via: Orch Studio`.
- O Claude roda headless com `--output-format stream-json`: cada linha vai para `.orch/cache/live/<card>.jsonl`
  enquanto o agente trabalha, e o servidor empurra para o navegador por server-sent events, já resumida (sem o
  prompt nem o conteúdo dos arquivos).
- O front (`web/`) é React 19 + TypeScript, em camadas: `domain` (regras do card, sem I/O), `application` (casos
  de uso e portas), `infrastructure` (HTTP, SSE e validação do JSON com zod) e `ui`. `npm run build` gera o
  bundle com Vite dentro do pacote Python; `npm test` roda os testes de domínio com Vitest.

### Atualizar o orch pelo studio

A tela de Projetos avisa quando há um orch mais novo e tem o botão **Atualizar agora**. Ele instala a versão nova
(CLI, studio e, no Mac, o app), atualiza os arquivos do Orch Studio nos projetos que você marcar (skills, templates e subagentes, como
`orch init --update-files`) e reinicia o studio na versão nova. Agentes rodando terminam antes do reinício. Cada
cartão de projeto mostra se o arquivos dele está em dia e tem **Atualizar arquivos** para atualizar só aquele projeto.

De onde vem a versão nova depende de como você instalou, e o `./install.sh` registra isso:

- **De um checkout do Orch Studio:** o studio compara o checkout com o orch instalado e, se o checkout tem remoto, também
  busca os commits novos (`git pull`). A atualização roda o `./install.sh` de novo.
- **Do registro do GitLab** (`ORCH_KIT_INDEX` e `ORCH_KIT_PIP`): o studio lê as versões publicadas e roda
  `pipx upgrade`.

No terminal, `orch update` diz se há versão nova.

### Orch Studio, o app para Mac

No macOS, o `./install.sh` também instala o **Orch Studio** em `~/Applications`: um app com ícone próprio que abre o
Orch Studio numa janela nativa (WKWebView), sem terminal nem navegador. Ao abrir, ele sobe o `orch serve` e, ao
fechar, encerra o servidor. Ele usa a porta 47317 (ou a próxima livre), longe da 4317 do `orch serve` no terminal, então
os dois rodam juntos. Para instalar, reinstalar ou remover só o app:

```bash
orch app install --open        # monta e abre ~/Applications/Orch Studio.app (--dir para outra pasta)
orch app uninstall
ORCH_NO_APP=1 ./install.sh     # instala o CLI sem o app
```

- O app é compilado na sua máquina com o `swiftc` das Xcode Command Line Tools (`xcode-select --install`). Sem
  elas, o app ainda funciona, mas abre o studio no navegador; instale as ferramentas e rode `orch app install`.
- O servidor sobe pelo seu shell de login, então enxerga o mesmo PATH e as mesmas variáveis (tokens) do terminal.
  Nenhuma credencial vai para dentro do app. Se o seu perfil do shell não roda bem fora do terminal, use
  `orch app install --no-login-shell`.
- Links externos abrem no navegador padrão; ⌘R recarrega, ⇧⌘R reinicia o servidor, ⌘+ e ⌘− ajustam o zoom.
- O ícone nasce de `web/icon.svg`; depois de mudá-lo, rode `python3 web/make_icon.py` (precisa do `rsvg-convert`).

## Qual LLM roda cada etapa

Cada execução de skill escolhe o modelo pela regra mais específica de `orchestrator.agent.models` no
`.orch/config.json`: prefixo da atividade (`by_activity`, por exemplo `"implement:fix-review": "sonnet"`), depois a skill
(`by_skill`), depois a fase (`by_phase`) e por fim `default`. Vazio quer dizer o modelo padrão do agente. Vale alias
(`opus`, `sonnet`, `haiku`) ou o id completo do modelo. O padrão do Orch Studio põe o modelo mais forte onde um erro custa
mais:

| Fase | Skills | Modelo padrão |
| --- | --- | --- |
| Planejamento | specify, clarify, checklist, triage, plan, test-design, tasks, prompt, analyze | `opus` |
| Implementação | implement (tasks e correções) e converge | `sonnet` |
| Qualidade | review (`opus`), test-report, signoff | `sonnet` |
| Release | release, postmortem | `haiku` |

O projeto sobrescreve só o que mudar, regra a regra; para voltar ao padrão do agente numa fase, deixe o valor vazio
(`"release": ""`). `orch models` mostra que modelo cada skill vai usar e por qual regra, e `orch doctor` confere a
configuração. O `orch run` mostra o modelo ao lado de cada atividade (`-> skill tasks [opus]`).

### Escolher o modelo: automático, fixo, por etapa e por execução

Acima dessas regras há três camadas, da mais forte para a mais fraca:

1. **Esta execução:** `orch run 612 --model opus` (ou `auto`) roda o card inteiro com um modelo e fica registrado
   na execução. No studio e no painel do terminal, a tecla `m` (ou o diálogo antes de rodar) faz o mesmo.
2. **Só para mim:** `~/.config/orch/models.json`, nesta máquina e fora do git. Ganha do que o time escolheu.
3. **Time:** `orchestrator.agent.models` no `.orch/config.json`, no git (vira uma alteração para commitar).

Cada camada tem um modo, `auto` (cada etapa segue as regras) ou `fixed` (um modelo para todas), e as etapas que você
mudou uma a uma. Os nomes são `haiku`, `sonnet`, `opus` e `fable`; o que o Claude Code não aceita como apelido vai
pelo id de `orchestrator.agent.model_ids` (`{"fable": "claude-fable-5-2"}`).

```bash
orch models                                        # etapas, quem escolheu cada modelo e o que está liberado
orch models set --skill review --model fable       # só para mim
orch models set --scope team --fixed sonnet        # o time inteiro num modelo (commite o .orch/config.json)
orch models set --ask on                           # perguntar o modelo a cada execução (/orch-run e o studio)
orch models reset --scope mine                     # volta a seguir o time
orch models check                                  # uma chamada mínima a cada modelo: quais este Claude Code pode usar
```

No studio, **Configurações › Modelos** mostra o mesmo: Automático ou Fixo, as etapas por parte (Refine, Plan, Build,
Ship) com as suas mudanças em destaque, **Editar etapas** para trocar uma a uma (com quanto cada modelo foi aprovado
de primeira e o custo médio nos últimos 30 dias), os modelos liberados e o interruptor de perguntar a cada execução.
Agentes não mudam essas escolhas.

Cada execução guarda no `workflow.jsonl` o modelo pedido, a regra que o escolheu e o que cada modelo de fato usou
(custo, tokens de entrada e saída, cache lido e gravado), do jeito que o Claude Code informa no `modelUsage`. O Claude
Code também chama sozinho um modelo pequeno para tarefas auxiliares, então uma execução pode aparecer com dois modelos.
Nos planos Pro e Max esse custo é uma estimativa a preço de API, não o valor cobrado. No Orch Studio, os custos do card
aparecem separados por modelo e mostram qual modelo cada fase usou.

## Servidores MCP

Os agentes do fluxo usam servidores MCP (GitHub, Jira, um banco, uma wiki) por conta própria, quando a tarefa pede.
O desenvolvedor conecta o servidor e escolhe as ferramentas no item **MCP** da barra lateral do Orch Studio (sempre
visível, vale para o studio todo; no celular fica em Mais), ou no terminal. Sem projeto escolhido, a tela mostra os seus
servidores (valem para todos os projetos); escolhendo um projeto, aparecem também os dele, o liga/desliga e as ferramentas:

```bash
orch mcp add --catalog github               # do catálogo: github, atlassian, linear, notion, sentry, postgres
orch mcp add pg --command "npx -y @modelcontextprotocol/server-postgres" --arg '${ORCH_MCP_PG_URL}'
orch mcp list                               # origem, situação, ferramentas liberadas
orch mcp test github                        # sobe ou chama o servidor e lista as ferramentas
orch mcp allow github --tool create_issue   # libera uma ferramenta que escreve (block desliga)
orch mcp disable github                     # tira o servidor dos agentes deste projeto
orch mcp login atlassian                    # login no navegador (--link: em outro computador)
orch mcp logout atlassian                   # sai e revoga o acesso quando o serviço permite
```

- **Onde fica:** `.mcp.json` do projeto (vai para o git e vale para o time), ou o `~/.claude.json` do desenvolvedor
  (só neste projeto ou em todos). Servidores de plugins aparecem só para leitura.
- **Adicionar:** a tela segue o que o servidor pede. Sem nada, é um clique; com um valor (token, URL do banco), um
  formulário curto; com login, você termina no navegador. O catálogo fica em
  `scripts/orchstudio/catalog/mcp/` (um arquivo por servidor) e a aba Registro MCP busca no registro oficial. Serviços
  que só aceitam apps registrados por você (Asana) mostram o endereço de retorno do Orch para cadastrar no app e pedem
  o client ID e o secret dele (o secret vai para o cofre). A aba Plugins lista os plugins dos marketplaces que o seu Claude Code conhece e que trazem servidores MCP;
  antes de instalar, mostra tudo o que vem junto (skills, comandos, agentes, hooks) e quem instala é o Claude Code.
- **Segredos:** digitados uma vez e guardados no cofre do sistema (Keychain, Credential Manager ou Secret Service); a
  configuração do servidor só tem a referência (`${ORCH_MCP_GITHUB_TOKEN}`). Um valor que parece token, senha ou URL com
  senha escrito no arquivo é recusado. Sem cofre, defina a variável de ambiente.
- **O que os agentes podem chamar:** ferramentas de leitura ficam liberadas; as que escrevem só depois que você libera.
  A escolha fica em `.orch/mcp.json` (versionado). Cada execução sem ninguém olhando recebe as ferramentas liberadas em
  `--allowedTools` e as bloqueadas em `--disallowedTools`; um servidor desligado, com erro ou sem login fica de fora.
- **Login (OAuth):** um servidor que pede login aparece como "Precisa de login" com o botão Entrar. O próprio Orch
  Studio faz o login: registra-se no serviço como "Orch Studio" (ou usa o seu app), e o navegador volta para
  `http://127.0.0.1:47318/api/mcp/oauth/callback` (a porta muda com `ORCH_OAUTH_PORT`). Os tokens ficam no cofre do
  sistema e se renovam sozinhos; o Claude Code pede o token ao Orch a cada conexão (`headersHelper` com
  `orch mcp token`), então funciona também num `claude` aberto à mão. Serviço que não aceita isso, ou quando você pede
  ("Entrar pelo Claude Code"), entra pelo `claude mcp login` (versão 2.1.186 ou mais nova). Dá para entrar por outro
  computador com um link, e o detalhe do servidor mostra quem entrou, até quando, e tem Sair.
- Agentes listam e testam servidores, mas nunca adicionam, removem ou liberam ferramentas.

## Ferramenta de gestão

O fluxo não depende de uma ferramenta: o card é só o identificador do card. Para ligar uma, ajuste `tracker` no
`.orch/config.json` e defina as credenciais como variáveis de ambiente (ou variáveis mascaradas do CI):

| `tracker.kind` | Ferramenta | Credenciais | `status_by_stage` |
| --- | --- | --- | --- |
| `none` | nenhuma (padrão) | — | — |
| `redmine` | Redmine e Easy Redmine | `ORCH_TRACKER_URL`, `ORCH_TRACKER_TOKEN` (chave da API) | id do status |
| `gitlab` | GitLab Issues (`tracker.project`: id ou grupo/projeto) | `ORCH_TRACKER_URL`, `ORCH_TRACKER_TOKEN` | label a acrescentar |
| `jira` | Jira Cloud ou Data Center | `ORCH_TRACKER_URL`, `ORCH_TRACKER_TOKEN` e, para Cloud, `ORCH_TRACKER_USER` (e-mail) | id da transição |

`tracker.card_pattern` diz como achar o card no nome da branch e nos commits, e `tracker.type_by_kind` liga o tipo
do card na ferramenta (tracker, label ou issue type) ao tipo do card. Outra ferramenta entra como um adaptador novo em `orchstudio/infrastructure/trackers.py`.

## Contrato das skills com o motor

1. Toda sessão de agente roda com `ORCH_AGENT=1` (ou dentro do Claude Code): o motor recusa aprovações nessas sessões e os hooks bloqueiam antes.
2. Início e fim de cada execução com `orch event`, informando tokens e custo quando disponíveis.
3. Artefatos criados só com `orch scaffold`; nenhuma seção do template é removida.
4. `orch lint <card>` sem erros antes de terminar.
5. O `implement` só marca uma task como `done` depois de `orch verify` sair com código 0.

## Arquitetura do motor

O código segue Clean Architecture com DDD: as dependências apontam para dentro.

| Camada | Pasta | Conteúdo |
| --- | --- | --- |
| Domínio | `orchstudio/domain/` | Card (agregado), fluxos por tipo, IDs de rastreio, regras de lint, políticas, mascaramento, avaliação. Sem disco, git ou rede |
| Aplicação | `orchstudio/application/` | Casos de uso (um por intenção) e portas (interfaces para o mundo externo) |
| Infraestrutura | `orchstudio/infrastructure/` | Adaptadores: markdown, arquivos, git, SQLite, GitLab, ferramentas de gestão (Redmine, GitLab Issues, Jira), diagnóstico |
| Interface | `orchstudio/interface/` | CLI, apresentação e a montagem das dependências |

Cada regra de lint é uma classe; uma regra nova entra sem alterar as outras. Todo texto em português que o motor
escreve em documentos do time fica em `orchstudio/domain/vocabulary.py`, junto com os títulos das seções dos templates.

## Testes

```
python -m unittest discover -s tests -t .
```

`tests/test_domain.py` testa domínio e casos de uso com objetos em memória. `tests/test_cli.py` roda o CLI de
verdade em repositórios git temporários: fluxos de feature, bug e hotfix, segurança das
aprovações, mascaramento e métricas. `tests/test_integration_run.py` sobe uma API HTTP de verdade como processo
separado, roda cenários pela rede, confere o JUnit lido, o relatório preenchido, os logs guardados em falha, o
ambiente derrubado e as tabelas de testes no SQLite. `tests/test_orchestrator.py` roda o `orch run` com um
agente falso que escreve artefatos de verdade: do card ao fim, com rejeição, reparo pelo lint, paralelismo, achado de
review devolvido ao implement, suítes de teste, orçamento, tentativas esgotadas e lock. `tests/test_code_scan.py` cobre
SARIF e uma API do SonarQube simulada. `tests/test_install.py` monta o pacote, instala num ambiente virtual
sem rede, prepara um repositório vazio com `orch init` e confere o autocompletar. `tests/test_questions.py` cobre as
perguntas no terminal (com um pseudo-terminal de verdade), o `orch ask`, os adaptadores das ferramentas de gestão e o
harness do Claude Code: skills e subagentes instalados, frontmatter válido, hooks bloqueando aprovação e escrita nos
arquivos do motor, lint devolvido depois de editar, `Stop` de agente com lint falhando, mescla do `settings.json`,
`orch doctor` e os flags do agente.

## IDs de rastreio

`CRITERION-n` critério de aceite, `DECISION-n` decisão, `TEST-n` caso de teste, `TASK-n` task do plano, `PROMPT-n` prompt,
`DEVIATION-n` desvio, `QUESTION-n` dúvida em aberto, `FINDING-n` achado de review, `DEFECT-n` defeito, `ACTION-n` ação de postmortem. A feature faz análise
técnica por padrão; pular exige `analysis: skip` com motivo no spec.md, aprovado no gate 1. Plano com mais de
`max_plan_steps` tasks (padrão 8) gera aviso para quebrar o card. Não há QA separado: o dev que implementou valida a mudança antes do deploy.

## Skills versionadas

As skills ficam em `.claude/skills/<skill>/SKILL.md`, com `version` no frontmatter e `CHANGELOG.md` ao lado. Toda
mudança passa por `orch skills release <skill> --bump patch|minor|major --note "..."`, feita por um desenvolvedor (o
motor recusa agentes e bots), que grava a versão no SKILL.md, a entrada no changelog e o registro em
`.orch/skills.lock.json`. O `orch skills check` (job `orch-skills` no CI) reprova mudança sem release e versão editada à
mão. Os artefatos gravam a versão da skill que os produziu e o lint recusa versão não liberada. No SQLite, `skills` e
`skill_versions` guardam o histórico, e o `orch report` compara as versões de cada skill.

## Análise estática no review

`orch code-scan <card>` roda as ferramentas de `code_analysis.tools` (Checkstyle, PMD, SpotBugs, ESLint, lidas em
SARIF) e consulta o quality gate e as issues de código novo no SonarQube (`SONAR_HOST_URL`, `SONAR_TOKEN`). Escreve a
seção "Análise estática" do `review.md`, transforma problemas blocker e major em `FINDING-n` abertos e marca como
corrigidos os que sumiram na nova análise. O review só é aprovado com análise feita e quality gate aprovado (ou
falha aceita por um desenvolvedor num FINDING `[accepted]`). Fica em `code_scans` e `code_issues` no SQLite.

## Orquestrador

`orch run <card>` leva o card do estado atual até o próximo gate humano, sem ninguém disparar skill por skill.
É um loop de reconciliação durável: a cada volta lê os artefatos e o diário `cards/<card>/workflow.jsonl`,
decide as próximas atividades, roda o agente (Claude Code headless, `claude -p`, com `ORCH_AGENT=1`, o modelo de
cada skill e limite de turnos) ou a suíte de testes e
registra tudo. Roda em paralelo o que é independente (análise e plano de testes, prompts), corrige sozinho o que
o lint reprova (até `max_repairs` rodadas com os erros no prompt), manda achados de review e testes que falham
de volta ao implement, para em cada gate humano e retoma do mesmo ponto no próximo `orch run`. Devolução de uma
desenvolvedor (`orch reject --reason`) vira instrução no prompt da próxima execução. Limites: tentativas por atividade,
rodadas de correção, orçamento em dólares por card e um lock com prazo para dois runs não pegarem o mesmo card.
Configuração em `orchestrator` no `.orch/config.json`; o comando do agente é trocável.

## Testes automatizados da aplicação

Cada caso do plano de testes tem um nível (`unit`, `integration`, `e2e`, `contract`, `manual`) e diz se é
automatizado. Feature exige casos automatizados de `unit` e `integration`; bug e hotfix exigem `integration`
(ajuste em `required_test_levels`). As suítes ficam em `test_suites` no `.orch/config.json`:

| Chave | Obrigatória | Para quê |
| --- | --- | --- |
| `run` | sim | Comando que roda os testes |
| `reports` | sim, com `results: reports` | Padrões dos JUnit XML gerados (`target/failsafe-reports/TEST-*.xml`) |
| `results` | não | `reports` (padrão, um resultado por caso) ou `exit_code`, para quem não gera JUnit: todos os casos automatizados do nível da suíte passam com saída 0 e falham com outra |
| `requires` | não | Arquivos que precisam existir no repositório (`mvnw`, `web/package.json`); sem eles a suíte fica de fora. Vale também para cada analisador de `code_analysis` e para o `sonarqube` |
| `up` / `down` | não | Sobe e derruba o ambiente; o `down` roda sempre |
| `health` / `health_timeout` | não | URL que precisa responder antes de rodar (padrão 180 s) |
| `logs` | não | Comando que captura os logs da aplicação quando algo falha |
| `env` / `cwd` / `timeout` | não | Variáveis, pasta e limite de tempo de cada comando (padrão 900 s) |

Os padrões do Orch Studio (Maven, Docker Compose, a pasta `web/`) trazem `requires`, então um repositório sem Maven não tenta
rodar `./mvnw`: o `orch doctor` lista o que ficou de fora. Se um comando configurado não existir ("No such file",
"command not found"), o `orch run` para na hora com o motivo, em vez de tentar três vezes. Exemplo para um projeto Java
sem Maven, com testes num `main`:

```json
"test_suites": {"integration": {"run": "javac -d bin $(find src -name '*.java') && java -cp bin app.AllTests",
                                "results": "exit_code"}}
```

O nome de cada teste começa com o ID do caso (`@DisplayName("TEST-3 ...")`). O lint cobra que todo caso
automatizado tenha resultado de uma execução e que o Relatório de testes (`review.md`) concorde com a última execução.
O SQLite guarda os casos com cenário e nível (`test_cases`), as execuções (`test_runs`) e cada teste executado
(`test_executions`), e o `orch report` mostra automação por nível, suítes verdes, testes instáveis e os mais lentos.
