/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { AttentionPage } from "../src/ui/pages/attention/AttentionPage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const profile = { owner: "dev@test", name: "Wellintton", email: "dev@test", avatar: "", shortcuts: {} };

const attentionPayload = {
  total: 2,
  projects: [{ pid: "demo", projectName: "orch-demo", count: 2 }],
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-12",
      title: "Export CSV",
      type: "feature",
      phase: "tasks",
      kind: "decision",
      ask: "Approve the plan",
      since: "",
      ageSeconds: 720,
      href: "/p/demo/c/OD-12",
    },
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-08",
      title: "Login timeout",
      type: "bug",
      phase: "specify",
      kind: "workflow",
      ask: "Answer the agent",
      since: "",
      ageSeconds: 3600,
      href: "/p/demo/c/OD-08",
    },
  ],
};

const gate = {
  name: "feature",
  choice: "approve",
  reason: "",
  command: null,
  waiting: [{ target: "feature", what: "" }],
  openQuestions: [],
  proposedVerdict: null,
};

function phases(current: PhaseKey) {
  const idx = PHASE_KEYS.indexOf(current);
  return PHASE_KEYS.map((key) => ({
    key,
    label: key,
    state:
      key === current ? ("current" as const) : PHASE_KEYS.indexOf(key) < idx ? ("done" as const) : ("next" as const),
  }));
}

function cardFixture() {
  return cardDetail.parse({
    id: "OD-12",
    dir: "specs/OD-12",
    title: "Export CSV",
    owner: "dev@test",
    ownerName: "Wellintton",
    type: "feature",
    size: "medium",
    stage: "tasks",
    phase: "tasks",
    phaseIndex: 2,
    situation: "you",
    gate,
    blocked: "",
    blockedDetail: "",
    cost: 0,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, sprint: "S1" },
    live: null,
    phases: phases("tasks"),
    documents: [
      {
        name: "feature",
        file: "feature.md",
        status: null,
        approvedBy: null,
        approvedAt: null,
        skill: null,
        words: 10,
        body: "## Summary\n\nPlan ready.",
      },
    ],
    prompts: [],
    criteria: [],
    tasks: [],
    tests: [],
    findings: [],
    questions: [],
    rollout: { items: [], missing: [] },
    workflow: { status: "", message: "", runs: 0, activities: [] },
    timeline: [],
    verdict: "",
    running: false,
    adrs: {},
  });
}

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects", () => HttpResponse.json([])),
  http.get("/api/attention", () => HttpResponse.json(attentionPayload)),
  http.get("/api/projects/demo/cards/OD-12", () => HttpResponse.json(cardFixture())),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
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
      subscribe: () => () => {},
    },
    toast: () => {},
    act: async () => true,
    approve: async () => true,
    answer: async () => true,
    reject: async () => true,
    commit: async () => true,
    loadCard: async () => {},
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("AttentionPage", () => {
  it("shows queue tabs and opens the decision sheet without placeholder copy", async () => {
    setLang("en");
    const user = userEvent.setup();
    render(wrap(<AttentionPage />));

    await waitFor(() => expect(screen.getAllByText("Export CSV").length).toBeGreaterThan(0));
    expect(screen.queryByText(/next release/i)).toBeNull();

    const approveTab = screen.getByRole("tab", { name: /Approve/i });
    await user.click(approveTab);
    const visiblePanel = screen.getAllByRole("tabpanel").find((p) => p.getAttribute("aria-hidden") !== "true");
    expect(visiblePanel).toBeTruthy();
    expect(within(visiblePanel!).getByText("Export CSV")).toBeTruthy();
    expect(within(visiblePanel!).queryByText("Login timeout")).toBeNull();

    const cardBtn = screen.getAllByRole("button", { name: /Export CSV/i })[0]!;
    await user.click(cardBtn);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Approve the plan")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /Approve/i })).toBeTruthy();
  });

  it("renders empty state when the queue is clear", async () => {
    setLang("en");
    server.use(http.get("/api/attention", () => HttpResponse.json({ total: 0, projects: [], items: [] })));
    render(wrap(<AttentionPage />));
    await waitFor(() => expect(screen.getByText(/All caught up/i)).toBeTruthy());
  });
});
