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

const profile = { owner: "dev@test", name: "Wellintton", email: "dev@test", avatar: "", shortcuts: {} };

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
  title: "Pagamento por Pix",
  owner: "dev@test",
  ownerName: "Ana Dev",
  type: "feature",
  size: "medium",
  stage: "implement",
  phase: "implement",
  phaseIndex: 5,
  situation: "you",
  gate: {
    name: "feature",
    choice: "commit",
    reason: "TASK-1 pronta para commit",
    command: null,
    waiting: [],
    openQuestions: [],
    proposedVerdict: null,
  },
  blocked: "",
  blockedDetail: "",
  cost: 0.11,
  tokens: { in: 1, out: 1, cacheRead: 0, cacheWrite: 0 },
  runningBy: "",
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test" },
  live: null,
  phases: phases("implement"),
  documents: [],
  prompts: [],
  criteria: [],
  tasks: [{ id: "TASK-1", title: "Validar limite", status: "done", criteria: ["CRITERION-1"], tests: ["TEST-1"] }],
  tests: [],
  findings: [],
  questions: [],
  rollout: { items: [], missing: [] },
  workflow: { status: "", message: "", runs: 2, activities: [] },
  timeline: [{ ts: "2026-12-13T18:22:00", type: "verdict", who: "Ana", artifact: "", note: "" }],
  verdict: "",
  running: false,
  adrs: {},
});

const reviewFull = {
  how: "branch",
  base: "main",
  head: "card/33",
  files: [
    {
      path: "src/pix/limite.py",
      status: "modified",
      before: "a",
      after: "b",
      ops: [],
      added: 2,
      removed: 1,
      steps: ["TASK-1"],
      criteria: ["CRITERION-1"],
      tests: [{ id: "TEST-1", status: "passed" }],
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
  summary: { delivers: "Pix", problem: "Sem Pix" },
  flow: [],
  verdict: "",
  steps: [
    {
      id: "TASK-1",
      title: "Validar limite no serviço",
      status: "done",
      criteria: ["CRITERION-1"],
      tests: ["TEST-1"],
      files: [],
    },
  ],
  criteria: [{ id: "CRITERION-1", text: "Bloqueia acima do limite", tests: ["TEST-1"] }],
  tests: [
    {
      id: "TEST-1",
      criterion: "CRITERION-1",
      level: "unit",
      scenario: "regra do limite",
      automated: true,
      status: "passed",
      suite: "",
      ran_at: "",
      log: "",
    },
  ],
  findings: [],
  issues: [],
  timeline: [],
  prompts: [],
  costs: {
    summary: {
      cost: 0.11,
      rework_cost: 0,
      rework_share: 0,
      tokens_in: 100,
      tokens_out: 50,
      cache_read: 0,
      runs: 2,
      rework_runs: 0,
      first_pass_yield: 1,
      lead_seconds: 7800,
      agent_seconds: 6000,
      waiting_seconds: 900,
      blocked_seconds: 0,
      decisions: {},
      phases: { implementation: { cost: 0.04, rework: 0, runs: 1 } },
      skills: {},
      models: {},
      causes: {},
    },
    waits: [],
    activities: [],
    terminal: { turns: 0, tokens_in: 0, tokens_out: 0, cache_read: 0, cache_write: 0, ms: 0 },
  },
};

const board = [
  {
    id: "33",
    title: "Pagamento por Pix",
    type: "feature",
    phase: "implement",
    stage: "implement",
    situation: "you",
    gate: card.gate,
    blocked: "",
    blockedDetail: "",
    cost: 0.11,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: card.updatedAt,
    facts: card.facts,
    live: null,
    running: false,
  },
  {
    id: "32",
    title: "Exportar CSV",
    type: "feature",
    phase: "quality",
    stage: "review",
    situation: "you",
    gate: {
      name: "signoff",
      choice: "verdict",
      reason: "",
      command: null,
      waiting: [{ target: "signoff", what: "" }],
      openQuestions: [],
      proposedVerdict: "approved",
    },
    blocked: "",
    blockedDetail: "",
    cost: 0.05,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: card.updatedAt,
    facts: card.facts,
    live: null,
    running: false,
  },
];

let reviewParsed: ReturnType<typeof cardReview.parse>;
let reviewPayload: unknown;
try {
  reviewParsed = cardReview.parse(reviewFull);
  reviewPayload = reviewParsed;
} catch (e) {
  throw new Error(`fixture review: ${e}`);
}
let reviewStatus = 200;
let reviewDelay = 0;

const server = setupServer(
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects/demo/cards", () => HttpResponse.json(board)),
  http.get("/api/projects/demo/cards/33/review", async () => {
    if (reviewDelay) await new Promise((r) => setTimeout(r, reviewDelay));
    return reviewStatus === 200
      ? HttpResponse.json(reviewPayload)
      : new HttpResponse(JSON.stringify({ detail: "branch ausente" }), { status: 500 });
  }),
);

beforeAll(() => {
  setLang("pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  reviewPayload = reviewParsed;
  reviewStatus = 200;
  reviewDelay = 0;
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: () => () => {},
    },
    toast: () => {},
    watch: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("tela Revisão", () => {
  it("mostra skeleton enquanto carrega", async () => {
    reviewDelay = 80;
    const { container } = render(
      wrap(<ReviewPage pid="demo" card={card} at={{ section: null, layer: null, file: null }} />),
    );
    expect(container.querySelector(".review-layout--loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Visão geral/i)).toBeTruthy());
  });

  it("mostra erro quando a API falha", async () => {
    reviewStatus = 500;
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: null, layer: null, file: null }} />));
    await waitFor(() => expect(screen.getByText(/Não deu para montar a revisão/i)).toBeTruthy());
    expect(screen.getByRole("button", { name: /Tentar de novo/i })).toBeTruthy();
  });

  it("renderiza visão geral com KPIs e fila de revisão", async () => {
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: null, layer: null, file: null }} />));
    await waitFor(() => expect(screen.getByText("Arquivos")).toBeTruthy());
    expect(screen.getByText(/Precisa de você/i)).toBeTruthy();
    expect(screen.getByText(/Revisar em sequência/i)).toBeTruthy();
    expect(screen.getByText(/Critérios provados/i)).toBeTruthy();
    expect(screen.getByText(/Achados abertos/i)).toBeTruthy();
  });

  it("estado vazio quando não há arquivos na revisão guiada", async () => {
    reviewPayload = cardReview.parse({ ...reviewFull, files: [], steps: [] });
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: "guided", layer: null, file: null }} />));
    await waitFor(() => expect(screen.getByText(/Nada para revisar ainda/i)).toBeTruthy());
  });

  it("mostra barra de commitar com pedir ajuste", async () => {
    render(wrap(<ReviewPage pid="demo" card={card} at={{ section: null, layer: null, file: null }} />));
    await waitFor(() => expect(screen.getByRole("button", { name: /Commitar/i })).toBeTruthy());
    expect(screen.getByRole("button", { name: /Pedir ajuste/i })).toBeTruthy();
  });
});
