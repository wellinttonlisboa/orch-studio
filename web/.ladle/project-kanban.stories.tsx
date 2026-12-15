import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Studio } from "../src/application/ports.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { ProjectKanbanPage } from "../src/ui/pages/project/ProjectKanbanPage.tsx";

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
  cards: 4,
  open: 4,
  waiting: 1,
  agents: 1,
  blocked: 0,
  openByDay: [1, 2, 3, 4, 4, 4, 4],
  costByDay: [0, 0.02, 0, 0.05, 0, 0, 0.01],
  cost: 0.08,
  costBefore: 0.05,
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

const baseCard = {
  dir: "",
  type: "feature" as const,
  size: "medium" as const,
  stage: "tasks",
  phase: "tasks" as const,
  phaseIndex: 3,
  blocked: null,
  blockedDetail: null,
  cost: 0.01,
  tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
  runningBy: null,
  updatedAt: new Date().toISOString(),
  facts: { ...NO_FACTS, createdBy: "dev@test", tests: { total: 2, passed: 2, failed: 0, levels: {} } },
  live: null,
};

const boardDecisoes = [
  {
    ...baseCard,
    id: "11",
    title: "ui.csv.export",
    situation: "you" as const,
    gate: {
      name: "feature",
      choice: "approve",
      reason: "",
      command: null,
      waiting: [{ target: "feature", what: "" }],
      openQuestions: [],
      proposedVerdict: null,
    },
  },
  {
    ...baseCard,
    id: "22",
    title: "Timeout no upload",
    type: "bug" as const,
    situation: "agent" as const,
    gate: null,
    facts: { ...NO_FACTS, createdBy: "col@test" },
    live: {
      event: "text" as const,
      tool: "",
      detail: "",
      text: "Corrigindo",
      skill: "implement",
      task: "",
      started: Date.now(),
    },
  },
  {
    ...baseCard,
    id: "33",
    title: "ui.demo.memory.hotfix",
    type: "hotfix" as const,
    situation: "done" as const,
    phase: "production" as const,
    gate: null,
  },
];

type KanbanPreviewMode =
  "decisoes" | "agentes" | "emdia" | "erro" | "semMeus" | "preparando" | "preparandoClaude" | "carregando" | "commitar";

function boardFor(mode: KanbanPreviewMode) {
  if (mode === "agentes") {
    return [
      {
        ...baseCard,
        id: "22",
        title: "Refatorar API",
        situation: "agent" as const,
        gate: null,
        live: {
          event: "text" as const,
          tool: "",
          detail: "",
          text: "Implementando",
          skill: "implement",
          task: "",
          started: Date.now(),
        },
      },
    ];
  }
  if (mode === "emdia") {
    return [
      {
        ...baseCard,
        id: "33",
        title: "Feature entregue",
        situation: "done" as const,
        phase: "production" as const,
        gate: null,
      },
    ];
  }
  if (mode === "erro") {
    return [
      {
        ...baseCard,
        id: "44",
        title: "Build quebrado",
        type: "bug" as const,
        situation: "blocked" as const,
        blocked: "testes",
        gate: null,
      },
    ];
  }
  if (mode === "semMeus") {
    return [
      {
        ...baseCard,
        id: "22",
        title: "ui.demo.peer.only",
        situation: "ready" as const,
        gate: null,
        facts: { ...NO_FACTS, createdBy: "col@test" },
      },
    ];
  }
  return boardDecisoes;
}

function initFor(mode: KanbanPreviewMode) {
  if (mode === "preparando") {
    return { prepared: false, claude: true, empty: [], needed: false, agent: true, running: false, log: "" };
  }
  if (mode === "preparandoClaude") {
    return { prepared: true, claude: false, empty: [], needed: false, agent: true, running: false, log: "" };
  }
  return { prepared: true, claude: true, empty: [], needed: false, agent: true, running: false, log: "" };
}

function installFetchMock(mode: KanbanPreviewMode) {
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/session")) {
      return new Response(JSON.stringify({ version: "2.13.0", port: 4317, editor: "" }), { status: 200 });
    }
    if (url.includes("/api/profile")) {
      return new Response(JSON.stringify(profile), { status: 200 });
    }
    if (url.includes("/api/projects/demo/summary")) {
      const s =
        mode === "emdia"
          ? { ...summary, waiting: 0, agents: 0, live: undefined }
          : mode === "agentes"
            ? { ...summary, waiting: 0, agents: 2, live: { card: "22", text: "Implementando" } }
            : summary;
      return new Response(JSON.stringify(s), { status: 200 });
    }
    if (url.includes("/api/projects/demo/health")) {
      return new Response(JSON.stringify({ ok: true, checks: [], pending: [] }), { status: 200 });
    }
    if (url.includes("/api/projects/demo/init")) {
      return new Response(JSON.stringify(initFor(mode)), { status: 200 });
    }
    if (url.includes("/api/projects/demo/git")) {
      const dirty = mode === "commitar";
      return new Response(
        JSON.stringify({
          branch: "main",
          upstream: "",
          ahead: 0,
          behind: 0,
          head: null,
          staged: dirty ? [{ path: "web/src/app.ts", code: "M" }] : [],
          changed: [],
          untracked: [],
          log: [],
        }),
        { status: 200 },
      );
    }
    if (url.includes("/api/projects/demo/cards")) {
      if (mode === "carregando") {
        await new Promise((r) => setTimeout(r, 120_000));
      }
      return new Response(JSON.stringify(boardFor(mode)), { status: 200 });
    }
    if (url.includes("/api/projects")) {
      return new Response(JSON.stringify([project]), { status: 200 });
    }
    return orig(input, init);
  };
}

function KanbanHarness({ mode }: { mode: KanbanPreviewMode }) {
  useEffect(() => {
    installFetchMock(mode);
    try {
      if (mode === "semMeus") localStorage.setItem("orch:kanban-owner", "mine");
      else localStorage.setItem("orch:kanban-owner", "all");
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
      get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
      set: () => {},
      sub: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    openInEditor: async () => {},
    createCard: async () => null,
    prepareProject: async () => true,
    loadHealth: async () => {},
  } as unknown as Studio;

  return (
    <div className="min-h-[1100px] bg-bg color-scheme-dark">
      <QueryClientProvider client={queryClient}>
        <StudioProvider studio={studio}>
          <ProjectKanbanPage project={project} newCard={false} />
        </StudioProvider>
      </QueryClientProvider>
    </div>
  );
}

export const ProjetoComDecisoes: Story = () => <KanbanHarness mode="decisoes" />;
export const ProjetoAgentes: Story = () => <KanbanHarness mode="agentes" />;
export const ProjetoEmDia: Story = () => <KanbanHarness mode="emdia" />;
export const ProjetoComErro: Story = () => <KanbanHarness mode="erro" />;
export const ProjetoSemCardsMeus: Story = () => <KanbanHarness mode="semMeus" />;
export const ProjetoPreparando: Story = () => <KanbanHarness mode="preparando" />;
export const ProjetoPreparandoClaude: Story = () => <KanbanHarness mode="preparandoClaude" />;
export const ProjetoCarregando: Story = () => <KanbanHarness mode="carregando" />;
export const ProjetoCommitar: Story = () => <KanbanHarness mode="commitar" />;
