// The names of the studio's situations and numbers: one word for one thing, on every screen (Home, Projects,
// Sprints, the board, the card). They are keys of the translations, so a change here changes every language.
export const WORD = {
  agents: "Agentes trabalhando",
  you: "Precisa de você",
  ready: "Prontos para continuar",
  staging: "Em homologação",
  shipped: "Entregues",
  blocked: "Bloqueados",
  cost: "Custo de IA",
  cards: "Cards",
  inProgress: "Cards em andamento",
  firstTime: "Aprovado de primeira",
  cycle: "Ciclo médio",
} as const;

/** One icon per situation of a card, the same in every board, list and number of the studio. */
export const WORD_ICON = {
  agents: "bot",
  you: "hand",
  ready: "resume",
  staging: "flask",
  shipped: "rocket",
  blocked: "lock",
} as const;
