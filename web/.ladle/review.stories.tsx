import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect, useMemo } from "react";
import type { Studio } from "../src/application/studio.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { ReviewPage } from "../src/ui/pages/review/ReviewPage.tsx";
import { cardDetail, cardReview } from "../src/infrastructure/schemas.ts";

type Mode = "geral" | "guiada" | "testes" | "rastreio" | "tempo" | "custos" | "vazio" | "carregando" | "erro";

const reviewBase = cardReview.parse({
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
      added: 4,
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
  uncommitted: ["src/pix/config.py"],
  commits: [],
  summary: { delivers: "Pix com limite", problem: "Sem meio de pagamento instantâneo" },
  flow: [],
  verdict: "",
  steps: [
    {
      id: "TASK-1",
      title: "ui.ladle.example.validate.limit",
      status: "done",
      criteria: ["CRITERION-1"],
      tests: ["TEST-1"],
      files: [],
    },
    {
      id: "TASK-2",
      title: "Gerar QR Code Pix",
      status: "done",
      criteria: ["CRITERION-1"],
      tests: ["TEST-2"],
      files: [],
    },
    {
      id: "TASK-3",
      title: "Expirar QR depois de 30 min",
      status: "done",
      criteria: ["CRITERION-2"],
      tests: [],
      files: [],
    },
  ],
  criteria: [
    { id: "CRITERION-1", text: "Bloqueia acima do limite", tests: ["TEST-1", "TEST-2"] },
    { id: "CRITERION-2", text: "QR expira em 30 min", tests: [] },
  ],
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
    {
      id: "TEST-2",
      criterion: "CRITERION-1",
      level: "integration",
      scenario: "API bloqueia acima do limite",
      automated: true,
      status: "passed",
      suite: "",
      ran_at: "",
      log: "",
    },
  ],
  findings: [],
  issues: [],
  timeline: [
    {
      ts: "2026-12-13T18:22:00",
      kind: "developer",
      event: "verdict",
      args: { who: "Ana Dev", verdict: "ui.approved" },
    },
  ],
  prompts: [],
  costs: {
    summary: {
      cost: 0.11,
      rework_cost: 0,
      rework_share: 0,
      tokens_in: 200,
      tokens_out: 80,
      cache_read: 0,
      runs: 4,
      rework_runs: 0,
      first_pass_yield: 1,
      lead_seconds: 7800,
      agent_seconds: 6900,
      waiting_seconds: 900,
      blocked_seconds: 0,
      decisions: {},
      phases: {
        refinement: { cost: 0.01, rework: 0, runs: 1 },
        planning: { cost: 0.03, rework: 0, runs: 1 },
        implementation: { cost: 0.04, rework: 0, runs: 1 },
        quality: { cost: 0.03, rework: 0, runs: 1 },
      },
      skills: {},
      models: { Sonnet: { cost: 0.08, rework: 0, runs: 1 } },
      causes: {},
    },
    waits: [],
    activities: [],
    terminal: { turns: 0, tokens_in: 0, tokens_out: 0, cache_read: 0, cache_write: 0, ms: 0 },
  },
});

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
  tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  runningBy: "",
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test" },
  live: null,
  phases: [],
  documents: [],
  prompts: [],
  criteria: [],
  tasks: [],
  tests: [],
  findings: [],
  questions: [],
  rollout: { items: [], missing: [] },
  workflow: { status: "", message: "", runs: 1, activities: [] },
  timeline: [],
  verdict: "",
  running: false,
  adrs: {},
});

function installFetch(mode: Mode) {
  const orig = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/api/projects/demo/cards") && !url.includes("/33")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (url.includes("/review")) {
      if (mode === "erro") return new Response(JSON.stringify({ detail: "branch ausente" }), { status: 500 });
      if (mode === "carregando") await new Promise((r) => setTimeout(r, 30_000));
      if (mode === "vazio")
        return new Response(JSON.stringify(cardReview.parse({ ...reviewBase, files: [], steps: [] })), {
          status: 200,
        });
      return new Response(JSON.stringify(reviewBase), { status: 200 });
    }
    return orig(input, init);
  };
  return () => {
    globalThis.fetch = orig;
  };
}

function Shell({ mode, section }: { mode: Mode; section: string | null }) {
  useLayoutEffect(() => installFetch(mode), [mode]);
  const api = new HttpStudioApi("");
  const queryClient = useMemo(() => {
    const client = createStudioQueryClient();
    client.setQueryData(queryKeys.board("demo"), []);
    if (mode === "vazio") {
      client.setQueryData(queryKeys.review("demo", "33"), cardReview.parse({ ...reviewBase, files: [], steps: [] }));
    } else if (mode !== "carregando" && mode !== "erro") {
      client.setQueryData(queryKeys.review("demo", "33"), reviewBase);
    }
    return client;
  }, [mode]);
  const studio = {
    api,
    queryClient,
    store: { get: () => ({ busy: null, connected: true, toasts: [] }), subscribe: () => () => {} },
    toast: () => {},
    watch: () => {},
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <div style={{ padding: 24, background: "var(--bg)", minHeight: 720 }}>
          <ReviewPage pid="demo" card={card} at={{ section, layer: null, file: null }} />
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Geral: Story = () => <Shell mode="geral" section="overview" />;
export const Guiada: Story = () => <Shell mode="guiada" section="guided" />;
export const Testes: Story = () => <Shell mode="testes" section="tests" />;
export const Rastreio: Story = () => <Shell mode="rastreio" section="trace" />;
export const Tempo: Story = () => <Shell mode="tempo" section="history" />;
export const Custos: Story = () => <Shell mode="custos" section="costs" />;
export const Vazio: Story = () => <Shell mode="vazio" section="guided" />;
export const Carregando: Story = () => <Shell mode="carregando" section={null} />;
export const Erro: Story = () => <Shell mode="erro" section={null} />;
