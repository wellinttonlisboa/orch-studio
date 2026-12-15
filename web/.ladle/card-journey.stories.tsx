import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Studio } from "../src/application/ports.ts";
import { NO_FACTS, PHASE_KEYS } from "../src/domain/card.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { CardPage } from "../src/ui/pages/card/index.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";

type CardPreviewMode = "refinamento" | "carregando" | "erro";

const profile = {
  owner: "dev@test",
  name: "Wellintton",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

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
  cards: 1,
  open: 1,
  waiting: 1,
  agents: 0,
  blocked: 0,
  openByDay: [1, 1, 1, 1, 1, 1, 1],
  costByDay: [0, 0.02, 0, 0, 0, 0, 0],
  cost: 0.05,
  costBefore: 0.03,
  developers: [{ user: "dev@test", name: "Wellintton", initials: "WL" }],
  sprint: { id: "S1", day: 3, workingDays: 10 },
  stack: "Python",
  findingsOpen: 0,
  lastActivityAt: "",
  live: null,
  doctorPending: 0,
};

const gate = {
  name: "feature",
  choice: "approve",
  reason: "",
  command: null,
  waiting: [{ target: "feature", what: "" }],
  openQuestions: ["q1", "q2"],
  proposedVerdict: null,
};

function makeCard(current: (typeof PHASE_KEYS)[number]) {
  const idx = PHASE_KEYS.indexOf(current);
  return cardDetail.parse({
    id: "31",
    dir: "specs/31",
    title: "ui.ladle.example.sum.two.numbers",
    owner: "dev@test",
    ownerName: "Wellintton",
    type: "feature",
    size: "medium",
    stage: current,
    phase: current,
    phaseIndex: idx,
    situation: "you",
    gate,
    blocked: "",
    blockedDetail: "",
    cost: 0.03,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: new Date().toISOString(),
    facts: {
      ...NO_FACTS,
      sprint: "S1",
      createdBy: "dev@test",
      createdAt: "2026-12-10T18:22:00Z",
      questions: { total: 2, open: 2 },
    },
    live: null,
    phases: PHASE_KEYS.map((key) => ({
      key,
      label: key,
      state: key === current ? "current" : PHASE_KEYS.indexOf(key) < idx ? "done" : "next",
    })),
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
  });
}

function installFetchMock(mode: CardPreviewMode) {
  const orig = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/profile")) {
      return new Response(JSON.stringify(profile), { status: 200 });
    }
    if (url.includes("/api/projects/demo/summary")) {
      return new Response(JSON.stringify(summary), { status: 200 });
    }
    if (url.includes("/api/projects/demo/cards/31/live")) {
      return new Response(JSON.stringify({ running: false, items: [] }), { status: 200 });
    }
    if (url.includes("/api/projects/demo/cards/31")) {
      if (mode === "carregando") await new Promise((r) => setTimeout(r, 120_000));
      if (mode === "erro") return new Response(JSON.stringify({ error: "fail" }), { status: 500 });
      return new Response(JSON.stringify(makeCard("specify")), { status: 200 });
    }
    if (url.includes("/api/session")) {
      return new Response(JSON.stringify({ version: "2.13.0", port: 4317, editor: "" }), { status: 200 });
    }
    return orig(input, init);
  };
}

function CardHarness({ mode }: { mode: CardPreviewMode }) {
  useEffect(() => {
    installFetchMock(mode);
    try {
      localStorage.setItem("orch-studio-lang", "pt");
    } catch {
      /* preview */
    }
  }, [mode]);

  const queryClient = createStudioQueryClient();
  const api = new HttpStudioApi("preview");
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    reassignOwner: async () => true,
    reject: async () => true,
    approve: async () => true,
    commit: async () => true,
    run: async () => true,
    cancel: async () => true,
  } as unknown as Studio;

  return (
    <div className="min-h-[1000px] bg-bg color-scheme-dark">
      <QueryClientProvider client={queryClient}>
        <StudioProvider studio={studio}>
          <CardPage project={project} cardId="31" screen="specify" step="specify" />
        </StudioProvider>
      </QueryClientProvider>
    </div>
  );
}

export const Refinamento: Story = () => <CardHarness mode="refinamento" />;
export const Carregando: Story = () => <CardHarness mode="carregando" />;
export const Erro: Story = () => <CardHarness mode="erro" />;
