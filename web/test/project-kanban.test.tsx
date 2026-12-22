/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { HomePage } from "../src/ui/pages/Home.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { kanbanKind } from "../src/domain/kanban.ts";
import { fakeCardList } from "./fake-cards-api.ts";
import { NO_FACTS, type CardSummary } from "../src/domain/card.ts";
import { cardSummary } from "../src/infrastructure/schemas.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const profile = { owner: "dev@test", name: "Wellintton", email: "dev@test", avatar: "", shortcuts: {} };
const project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Wellintton",
};

const summary = {
  today: "2026-12-13",
  days: [],
  cards: 2,
  open: 2,
  waiting: 1,
  agents: 1,
  blocked: 0,
  openByDay: [1, 2, 2, 2, 2, 2, 2],
  costByDay: [0, 0.02, 0, 0, 0, 0, 0],
  cost: 0.05,
  costBefore: 0.03,
  developers: [
    { user: "dev@test", name: "Wellintton", initials: "WL" },
    { user: "col@test", name: "Colega", initials: "CO" },
  ],
  sprint: { id: "S1", day: 3, workingDays: 10 },
  stack: "Python",
  findingsOpen: 0,
  lastActivityAt: "",
  live: null,
  doctorPending: 0,
};

const baseGate = {
  name: "feature",
  choice: "approve",
  reason: "",
  command: null,
  waiting: [{ target: "feature", what: "" }],
  openQuestions: [],
  proposedVerdict: null,
};

function fixture(over: Partial<CardSummary> = {}): CardSummary {
  return {
    id: "11",
    dir: "",
    title: "Minha feature",
    type: "feature",
    size: "medium",
    stage: "tasks",
    phase: "tasks",
    phaseIndex: 3,
    situation: "you",
    gate: baseGate,
    blocked: null,
    blockedDetail: null,
    cost: 0.01,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: null,
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, createdBy: "dev@test", tests: { total: 2, passed: 2, failed: 0, levels: {} } },
    live: null,
    ...over,
  };
}

const cardMineYou = fixture();
const cardColAgent = fixture({
  id: "22",
  title: "Card do colega",
  situation: "agent",
  gate: null,
  facts: { ...NO_FACTS, createdBy: "col@test" },
  live: { event: "text", text: "Implementando", skill: "implement", started: Date.now() },
});
const cardDone = fixture({
  id: "33",
  title: "Entregue",
  situation: "done",
  phase: "production",
  gate: null,
  facts: { ...NO_FACTS, createdBy: "col@test" },
});

const gitDirty = {
  branch: "main",
  upstream: "",
  ahead: 0,
  behind: 0,
  head: null,
  staged: [{ path: "a.py", code: "M" }],
  changed: [],
  untracked: [],
  log: [],
};

const gitClean = { ...gitDirty, staged: [], changed: [], untracked: [] };

const initPrepared = {
  prepared: true,
  claude: true,
  empty: [],
  needed: false,
  agent: true,
  running: false,
  log: "",
};

let boardPayload = [cardMineYou, cardColAgent, cardDone];
let gitPayload = gitClean;
let boardDelay = false;
let cardListRequests: URLSearchParams[] = [];

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/projects/demo/summary", () => HttpResponse.json(summary)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
  http.get("/api/projects/demo/init", () => HttpResponse.json(initPrepared)),
  http.get("/api/projects/demo/git", () => HttpResponse.json(gitPayload)),
  http.get("/api/projects/demo/board", async () => {
    if (boardDelay) await new Promise((r) => setTimeout(r, 120));
    return HttpResponse.json(boardPayload);
  }),
  http.get("/api/projects/demo/cards", async ({ request }) => {
    cardListRequests.push(new URL(request.url).searchParams);
    if (boardDelay) await new Promise((r) => setTimeout(r, 120));
    return fakeCardList(boardPayload, request);
  }),
);

beforeAll(() => {
  setLang("pt");
  localStorage.setItem("orch-studio-lang", "pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  boardPayload = [cardMineYou, cardColAgent, cardDone];
  gitPayload = gitClean;
  boardDelay = false;
  cardListRequests = [];
  localStorage.clear();
  localStorage.setItem("orch-studio-lang", "pt");
  setLang("pt");
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
      set: () => {},
      sub: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    openInEditor: async () => {},
    checkHealth: async () => {},
    createCard: async () => null,
    prepareProject: async () => true,
    loadHealth: async () => {},
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("kanban domain", () => {
  it("classifies the strip of a card", () => {
    expect(kanbanKind(cardMineYou)).toBe("you");
    expect(kanbanKind(cardColAgent)).toBe("agent");
    expect(kanbanKind(cardDone)).toBe("ok");
  });

  it("validates board with zod", () => {
    for (const c of boardPayload) {
      expect(cardSummary.safeParse(c).success).toBe(true);
    }
  });
});

describe("ProjectKanbanPage", () => {
  it("shows KPIs, decision queue, and columns", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    render(wrap(<HomePage project={project} newCard={false} />));
    expect(await screen.findByRole("heading", { name: "orch-demo" })).toBeTruthy();
    const desktop = await screen.findByTestId("kanban-desktop");
    await waitFor(() =>
      expect(within(desktop).getAllByText("Minha feature", { hidden: true }).length).toBeGreaterThan(0),
    );
    expect(within(desktop).getAllByText("Precisa de você", { hidden: true }).length).toBeGreaterThan(0);
    expect(within(desktop).getByText("Card do colega", { hidden: true })).toBeTruthy();
  });

  it("Commit stays amber with git changes", async () => {
    gitPayload = gitDirty;
    render(wrap(<HomePage project={project} newCard={false} />));
    await screen.findByRole("heading", { name: "orch-demo" });
    const commit = await screen.findByRole("button", { name: /Commitar/i });
    expect(commit.getAttribute("data-variant") ?? commit.className).toMatch(/you|attention/i);
  });

  it("loading state shows skeletons then cards", async () => {
    boardDelay = true;
    render(wrap(<HomePage project={project} newCard={false} />));
    await waitFor(() => expect(document.querySelector(".animate-shimmer")).toBeTruthy());
    await waitFor(() => expect(screen.getAllByText("Minha feature").length).toBeGreaterThan(0), { timeout: 3000 });
  });

  it("shows empty when filtering with no own cards", async () => {
    boardPayload = [cardColAgent, cardDone];
    localStorage.setItem("orch:kanban-owner", "mine");
    render(wrap(<HomePage project={project} newCard={false} />));
    const mobile = await screen.findByTestId("kanban-mobile");
    await waitFor(() => expect(within(mobile).getByText("Sem cards seus")).toBeTruthy());
    expect(
      within(await screen.findByTestId("kanban-desktop")).getByText("Sem cards seus", { hidden: true }),
    ).toBeTruthy();
  });

  it("See all from teammate warning", async () => {
    boardPayload = [
      fixture({ id: "10", title: "Meu parado", situation: "ready", gate: null }),
      fixture({
        id: "22",
        title: "Card do colega",
        situation: "blocked",
        blocked: "erro",
        gate: null,
        facts: { ...NO_FACTS, createdBy: "col@test" },
      }),
    ];
    localStorage.setItem("orch:kanban-owner", "mine");
    const user = userEvent.setup();
    render(wrap(<HomePage project={project} newCard={false} />));
    await screen.findByRole("heading", { name: "orch-demo" });
    const link = await screen.findByRole("button", { name: "Ver todos" });
    await user.click(link);
    expect(screen.getAllByText("Card do colega").length).toBeGreaterThan(0);
  });
});

async function renderDesktop() {
  render(wrap(<HomePage project={project} newCard={false} />));
  const desktop = await screen.findByTestId("kanban-desktop");
  const bar = await within(desktop).findByRole("group", { name: "Cards", hidden: true });
  return { desktop, bar };
}

describe("Cards toolbar", () => {
  it("keeps the filters on the left and the group menu and the view toggle on the right of one row", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    const { desktop, bar } = await renderDesktop();
    expect(desktop.querySelectorAll("[data-list-toolbar]")).toHaveLength(1);
    const filters = bar.firstElementChild as HTMLElement;
    const view = bar.lastElementChild as HTMLElement;
    expect(within(filters).getByRole("radiogroup", { name: "Filtrar por situação", hidden: true })).toBeTruthy();
    expect(within(filters).getByRole("radiogroup", { name: "Dono dos cards", hidden: true })).toBeTruthy();
    expect(within(view).getByRole("button", { name: "Agrupar: Por estado", hidden: true })).toBeTruthy();
    expect(within(view).getByRole("radiogroup", { name: "Visualização", hidden: true })).toBeTruthy();
    expect(view.className).toContain("justify-end");
  });

  it("fills the status badges by meaning and leaves an empty one as an outline", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    const { bar } = await renderDesktop();
    const chips = within(bar).getByRole("radiogroup", { name: "Filtrar por situação", hidden: true });
    const badge = (name: RegExp) =>
      within(within(chips).getByRole("radio", { name, hidden: true })).getByText(/^\d+$/, { ignore: "" });
    await waitFor(() => expect(badge(/Precisa de você/).textContent).toBe("1"));
    expect(badge(/Precisa de você/).className).toContain("bg-you");
    expect(badge(/Entregue/).className).toContain("bg-[#86efac]");
    expect(badge(/Com erro/).textContent).toBe("0");
    expect(badge(/Com erro/).className).toContain("bg-transparent");
    expect(badge(/Com erro/).className).not.toContain("bg-[#fca5a5]");
  });

  it("asks the API for the status, the search and the group, and shows its counts", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    const user = userEvent.setup();
    const { desktop, bar } = await renderDesktop();
    await waitFor(() => expect(cardListRequests.length).toBeGreaterThan(0));
    expect(cardListRequests.every((p) => p.get("scope") === "all" && p.get("status") === "")).toBe(true);
    await user.click(within(bar).getByRole("radio", { name: /Precisa de você/, hidden: true }));
    await waitFor(() => expect(cardListRequests.some((p) => p.get("status") === "you")).toBe(true));
    await waitFor(() => {
      expect(within(desktop).queryByText("Card do colega", { hidden: true })).toBeNull();
      expect(within(desktop).getAllByText("Minha feature", { hidden: true }).length).toBeGreaterThan(0);
    });
    await user.type(within(bar).getByRole("textbox", { name: "Buscar ou filtrar cards", hidden: true }), "feat");
    await waitFor(() => expect(cardListRequests.some((p) => p.get("q") === "feat")).toBe(true));
    await user.click(within(bar).getByRole("button", { name: "Agrupar: Por estado", hidden: true }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Por tipo" }));
    await waitFor(() => expect(cardListRequests.some((p) => p.get("group") === "type")).toBe(true));
    expect(within(bar).getByRole("button", { name: "Agrupar: Por tipo", hidden: true })).toBeTruthy();
  });

  it("renders the Filters popover in a document portal outside the toolbar scroller", async () => {
    mockViewportWidth(1440);
    localStorage.setItem("orch:kanban-owner", "all");
    const user = userEvent.setup();
    const { bar } = await renderDesktop();
    const scroller = bar.querySelector("[data-list-toolbar-filters]") as HTMLElement;
    await user.click(within(bar).getByRole("button", { name: /Filtros/, hidden: true }));
    const dialog = await screen.findByRole("dialog", { name: "Filtros", hidden: true });
    expect(dialog).toHaveAttribute("data-filter-field-popover");
    expect(dialog.parentElement).toBe(document.body);
    expect(scroller.contains(dialog)).toBe(false);
  });

  it("keeps the group menu at 36px on desktop and does not add mobile-touch", async () => {
    mockViewportWidth(1440);
    localStorage.setItem("orch:kanban-owner", "all");
    const { bar } = await renderDesktop();
    const view = bar.lastElementChild as HTMLElement;
    const group = within(view).getByRole("button", { name: "Agrupar: Por estado", hidden: true });
    expect(group.className).toContain("max-md:min-h-11");
    expect(group.className).toContain("h-9");
  });

  it("shows every status chip in the toolbar scroller at 1100px", async () => {
    mockViewportWidth(1100);
    localStorage.setItem("orch:kanban-owner", "all");
    const { bar } = await renderDesktop();
    const chips = within(bar).getByRole("radiogroup", { name: "Filtrar por situação", hidden: true });
    expect(within(chips).getByRole("radio", { name: /Agentes/, hidden: true })).toBeTruthy();
    expect(within(chips).getByRole("radio", { name: /Entregue/, hidden: true })).toBeTruthy();
    expect(within(chips).getByRole("radio", { name: /Inativo/, hidden: true })).toBeTruthy();
  });

  it("does not let status chips sit under the group menu between 1200px and 1440px", async () => {
    mockViewportWidth(1320);
    localStorage.setItem("orch:kanban-owner", "all");
    const { bar } = await renderDesktop();
    const filters = bar.firstElementChild as HTMLElement;
    const view = bar.lastElementChild as HTMLElement;
    const chips = within(filters).getByRole("radiogroup", { name: "Filtrar por situação", hidden: true });
    const shipped = within(chips).getByRole("radio", { name: /Entregue/, hidden: true });
    const group = within(view).getByRole("button", { name: "Agrupar: Por estado", hidden: true });
    const chipBox = shipped.getBoundingClientRect();
    const groupBox = group.getBoundingClientRect();
    expect(chipBox.right).toBeLessThanOrEqual(groupBox.left + 1);
  });

  it('counts "Meus cards" when owner email is on the card but createdBy is a display name', async () => {
    boardPayload = [
      fixture({
        id: "44",
        title: "Melhorar o projeto",
        owner: "dev@test",
        ownerName: "Wellintton",
        facts: { ...NO_FACTS, createdBy: "Wellintton Lisboa" },
      }),
    ];
    localStorage.setItem("orch:kanban-owner", "mine");
    const { bar } = await renderDesktop();
    const ownerSeg = within(bar).getByRole("radiogroup", { name: "Dono dos cards", hidden: true });
    await waitFor(() =>
      expect(
        within(within(ownerSeg).getByRole("radio", { name: /Meus cards/, hidden: true })).getByText("1").textContent,
      ).toBe("1"),
    );
  });

  it("clears every filter from the Filters popover", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    const user = userEvent.setup();
    const { bar } = await renderDesktop();
    await user.click(within(bar).getByRole("radio", { name: /Precisa de você/, hidden: true }));
    await user.click(within(bar).getByRole("button", { name: /Filtros/, hidden: true }));
    const dialog = await screen.findByRole("dialog", { name: "Filtros", hidden: true });
    const clear = within(dialog).getByRole("button", { name: "Limpar" });
    expect(clear.className).toContain("bg-transparent");
    await user.click(clear);
    await waitFor(() =>
      expect(within(bar).getByRole("button", { name: "Filtros", hidden: true }).className).not.toContain(
        "from-[#6c57ff]",
      ),
    );
    const chips = within(bar).getByRole("radiogroup", { name: "Filtrar por situação", hidden: true });
    expect(within(chips).getByRole("radio", { name: /Todos/, checked: true, hidden: true })).toBeTruthy();
  });

  it("pages a column from the API instead of showing every card", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    boardPayload = Array.from({ length: 30 }, (_, i) =>
      fixture({ id: String(100 + i), title: `Card ${100 + i}`, situation: "ready", gate: null }),
    );
    const user = userEvent.setup();
    const { desktop } = await renderDesktop();
    const waiting = within(desktop).getByRole("region", { name: "Prontos para continuar", hidden: true });
    await waitFor(() => expect(within(waiting).getAllByRole("article", { hidden: true })).toHaveLength(24));
    expect(within(waiting).getByText("30", { selector: ".kanban-col-count" })).toBeTruthy();
    await user.click(within(waiting).getByRole("button", { name: "Mostrar mais", hidden: true }));
    await waitFor(() => expect(within(waiting).getAllByRole("article", { hidden: true })).toHaveLength(30));
    expect(cardListRequests.some((p) => p.get("page") === "2" && p.get("column") === "waiting")).toBe(true);
    expect(within(waiting).queryByRole("button", { name: "Mostrar mais", hidden: true })).toBeNull();
  });

  it("styles the header buttons: neutral Open in editor and a joined primary New", async () => {
    mockViewportWidth(1440);
    const { desktop } = await renderDesktop();
    const page = desktop.parentElement as HTMLElement;
    const editor = await within(page).findByRole("button", { name: "Abrir no editor", hidden: true });
    expect(editor.className).toContain("border-line-2");
    expect(editor.className).not.toContain("bg-transparent");
    const commit = within(page).getByRole("button", { name: /Commitar/i, hidden: true });
    const chevron = within(page).getByRole("button", { name: "Escolher o que criar", hidden: true });
    const main = within(page).getByRole("button", { name: "Novo", hidden: true });
    expect(main.className).toContain("from-violet");
    expect(chevron.className).toContain("from-violet");
    expect(chevron.parentElement).toBe(main.parentElement);
    expect(main.className).toContain("!rounded-r-none");
    expect(chevron.className).toContain("!rounded-l-none");
    const bareClass = (cls: string, name: string) => cls.split(/\s+/).includes(name);
    for (const btn of [editor, commit, main, chevron]) {
      expect(btn.className).toContain("h-9");
      expect(btn.className).toContain("min-h-9");
      expect(bareClass(btn.className, "mobile-touch")).toBe(false);
      expect(bareClass(btn.className, "min-h-11")).toBe(false);
    }
  });
});

function mockViewportWidth(width: number) {
  const listeners = new Set<() => void>();
  Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
  window.matchMedia = (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)?.[1];
    const matches = min ? width >= Number(min) : false;
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: (_: string, fn: () => void) => {
        listeners.add(fn);
      },
      removeEventListener: (_: string, fn: () => void) => {
        listeners.delete(fn);
      },
      addListener: (fn: () => void) => {
        listeners.add(fn);
      },
      removeListener: (fn: () => void) => {
        listeners.delete(fn);
      },
      dispatchEvent: () => true,
    } as MediaQueryList;
  };
  for (const fn of listeners) fn();
}

describe("Kanban mobile layout", () => {
  beforeEach(() => {
    mockViewportWidth(390);
  });

  it("renders owner filter, filters sheet, and swipe column tabs", async () => {
    localStorage.setItem("orch:kanban-owner", "all");
    const user = userEvent.setup();
    render(wrap(<HomePage project={project} newCard={false} />));
    const mobile = await screen.findByTestId("kanban-mobile");
    await waitFor(() => expect(within(mobile).getByRole("radio", { name: /Meus cards/i })).toBeTruthy());
    expect(within(mobile).getAllByRole("radio", { name: /Todos/i }).length).toBe(2);
    await user.click(within(mobile).getByRole("button", { name: /^Filtros/i }));
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: /Limpar filtros/i })).toBeNull();
    await user.click(within(sheet).getByRole("button", { name: /Filtros/i }));
    const pop = document.querySelector("[data-filter-field-popover]");
    expect(pop).toBeTruthy();
    expect(pop?.parentElement).toHaveAttribute("data-orch-sheet-content");
    await waitFor(() => expect(within(mobile).getByText(/Agentes trabalhando/i)).toBeTruthy());
    expect(within(mobile).getByText("Card do colega")).toBeTruthy();
  });
});
