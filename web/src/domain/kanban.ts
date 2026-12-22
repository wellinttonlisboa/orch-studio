import { boardColumn, pendingDecision, tileView, type BoardColumn, type CardSummary, type CardType } from "./card.ts";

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

/** Git e-mail of the card owner; summary.owner is authoritative when facts.createdBy is a display name. */
export function cardOwnerEmail(card: CardSummary): string {
  const top = (card.owner ?? "").trim().toLowerCase();
  if (top) return top;
  const by = card.facts.createdBy.trim().toLowerCase();
  return by.includes("@") ? by : "";
}

export function kanbanIsMine(card: CardSummary, profileEmail: string): boolean {
  const mine = profileEmail.trim().toLowerCase();
  if (!mine) return false;
  const owner = cardOwnerEmail(card);
  if (owner) return owner === mine;
  return card.facts.createdBy.trim().toLowerCase() === mine;
}

/** The query of the cards list: the API filters, searches, sorts, pages and counts (GET /projects/{pid}/cards). */
export interface CardListParams {
  q: string;
  status: KanbanKind[];
  types: CardType[];
  owners: string[];
  scope: KanbanOwnerFilter;
  group: "state" | "type";
  column?: string;
  sort?: "id" | "title" | "updated" | "cost";
  order?: "asc" | "desc";
  page: number;
  pageSize: number;
}

/** One page of the list, with the total and what each filter would show. */
export interface CardListPage {
  items: CardSummary[];
  total: number;
  page: number;
  pageSize: number;
  counts: {
    status: Record<KanbanSituationFilter, number>;
    scope: { mine: number; all: number };
    columns: Record<string, number>;
    peers: { you: number; bad: number };
  };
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
    title: "ui.kanban.column.agent",
    icon: "bot",
    color: "var(--agent)",
    empty: "ui.kanban.column.empty.agent",
    hint: "",
    wip: 2,
  },
  {
    key: "you",
    title: "ui.kanban.column.you",
    icon: "hand",
    color: "var(--you)",
    empty: "ui.kanban.column.empty.you",
    hint: "",
  },
  {
    key: "waiting",
    title: "ui.kanban.column.waiting",
    icon: "play",
    color: "var(--faint)",
    empty: "ui.kanban.column.empty.waiting",
    hint: "",
  },
  {
    key: "homolog",
    title: "ui.kanban.column.homolog",
    icon: "target",
    color: "var(--faint)",
    empty: "ui.kanban.column.empty.homolog",
    hint: "",
  },
  {
    key: "done",
    title: "ui.kanban.column.done",
    icon: "check",
    color: "var(--ok)",
    empty: "ui.kanban.column.empty.done",
    hint: "",
  },
];

export const KANBAN_TYPE_COLUMNS: KanbanColumnDef[] = [
  {
    key: "feature",
    title: "feature",
    icon: "sparkle",
    color: "var(--faint)",
    empty: "ui.kanban.column.empty.feature",
    hint: "",
  },
  {
    key: "bug",
    title: "bug",
    icon: "bug",
    color: "var(--faint)",
    empty: "ui.kanban.column.empty.bug",
    hint: "",
  },
  {
    key: "hotfix",
    title: "hotfix",
    icon: "zap",
    color: "var(--faint)",
    empty: "ui.kanban.column.empty.hotfix",
    hint: "",
  },
];

export function columnForCard(card: CardSummary, group: "state" | "type"): BoardColumn | CardType {
  return group === "state" ? boardColumn(card) : card.type;
}
