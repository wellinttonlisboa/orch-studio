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
import { filterKanbanCards, kanbanKind, kanbanSituationCounts } from "../src/domain/kanban.ts";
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

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/projects/demo/summary", () => HttpResponse.json(summary)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
  http.get("/api/projects/demo/init", () => HttpResponse.json(initPrepared)),
  http.get("/api/projects/demo/git", () => HttpResponse.json(gitPayload)),
  http.get("/api/projects/demo/cards", async () => {
    if (boardDelay) await new Promise((r) => setTimeout(r, 120));
    return HttpResponse.json(boardPayload);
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
  it("classifies strip and filters by situation", () => {
    expect(kanbanKind(cardMineYou)).toBe("you");
    expect(kanbanKind(cardColAgent)).toBe("agent");
    const counts = kanbanSituationCounts([cardMineYou, cardColAgent, cardDone]);
    expect(counts.you).toBe(1);
    expect(counts.agent).toBe(1);
    expect(counts.ok).toBe(1);
    const mine = filterKanbanCards([cardMineYou, cardColAgent], {
      query: "",
      type: "all",
      owners: [],
      ownerScope: "mine",
      profileEmail: "dev@test",
      situation: "all",
    });
    expect(mine).toHaveLength(1);
    expect(mine[0]!.id).toBe("11");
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
    expect(within(mobile).getByRole("radio", { name: /Todos/i })).toBeTruthy();
    await user.click(within(mobile).getByRole("button", { name: /^Filtros/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(within(mobile).getByText(/Agentes trabalhando/i)).toBeTruthy());
    expect(within(mobile).getByText("Card do colega")).toBeTruthy();
  });
});
