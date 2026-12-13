import {
  boardColumn,
  pendingDecision,
  tileView,
  type BoardColumn,
  type CardSummary,
  type CardType,
} from "./card.ts";

/** Visual kind for kanban cards (faixa lateral de 3 px). */
export type KanbanKind = "you" | "bad" | "agent" | "ok" | "idle";

export type KanbanSituationFilter = "all" | KanbanKind;

export type KanbanOwnerFilter = "mine" | "all";

export function kanbanKind(card: CardSummary): KanbanKind {
  if (tileView(card).tone === "bad" || card.situation === "blocked") return "bad";
  if (pendingDecision(card)) return "you";
  if (card.situation === "agent") return "agent";
  if (card.situation === "done") return "ok";
  return "idle";
}

export function kanbanMatchesSituation(card: CardSummary, filter: KanbanSituationFilter): boolean {
  if (filter === "all") return true;
  return kanbanKind(card) === filter;
}

export function kanbanMatchesType(card: CardSummary, type: "all" | CardType): boolean {
  if (type === "all") return true;
  return card.type === type;
}

export function kanbanMatchesQuery(card: CardSummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return `${card.id} ${card.title}`.toLowerCase().includes(q);
}

export function kanbanMatchesOwners(card: CardSummary, owners: string[]): boolean {
  if (!owners.length) return true;
  const by = card.facts.createdBy.toLowerCase();
  return owners.some((o) => o.toLowerCase() === by);
}

export function kanbanIsMine(card: CardSummary, profileEmail: string): boolean {
  const mine = profileEmail.trim().toLowerCase();
  if (!mine) return false;
  return card.facts.createdBy.trim().toLowerCase() === mine;
}

export function filterKanbanCards(
  cards: CardSummary[],
  opts: {
    query: string;
    type: "all" | CardType;
    owners: string[];
    ownerScope: KanbanOwnerFilter;
    profileEmail: string;
    situation: KanbanSituationFilter;
  },
): CardSummary[] {
  let out = cards.filter(
    (c) =>
      kanbanMatchesQuery(c, opts.query) &&
      kanbanMatchesType(c, opts.type) &&
      kanbanMatchesOwners(c, opts.owners),
  );
  if (opts.ownerScope === "mine") {
    out = out.filter((c) => kanbanIsMine(c, opts.profileEmail));
  }
  if (opts.situation !== "all") {
    out = out.filter((c) => kanbanMatchesSituation(c, opts.situation));
  }
  return out;
}

export function kanbanSituationCounts(cards: CardSummary[]): Record<KanbanSituationFilter, number> {
  const base = { all: cards.length, you: 0, bad: 0, agent: 0, ok: 0, idle: 0 };
  for (const c of cards) base[kanbanKind(c)] += 1;
  return base;
}

export interface KanbanColumnDef {
  key: BoardColumn | CardType;
  title: string;
  icon: "bot" | "hand" | "play" | "target" | "check" | "sparkle" | "bug" | "zap";
  color: string;
  empty: string;
  hint: string;
  wip?: number;
}

export const KANBAN_STATE_COLUMNS: KanbanColumnDef[] = [
  {
    key: "agent",
    title: "Agentes rodando",
    icon: "bot",
    color: "#60a5fa",
    empty: "Nenhum agente rodando",
    hint: "Quando um card estiver em implementação ou revisão automática, ele aparece aqui.",
    wip: 2,
  },
  {
    key: "you",
    title: "Precisa de você",
    icon: "hand",
    color: "#f5a524",
    empty: "Nada esperando decisão",
    hint: "Decisões de aprovação, commit ou deploy ficam nesta coluna.",
  },
  {
    key: "waiting",
    title: "Prontos para continuar",
    icon: "play",
    color: "#8a93b8",
    empty: "Nada parado",
    hint: "Cards prontos para o próximo passo do fluxo.",
  },
  {
    key: "homolog",
    title: "Em homologação",
    icon: "target",
    color: "#8a93b8",
    empty: "Nada em homologação",
    hint: "Validação em homologação antes de produção.",
  },
  {
    key: "done",
    title: "Entregues",
    icon: "check",
    color: "#4ade80",
    empty: "Nada entregue ainda",
    hint: "Cards já em produção.",
  },
];

export const KANBAN_TYPE_COLUMNS: KanbanColumnDef[] = [
  {
    key: "feature",
    title: "feature",
    icon: "sparkle",
    color: "#8a93b8",
    empty: "Nenhum feature",
    hint: "Novas funcionalidades.",
  },
  {
    key: "bug",
    title: "bug",
    icon: "bug",
    color: "#8a93b8",
    empty: "Nenhum bug",
    hint: "Correções de defeito.",
  },
  {
    key: "hotfix",
    title: "hotfix",
    icon: "zap",
    color: "#8a93b8",
    empty: "Nenhum hotfix",
    hint: "Correções urgentes em produção.",
  },
];

export function columnForCard(card: CardSummary, group: "state" | "type"): BoardColumn | CardType {
  return group === "state" ? boardColumn(card) : card.type;
}