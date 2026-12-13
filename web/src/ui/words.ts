import type { I18nKey } from "./i18n/index.ts";

// Situation labels shared across Home, Projects, Sprints, and the board (`t(WORD.*)`).
export const WORD = {
  agents: "ui.agents.working",
  you: "ui.needs.you",
  ready: "ui.ready.to.continue",
  staging: "ui.in.staging",
  shipped: "ui.shipped.2",
  blocked: "ui.blocked.3",
  cost: "ui.ai.cost",
  cards: "ui.cards",
  inProgress: "ui.cards.in.progress.2",
  firstTime: "ui.approved.first.time",
  cycle: "ui.average.cycle",
} as const satisfies Record<string, I18nKey>;

/** One icon per situation of a card, the same in every board, list and number of the studio. */
export const WORD_ICON = {
  agents: "bot",
  you: "hand",
  ready: "resume",
  staging: "flask",
  shipped: "rocket",
  blocked: "lock",
} as const;
