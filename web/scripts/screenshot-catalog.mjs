/** Design screenshot catalog: Ladle story id → English file base + optional wait selector. */
export const SCREENSHOTS = [
  // Splash
  { story: "splash--splash-iniciando", file: "splash-starting", selector: ".splash-screen", localeOptional: true },
  { story: "splash--splash-erro", file: "splash-server-error", selector: ".splash-screen", localeOptional: true },
  { story: "splash--splash-sem-chave", file: "splash-missing-token", selector: ".splash-screen", localeOptional: true },
  {
    story: "splash--splash-movimento-reduzido",
    file: "splash-reduced-motion",
    selector: ".splash-screen",
    localeOptional: true,
  },

  // Home
  { story: "home--home-com-decisoes", file: "home-with-decisions", selector: ".home-page" },
  { story: "home--home-agentes", file: "home-agents-running", selector: ".home-page" },
  { story: "home--home-em-dia", file: "home-all-clear", selector: ".home-page" },
  { story: "home--home-com-erro", file: "home-error", selector: ".home-page" },
  { story: "home--home-primeiro-uso", file: "home-first-use", selector: ".home-page" },
  { story: "home--home-carregando", file: "home-loading", selector: ".animate-shimmer, .home-page" },

  // Project kanban
  {
    story: "project-kanban--projeto-com-decisoes",
    file: "project-kanban-with-decisions",
    selector: ".kanban-page, .project-kanban",
  },
  {
    story: "project-kanban--projeto-agentes",
    file: "project-kanban-agents",
    selector: ".kanban-page, .project-kanban",
  },
  {
    story: "project-kanban--projeto-em-dia",
    file: "project-kanban-shipped",
    selector: ".kanban-page, .project-kanban",
  },
  {
    story: "project-kanban--projeto-com-erro",
    file: "project-kanban-error",
    selector: ".kanban-page, .project-kanban",
  },
  {
    story: "project-kanban--projeto-sem-cards-meus",
    file: "project-kanban-no-my-cards",
    selector: ".kanban-page, .project-kanban",
  },
  {
    story: "project-kanban--projeto-preparando",
    file: "project-kanban-preparing",
    selector: ".kanban-setup, .kanban-page",
  },
  {
    story: "project-kanban--projeto-preparando-claude",
    file: "project-kanban-preparing-no-claude",
    selector: ".kanban-setup, .kanban-page",
  },
  {
    story: "project-kanban--projeto-carregando",
    file: "project-kanban-loading",
    selector: ".animate-shimmer, .kanban-page",
  },
  {
    story: "project-kanban--projeto-commitar",
    file: "project-kanban-commit",
    selector: ".kanban-page, .project-kanban",
  },

  // Card journey
  { story: "card-journey--refinamento", file: "card-refinement", selector: ".card-journey, .card-page" },
  { story: "card-journey--carregando", file: "card-loading", selector: ".animate-shimmer, .card-journey, .card-page" },
  { story: "card-journey--erro", file: "card-error", selector: ".card-journey, .card-page" },

  // Review
  { story: "review--geral", file: "review-overview", selector: ".review-stack" },
  { story: "review--guiada", file: "review-guided", selector: ".review-stack" },
  { story: "review--testes", file: "review-tests", selector: ".review-stack" },
  { story: "review--rastreio", file: "review-trace", selector: ".review-stack" },
  { story: "review--tempo", file: "review-timeline", selector: ".review-stack" },
  { story: "review--custos", file: "review-costs", selector: ".review-stack" },
  { story: "review--vazio", file: "review-empty", selector: ".review-stack" },
  { story: "review--carregando", file: "review-loading", selector: ".review-stack" },
  { story: "review--erro", file: "review-error", selector: ".review-stack" },

  // Live
  { story: "live--rodando", file: "live-running", selector: ".live-page" },
  { story: "live--terminou", file: "live-finished", selector: ".live-page" },
  { story: "live--erro", file: "live-error", selector: ".live-page" },
  { story: "live--nenhuma", file: "live-no-run", selector: ".live-page" },
  { story: "live--carregando", file: "live-loading", selector: ".live-page" },
  { story: "live--desconectado", file: "live-disconnected", selector: ".live-page" },

  // Doctor
  { story: "doctor--parado", file: "doctor-stopped", selector: ".doctor-stack, .doctor-head" },
  { story: "doctor--contexto", file: "doctor-context", selector: ".doctor-stack" },
  { story: "doctor--primeira", file: "doctor-first-run", selector: ".doctor-stack" },
  { story: "doctor--avisos", file: "doctor-warnings", selector: ".doctor-stack" },
  { story: "doctor--tudo-ok", file: "doctor-all-clear", selector: ".doctor-stack" },
  { story: "doctor--verificando", file: "doctor-checking", selector: ".doctor-stack" },
  { story: "doctor--carregando", file: "doctor-loading", selector: ".doctor-stack" },
  { story: "doctor--erro", file: "doctor-error", selector: ".doctor-stack" },
  { story: "doctor--dialogo-avisos", file: "doctor-warnings-dialog", selector: '[role="dialog"]' },

  // New card
  { story: "new-card--escrever", file: "new-card-compose", selector: '[role="dialog"]' },
  { story: "new-card--bug", file: "new-card-bug", selector: '[role="dialog"]' },
  { story: "new-card--tracker", file: "new-card-tracker", selector: '[role="dialog"]' },
  { story: "new-card--bloqueado", file: "new-card-blocked", selector: '[role="dialog"]' },
  { story: "new-card--enviando", file: "new-card-submitting", selector: '[role="dialog"]' },
  { story: "new-card--sucesso", file: "new-card-success", selector: '[role="dialog"]' },
  { story: "new-card--erro", file: "new-card-error", selector: '[role="dialog"]' },

  // Sprints
  { story: "sprints--lista", file: "sprints-list", selector: ".sprints-stack" },
  { story: "sprints--detalhe", file: "sprints-detail", selector: ".sprints-stack, .sprints-hero-grid" },
  { story: "sprints--vazio", file: "sprints-empty", selector: ".sprints-stack" },
  { story: "sprints--sem-hoje", file: "sprints-no-sprint-today", selector: ".sprints-stack" },
  { story: "sprints--carregando", file: "sprints-loading", selector: ".sprints-stack" },
  { story: "sprints--erro", file: "sprints-error", selector: ".sprints-stack" },
  { story: "sprints--remover", file: "sprints-remove-dialog", selector: '[role="dialog"]' },

  // Notifications
  { story: "notifications--todas", file: "notifications-all", selector: ".notifications-page" },
  { story: "notifications--nao-lidas", file: "notifications-unread", selector: ".notifications-page" },
  { story: "notifications--voce", file: "notifications-needs-you", selector: ".notifications-page" },
  { story: "notifications--por-projeto", file: "notifications-by-project", selector: ".notifications-page" },
  { story: "notifications--popover", file: "notifications-bell-popover", selector: '[role="dialog"], [role="menu"]' },
  { story: "notifications--vazio", file: "notifications-empty", selector: ".notifications-page" },
  { story: "notifications--carregando", file: "notifications-loading", selector: ".notifications-page" },
  { story: "notifications--erro", file: "notifications-error", selector: ".notifications-page" },

  // Command palette
  { story: "command-palette--aberta", file: "command-palette-open", selector: ".cmd-pal-dialog" },
  { story: "command-palette--buscando", file: "command-palette-searching", selector: ".cmd-pal-dialog" },
  { story: "command-palette--acoes-bloqueadas", file: "command-palette-blocked", selector: ".cmd-pal-dialog" },
  { story: "command-palette--nada-encontrado", file: "command-palette-empty", selector: ".cmd-pal-dialog" },
  { story: "command-palette--erro", file: "command-palette-error", selector: ".cmd-pal-dialog" },
  { story: "command-palette--teclado", file: "command-palette-shortcuts", selector: ".cmd-pal-dialog" },

  // Settings
  { story: "settings--perfil", file: "settings-profile", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--interface", file: "settings-interface", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--modelos", file: "settings-models", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--fluxo", file: "settings-flow", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--carregando", file: "settings-loading", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--erro-salvar", file: "settings-save-error", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--validacao", file: "settings-validation", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--salvo", file: "settings-saved", selector: ".settings-dialog, [role='dialog']" },
  { story: "settings--tema-claro", file: "settings-light-theme", selector: ".settings-dialog, [role='dialog']" },

  // Popovers
  { story: "popovers--menu-novo", file: "popovers-new-menu", selector: '[role="menu"]' },
  { story: "popovers--menu-projeto", file: "popovers-project-menu", selector: '[role="menu"]' },
  { story: "popovers--menu-conta", file: "popovers-account-menu", selector: '[role="menu"]' },
  { story: "popovers--popover-atualizacao", file: "popovers-update-rail", selector: '[role="dialog"]' },
  { story: "popovers--dialog-detalhes", file: "popovers-card-details", selector: '[role="dialog"]' },
  { story: "popovers--dialog-confirmar", file: "popovers-confirm-destructive", selector: '[role="dialog"]' },
  { story: "popovers--toast-aviso", file: "popovers-toast", selector: '[role="status"]' },

  // Foundations
  { story: "design-system-component-catalog--component-catalog", file: "foundations-catalog", selector: "#ladle-root" },
  { story: "design-system-shell-preview--shell-preview", file: "foundations-shell", selector: "#ladle-root" },
];
