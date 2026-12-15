# Glossary

One canonical term per concept, in the three languages of the studio. The UI catalogs
(`web/src/ui/i18n/catalog-*.ts`) must use these terms and avoid the banned synonyms; the guard
`web/test/i18n-glossary.test.ts` reads the table below and fails when a banned synonym shows up in a catalog
value. Change the term here first, then the catalogs.

How to read the banned columns: each entry is a phrase matched case-insensitively on whole words. Entries are
separated by `;`.

## Status terms

| Concept | en | pt-BR | es | Banned (en) | Banned (pt-BR) | Banned (es) |
| --- | --- | --- | --- | --- | --- | --- |
| A card or project waits for the developer | Needs you | Precisa de você | Te necesita | Waiting on you; Waiting for you; Awaiting you; Needs your attention; Pending on you | Espera você; Esperam você; Esperando você; Esperam por você; Espera por você; Aguardando você; Precisa da sua atenção | Te espera; Te esperan; Esperándote; Esperan por ti; Necesita tu atención; Necesitan tu atención |
| Nothing waits for the developer | Nothing needs you | Nada precisa de você | Nada te necesita | Nothing waiting on you; Nothing is waiting for you; No decision waiting for you; Nothing awaiting a decision | Nada esperando você; Nada espera você; Nada espera por você; Nada esperando decisão | Nada te espera; Nada esperándote; Nada esperando tu decisión; Ninguna decisión te espera |
| Count of decisions that wait | {n} decision needs you / {n} decisions need you | {n} decisão precisa de você / {n} decisões precisam de você | {n} decisión te necesita / {n} decisiones te necesitan | Decisions waiting for you; Decision waiting for you | Decisões esperando você; Decisão esperando você; Decisões esperam você | Decisiones esperándote; Decisión esperándote; Decisiones te esperan |
| Agents doing work | Agents working | Agentes trabalhando | Agentes trabajando | Agents running; Agent running; Agents active; No agents running; No agent running | Agentes rodando; Agente rodando; Agentes ativos; Nenhum agente rodando | Agentes en ejecución; Agente en ejecución; Agentes activos; Ningún agente en ejecución |
| A card between its start and its delivery | In progress | Em andamento | En curso | Cards in execution | Cards em execução; Em execução | Cards en ejecución |
| A card that reached production | Shipped | Entregue | Entregado | Cards delivered; Nothing delivered; Work was delivered; Delivered cards | Cards entregues e concluídos | Tarjetas entregadas |
| No activity, nothing to do | Idle | Inativo | Inactivo | Idle or inactive; Idle or waiting; Inactive | Parado ou aguardando; Parado ou sem atividade | Parado o en espera; Parado o sin actividad |
| Cost of the AI agents | AI cost | Custo de IA | Costo de IA | AI spend; AI usage cost | Custo IA; Gasto de IA; Gasto com IA | Costo IA; Gasto de IA |

## Domain nouns

| Concept | en | pt-BR | es | Banned (en) | Banned (pt-BR) | Banned (es) |
| --- | --- | --- | --- | --- | --- | --- |
| Unit of work | card | card | card (masculine: el card) | ticket | cartão; cartões | tarjeta; tarjetas |
| Time box | sprint | sprint (feminine: a sprint) | sprint (masculine: el sprint) | | | la sprint; una sprint; ninguna sprint; nueva sprint; esta sprint |
| Step of a plan | task | task | task (feminine: la task) | | tarefa; tarefas | tarea; tareas |
| Question the agent asks | question | dúvida | duda | | | |

## Empty states

| Concept | en | pt-BR | es | Banned (en) | Banned (pt-BR) | Banned (es) |
| --- | --- | --- | --- | --- | --- | --- |
| A list has no items | No {things} yet | Nenhum(a) {coisa} ainda | Aún no hay {cosas} | | Ainda sem | Aún sin |

- en: `No {things} yet`, or `Nothing {verb} yet` when there is no countable noun.
- pt-BR: `Nenhum(a) {coisa} ainda`.
- es: `Aún no hay {cosas}`, or `Nada {participio} aún`.

## Button verbs

- **Open** goes to a screen, a document or another app: Open card, Open in editor, Open details.
- **View** reads without leaving the current context, or switches how a list looks: View all, View as list.
- **Show / Hide** toggles something on the same screen or reveals it in the operating system: Show details, Show folder.
- **New {thing}** starts a creation flow (the entry point); **Create {thing}** is the button that confirms it.
- pt-BR and es keep the same split: Abrir / Ver / Mostrar; Novo / Criar (Nuevo / Crear).

## Deliberate differences (do not merge)

- **Up to date** (projects, Doctor, files, installed version) is not **Shipped** (cards). Up to date means nothing is
  left to do; Shipped means a card reached production.
- **Running** stays for processes and commands (a terminal command, a setup step). Agents are **working**.
- **Done** marks a step, a task or a check as finished. A card is never "done": it is shipped.
- **All clear** is the headline of the home screen when nothing needs the developer and no agent is working.
- Sentences may say "needs your decision" when they name what is needed; the status label is always **Needs you**.
- "Waiting for your commit" (a finished fix or task that only waits for the commit) is a different state from Needs you.

## Document headings

The documents the engine writes (spec, plan, review, sign-off, ADRs) have Portuguese headings. The reader shows them
through the `ui.doc.heading.*` keys, matched by the Portuguese text, so every heading of `.orch/templates` needs a
key there (`web/test/doc-headings.test.ts` checks it). Engine-written lines such as the sign-off decision
(`**Decisão:** approved (Ana Dev, 2026-12-10)`) are shown through `ui.doc.line.*`: the status goes through the
verdict keys and the date is formatted for the active language.
