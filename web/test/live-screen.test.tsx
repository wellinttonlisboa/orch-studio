/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { LivePage } from "../src/ui/pages/live/LivePage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import type { Project } from "../src/domain/project.ts";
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
    useRoute: () => ({ name: "live" as const, pid: "demo", card: "33" }),
  };
});

const project: Project = {
  id: "demo",
  name: "demo",
  path: "/repo",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Dev",
};

const cardBase = cardDetail.parse({
  id: "33",
  dir: "specs/33",
  title: "Pagamento por Pix",
  owner: "dev@test",
  ownerName: "Ana",
  type: "feature",
  size: "medium",
  stage: "implement",
  phase: "implement",
  phaseIndex: 5,
  situation: "ready",
  gate: {
    name: "feature",
    choice: "commit",
    reason: "TASK-2 pronta para commit",
    command: null,
    waiting: [],
    openQuestions: [],
    proposedVerdict: null,
  },
  blocked: "",
  blockedDetail: "",
  cost: 0.03,
  tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  runningBy: "",
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, sprint: "S1" },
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
  workflow: { status: "", message: "", runs: 0, activities: [] },
  timeline: [],
  verdict: "",
  running: false,
  adrs: {},
});

const liveRunning = [
  { event: "start", skill: "implement", task: "TASK-2", model: "sonnet", started: Math.floor(Date.now() / 1000) },
  { event: "tool", tool: "Read", detail: "/repo/src/a.py" },
];

function wrap(ui: ReactNode, studio: Studio) {
  return (
    <QueryClientProvider client={studio.queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

function makeStudio(connected = true) {
  const api = new HttpStudioApi("t");
  const queryClient = createStudioQueryClient();
  const live: Record<string, unknown[]> = { "33": [] };
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, connected, live, toasts: [] }),
      subscribe: (fn: (s: ReturnType<typeof studio.store.get>) => void) => {
        fn(studio.store.get());
        return () => {};
      },
      set: (
        patch:
          | Partial<ReturnType<typeof studio.store.get>>
          | ((s: ReturnType<typeof studio.store.get>) => Partial<ReturnType<typeof studio.store.get>>),
      ) => {
        const cur = studio.store.get();
        const next = typeof patch === "function" ? patch(cur) : patch;
        Object.assign(cur, next);
      },
    },
    toast: vi.fn(),
    watch: vi.fn(),
    loadLive: vi.fn(async (pid: string, card: string) => {
      const data = await api.live(pid, card);
      live[card] = data.items;
    }),
    run: vi.fn(),
    cancel: vi.fn(),
    retry: vi.fn(),
  } as unknown as Studio;
  return studio;
}

const server = setupServer(
  http.get("/api/projects/demo/cards/33/live", ({ request }) => {
    if (request.url.includes("state=erro")) {
      return HttpResponse.json({ detail: "falhou" }, { status: 500 });
    }
    if (request.url.includes("state=loading")) {
      return new Promise(() => {});
    }
    if (request.url.includes("state=run")) {
      return HttpResponse.json({ running: true, items: liveRunning });
    }
    return HttpResponse.json({ running: false, items: [] });
  }),
);

beforeAll(() => {
  setLang("pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

describe("LivePage", () => {
  it("mostra vazio sem execução", async () => {
    const studio = makeStudio();
    render(wrap(<LivePage project={project} card={cardBase} />, studio));
    await waitFor(() => expect(screen.getByText("Nenhuma execução ainda")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Continuar com os agentes/i })).toBeInTheDocument();
  });

  it("mostra agente rodando com transcrição", async () => {
    const studio = makeStudio();
    server.use(
      http.get("/api/projects/demo/cards/33/live", () => HttpResponse.json({ running: true, items: liveRunning })),
    );
    const card = { ...cardBase, running: true, situation: "agent" as const };
    render(wrap(<LivePage project={project} card={card} />, studio));
    await waitFor(() => expect(screen.getByText("Agente trabalhando agora")).toBeInTheDocument());
    expect(screen.getByText("Transcrição")).toBeInTheDocument();
    expect(screen.getByText("Parar")).toBeInTheDocument();
  });

  it("mostra skeleton ao carregar", async () => {
    const studio = makeStudio();
    server.use(http.get("/api/projects/demo/cards/33/live", () => new Promise(() => {})));
    render(wrap(<LivePage project={project} card={cardBase} />, studio));
    expect(document.querySelector(".live-stack--loading")).toBeTruthy();
  });

  it("mostra erro quando o GET falha", async () => {
    const studio = makeStudio();
    server.use(http.get("/api/projects/demo/cards/33/live", () => HttpResponse.json({ detail: "x" }, { status: 500 })));
    render(wrap(<LivePage project={project} card={cardBase} />, studio));
    await waitFor(() => expect(screen.getByText("Não deu para carregar a execução")).toBeInTheDocument());
  });

  it("avisa quando a conexão SSE cai", async () => {
    const studio = makeStudio(false);
    server.use(
      http.get("/api/projects/demo/cards/33/live", () => HttpResponse.json({ running: true, items: liveRunning })),
    );
    const card = { ...cardBase, running: true, situation: "agent" as const };
    render(wrap(<LivePage project={project} card={card} />, studio));
    await waitFor(() => expect(screen.getByText(/Sem conexão ao vivo/i)).toBeInTheDocument());
  });

  it("mostra tentar de novo após erro de limite", async () => {
    const studio = makeStudio();
    const items = [...liveRunning, { event: "result", ok: false, text: "usage limit", cost: 0.03, turns: 4 }];
    server.use(http.get("/api/projects/demo/cards/33/live", () => HttpResponse.json({ running: false, items })));
    const card = {
      ...cardBase,
      situation: "blocked" as const,
      blocked: "usage limit",
      workflow: { ...cardBase.workflow, message: "usage limit" },
    };
    studio.store.set({ live: { "33": items } });
    render(wrap(<LivePage project={project} card={card} />, studio));
    await waitFor(() => expect(screen.getByText("Tentar de novo")).toBeInTheDocument());
  });
});
