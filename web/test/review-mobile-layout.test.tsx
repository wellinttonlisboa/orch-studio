/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReviewPage } from "../src/ui/pages/review/ReviewPage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { cardDetail, cardReview } from "../src/infrastructure/schemas.ts";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/router/navigation.tsx", async () => {
  const React = await import("react");
  return {
    Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    navigate: vi.fn(),
    useRoute: () => ({ name: "card" as const, pid: "demo", card: "33" }),
  };
});

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

function phases(current: PhaseKey) {
  const idx = PHASE_KEYS.indexOf(current);
  return PHASE_KEYS.map((key) => ({
    key,
    label: key,
    state:
      key === current ? ("current" as const) : PHASE_KEYS.indexOf(key) < idx ? ("done" as const) : ("next" as const),
  }));
}

const card = cardDetail.parse({
  id: "33",
  dir: "specs/33",
  title: "Pix payment",
  owner: "dev@test",
  ownerName: "Ana",
  type: "feature",
  size: "medium",
  stage: "implement",
  phase: "implement",
  phaseIndex: 5,
  situation: "you",
  gate: {
    name: "feature",
    choice: "commit",
    reason: "TASK-1 ready",
    command: null,
    waiting: [],
    openQuestions: [],
    proposedVerdict: null,
  },
  blocked: "",
  blockedDetail: "",
  cost: 0.11,
  tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  runningBy: "",
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, sprint: "S1" },
  live: null,
  phases: phases("implement"),
  documents: [],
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
  commit: { scope: "TASK-1", message: "feat: pix" },
});

const reviewPayload = {
  how: "branch",
  base: "main",
  head: "card/33",
  files: [
    {
      path: "src/pix/limit.py",
      status: "modified",
      before: "a",
      after: "b",
      ops: [],
      added: 2,
      removed: 1,
      steps: ["TASK-1"],
      criteria: [],
      tests: [],
      findings: [],
      issues: [],
      uncommitted: false,
      in_plan: true,
      commits: [],
    },
  ],
  binary: [],
  uncommitted: [],
  commits: [],
  summary: { delivers: "", problem: "" },
  flow: [],
  verdict: "",
  steps: [],
  criteria: [],
  tests: [],
  findings: [],
  issues: [],
  timeline: [],
  prompts: [],
  costs: {
    summary: {
      cost: 0,
      rework_cost: 0,
      rework_share: 0,
      tokens_in: 0,
      tokens_out: 0,
      cache_read: 0,
      runs: 0,
      rework_runs: 0,
      first_pass_yield: 1,
      lead_seconds: 0,
      agent_seconds: 0,
      waiting_seconds: 0,
      blocked_seconds: 0,
      decisions: {},
      phases: {},
      skills: {},
      models: {},
      causes: {},
    },
    waits: [],
    activities: [],
    terminal: { turns: 0, tokens_in: 0, tokens_out: 0, cache_read: 0, cache_write: 0, ms: 0 },
  },
};

function wrap(ui: ReactNode, studio: Studio) {
  return (
    <QueryClientProvider client={studio.queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

function makeStudio() {
  const api = new HttpStudioApi("t");
  const queryClient = createStudioQueryClient();
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, connected: true, live: {}, toasts: [] }),
      subscribe: (fn: (s: ReturnType<typeof studio.store.get>) => void) => {
        fn(studio.store.get());
        return () => {};
      },
      set: () => {},
    },
    toast: vi.fn(),
    watch: vi.fn(),
    commit: vi.fn(),
    approve: vi.fn(),
  } as unknown as Studio;
  return studio;
}

const server = setupServer(
  http.get("/api/projects/demo/cards/33/review", () => HttpResponse.json(reviewPayload)),
  http.get("/api/projects/demo/board", () => HttpResponse.json([])),
);

beforeAll(() => {
  setLang("en");
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  } as never;
  cardReview.parse(reviewPayload);
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => cleanup());
afterAll(() => server.close());

describe("Review mobile layout", () => {
  it("shows six SwipeTabs and amber Commit enabled when there are changes", async () => {
    const studio = makeStudio();
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: "overview", layer: null, file: null }} />, studio));
    await waitFor(() => expect(screen.getByTestId("review-mobile")).toBeInTheDocument());
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    const commit = screen.getByTestId("review-mobile-commit-bar").querySelector("button");
    expect(commit).toBeTruthy();
    expect(commit).not.toBeDisabled();
  });

  it("disables Commit when the review has no file changes", async () => {
    const studio = makeStudio();
    server.use(
      http.get("/api/projects/demo/cards/33/review", () => HttpResponse.json({ ...reviewPayload, files: [] })),
    );
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: "overview", layer: null, file: null }} />, studio));
    await waitFor(() => expect(screen.getByTestId("review-mobile-commit-bar")).toBeInTheDocument());
    const commit = screen.getByTestId("review-mobile-commit-bar").querySelector("button");
    expect(commit).toBeDisabled();
  });
});
