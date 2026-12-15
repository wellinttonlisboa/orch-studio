import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Studio } from "../src/application/ports.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { ProjectsPage } from "../src/ui/pages/Projects.tsx";

const profile = {
  owner: "dev@test",
  name: "Wellintton",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

const projectReady = {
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

const summaryReady = {
  today: "2026-12-13",
  days: [],
  cards: 5,
  open: 5,
  waiting: 2,
  agents: 1,
  blocked: 0,
  openByDay: [2, 3, 3, 4, 4, 5, 5],
  costByDay: [0, 0, 0.02, 0, 0.05, 0.01, 0.05],
  cost: 0.13,
  costBefore: 0.1,
  developers: [{ user: "dev@test", name: "Wellintton", initials: "WL" }],
  sprint: { id: "S1", day: 4, workingDays: 10 },
  stack: "Python · JavaScript",
  findingsOpen: 0,
  lastActivityAt: "",
  live: { card: "OD-12", text: "Implementando tarefa 3 de 7" },
  doctorPending: 0,
};

const attention = {
  projects: [{ pid: "demo", projectName: "orch-demo", count: 2 }],
  total: 2,
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-12",
      title: "ui.ladle.example.csv.export",
      type: "feature",
      phase: "tasks",
      kind: "decision",
      ask: "Aprovar o plano (7 tarefas)",
      since: "",
      ageSeconds: 720,
      href: "/p/demo/c/OD-12",
    },
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-09",
      title: "Timeout no upload de arquivos grandes",
      type: "bug",
      phase: "verdict",
      kind: "decision",
      ask: "Decidir 1 achado aberto",
      since: "",
      ageSeconds: 3600,
      href: "/p/demo/c/OD-09",
    },
  ],
};

type HomePreviewMode = "dados" | "vazio" | "carregando" | "emdia" | "agentes" | "erro";

function summaryFor(mode: HomePreviewMode) {
  if (mode === "emdia") {
    return { ...summaryReady, waiting: 0, agents: 0, blocked: 0, doctorPending: 0, live: undefined };
  }
  if (mode === "agentes") {
    return {
      ...summaryReady,
      waiting: 0,
      agents: 2,
      blocked: 0,
      live: { card: "OD-12", text: "Implementando tarefa 3 de 7" },
    };
  }
  if (mode === "erro") {
    return { ...summaryReady, waiting: 0, agents: 0, blocked: 1, doctorPending: 2, findingsOpen: 1 };
  }
  return summaryReady;
}

function installFetchMock(mode: HomePreviewMode) {
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/session")) {
      return new Response(JSON.stringify({ version: "2.13.0", port: 4317, editor: "" }), { status: 200 });
    }
    if (url.includes("/api/profile")) {
      return new Response(JSON.stringify(profile), { status: 200 });
    }
    if (url.includes("/api/attention")) {
      return new Response(JSON.stringify(mode === "dados" ? attention : { projects: [], items: [], total: 0 }), {
        status: 200,
      });
    }
    if (url.includes("/api/projects/demo/summary")) {
      return new Response(JSON.stringify(summaryFor(mode)), { status: 200 });
    }
    if (url.includes("/api/projects/demo/health")) {
      return new Response(JSON.stringify({ ok: true, checks: [], pending: [] }), { status: 200 });
    }
    if (url.includes("/api/projects")) {
      if (mode === "carregando") {
        await new Promise((r) => setTimeout(r, 60_000));
      }
      if (mode === "vazio") {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify([projectReady]), { status: 200 });
    }
    return orig(input, init);
  };
}

function HomeHarness({ mode }: { mode: HomePreviewMode }) {
  useEffect(() => {
    installFetchMock(mode);
    try {
      localStorage.removeItem("orch:projects-view");
      localStorage.removeItem("orch:home-order");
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
      subscribe: () => () => {},
    },
    toast: () => {},
    loadProjects: async () => {},
    openProject: async () => projectReady,
    forgetProject: async () => {},
    prepareProject: async () => true,
    loadHealth: async () => {},
    openInEditor: async () => {},
  } as unknown as Studio;

  return (
    <div className="min-h-[900px] bg-bg color-scheme-dark">
      <QueryClientProvider client={queryClient}>
        <StudioProvider studio={studio}>
          <ProjectsPage />
        </StudioProvider>
      </QueryClientProvider>
    </div>
  );
}

export const HomeComDecisoes: Story = () => <HomeHarness mode="dados" />;

export const HomePrimeiroUso: Story = () => <HomeHarness mode="vazio" />;

export const HomeCarregando: Story = () => <HomeHarness mode="carregando" />;

export const HomeEmDia: Story = () => <HomeHarness mode="emdia" />;

export const HomeAgentes: Story = () => <HomeHarness mode="agentes" />;

export const HomeComErro: Story = () => <HomeHarness mode="erro" />;
