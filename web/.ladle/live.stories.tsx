import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect, useMemo } from "react";
import type { Studio } from "../src/application/studio.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import type { Project } from "../src/domain/project.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { liveFeed } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { LivePage } from "../src/ui/pages/live/LivePage.tsx";
import { cardDetail } from "../src/infrastructure/schemas.ts";

type Mode = "rodando" | "terminou" | "erro" | "nenhuma" | "carregando" | "desconectado";

const project: Project = {
  id: "demo",
  name: "orch-demo",
  path: "/repo",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Wellintton",
};

const baseCard = cardDetail.parse({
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
  situation: "agent",
  gate: {
    name: "feature",
    choice: "commit",
    reason: "TASK-2 pronta para o seu commit",
    command: null,
    waiting: [],
    openQuestions: [],
    proposedVerdict: null,
  },
  blocked: "",
  blockedDetail: "",
  cost: 0.03,
  tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  runningBy: "agent",
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, sprint: "S1", createdBy: "dev@test" },
  live: { event: "tool", tool: "Edit", detail: "src/pix/qrcode.py" },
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
  running: true,
  adrs: {},
});

function itemsFor(mode: Mode) {
  const started = Math.floor(Date.now() / 1000) - 120;
  const base = [
    { event: "start", skill: "implement", task: "TASK-2", model: "sonnet", started },
    { event: "init", model: "sonnet" },
    {
      event: "todo",
      op: "set",
      items: [
        { text: "Ler o prompt", status: "completed" },
        { text: "Implementar", status: "in_progress" },
      ],
    },
    { event: "tool", tool: "Read", detail: "/repo/src/pix/qrcode.py" },
    { event: "tool", tool: "Edit", detail: "/repo/src/pix/qrcode.py" },
    { event: "tool", tool: "Bash", detail: "pytest tests/test_qrcode.py -q" },
  ];
  if (mode === "rodando" || mode === "desconectado") return base;
  if (mode === "terminou") return [...base, { event: "result", ok: true, cost: 0.03, turns: 12, text: "pronto" }];
  if (mode === "erro")
    return [...base, { event: "result", ok: false, cost: 0.03, turns: 12, text: "usage limit reached" }];
  return [];
}

function cardFor(mode: Mode) {
  if (mode === "rodando" || mode === "desconectado") return { ...baseCard, running: true, situation: "agent" as const };
  if (mode === "terminou")
    return {
      ...baseCard,
      running: false,
      situation: "you" as const,
      gate: { ...baseCard.gate!, choice: "commit" as const, reason: "TASK-2 pronta para o seu commit" },
    };
  if (mode === "erro")
    return {
      ...baseCard,
      running: false,
      situation: "blocked" as const,
      blocked: "usage limit",
      workflow: { ...baseCard.workflow, message: "usage limit" },
    };
  return { ...baseCard, running: false, situation: "ready" as const, live: null };
}

function installFetch(mode: Mode) {
  const orig = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.includes("/live")) {
      if (mode === "erro" && url.includes("fail-live")) {
        return new Response(JSON.stringify({ detail: "ui.ladle.orch.serve.did.not.respond" }), { status: 500 });
      }
      if (mode === "carregando") await new Promise((r) => setTimeout(r, 30_000));
      const payload = liveFeed.parse({
        running: mode === "rodando" || mode === "desconectado",
        items: itemsFor(mode),
      });
      return new Response(JSON.stringify(payload), { status: 200 });
    }
    return orig(input, init);
  };
  return () => {
    globalThis.fetch = orig;
  };
}

function Shell({ mode }: { mode: Mode }) {
  useLayoutEffect(() => installFetch(mode), [mode]);
  const api = new HttpStudioApi("");
  const card = cardFor(mode);
  const stream = itemsFor(mode);
  const queryClient = useMemo(() => {
    const client = createStudioQueryClient();
    if (mode !== "carregando" && mode !== "nenhuma") {
      client.setQueryData(queryKeys.live("demo", "33"), {
        running: mode === "rodando" || mode === "desconectado",
        items: stream,
      });
    }
    return client;
  }, [mode, stream]);
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({
        busy: null,
        connected: mode !== "desconectado",
        live: { "33": stream },
        toasts: [],
      }),
      subscribe: (fn: (s: unknown) => void) => {
        fn(studio.store.get());
        return () => {};
      },
      set: () => {},
    },
    toast: () => {},
    watch: () => () => {},
    loadLive: async () => {},
    run: async () => {},
    cancel: async () => {},
    retry: async () => {},
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <div style={{ padding: 24, background: "var(--bg)", minHeight: 820 }}>
          <LivePage project={project} card={card} />
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Rodando: Story = () => <Shell mode="rodando" />;
export const Terminou: Story = () => <Shell mode="terminou" />;
export const Erro: Story = () => <Shell mode="erro" />;
export const Nenhuma: Story = () => <Shell mode="nenhuma" />;
export const Carregando: Story = () => <Shell mode="carregando" />;
export const Desconectado: Story = () => <Shell mode="desconectado" />;
