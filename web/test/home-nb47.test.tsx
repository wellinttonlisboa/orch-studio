/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { ProjectsPage } from "../src/ui/pages/Projects.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { Spark } from "../src/ui/components/spark.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const summary = {
  today: "2026-12-13",
  days: [],
  cards: 3,
  open: 3,
  waiting: 2,
  agents: 0,
  blocked: 0,
  openByDay: [1, 2, 3, 3, 3, 3, 3],
  costByDay: [0, 0, 0.1, 0, 0, 0, 0.3],
  cost: 0.13,
  costBefore: 0.08,
  developers: [
    { user: "dev@test", name: "Wellintton", initials: "WL" },
    { user: "ana@test", name: "Ana Lima", initials: "AL" },
  ],
  sprint: { id: "S1", day: 2, workingDays: 10 },
  stack: "Python",
  findingsOpen: 0,
  lastActivityAt: "",
  live: null,
  doctorPending: 0,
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

const server = setupServer(
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/projects/demo/summary", () => HttpResponse.json(summary)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
  http.get("/api/profile", () =>
    HttpResponse.json({ owner: "dev@test", name: "Wellintton", email: "dev@test", avatar: "", shortcuts: {} }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => cleanup());
afterAll(() => server.close());
beforeEach(() => {
  setLang("en");
  try {
    localStorage.removeItem("orch:projects-view");
    localStorage.setItem("orch-studio-lang", "en");
  } catch {
    /* jsdom */
  }
});

function renderHome() {
  const queryClient = createStudioQueryClient();
  const studio = { api: new HttpStudioApi(null, "", () => "en"), queryClient } as unknown as Studio;
  return render(
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <ProjectsPage />
      </StudioProvider>
    </QueryClientProvider>,
  );
}

describe("NB-47 global home", () => {
  it("keeps the AI cost sparkline inside its box by filling the container width", () => {
    const { container } = render(<Spark fluid values={[0, 1, 0, 2]} color="gray" />);
    const svg = container.querySelector("svg.spark");
    expect(svg).toHaveAttribute("width", "100%");
    expect(svg).toHaveAttribute("viewBox", "0 0 96 30");
    expect(svg).toHaveAttribute("preserveAspectRatio", "none");
  });

  it("keeps the fixed size for other sparklines", () => {
    const { container } = render(<Spark values={[0, 1]} color="gray" width={56} height={32} />);
    expect(container.querySelector("svg.spark")).toHaveAttribute("width", "56");
  });

  it("shows the side cards and shortcuts in English", async () => {
    renderHome();
    expect((await screen.findAllByText("Now")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Filter projects").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Grid or list").length).toBeGreaterThan(0);
    expect(screen.getAllByText("New project").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("No agents working. When a card is in progress, the latest agent action shows up here.")
        .length,
    ).toBeGreaterThan(0);
    for (const pt of ["Agora", "Filtrar projetos", "Grade ou lista", "Novo projeto", "Equipe"]) {
      expect(screen.queryAllByText(pt)).toHaveLength(0);
    }
  });

  it("names the column Owner and shows only the project owner avatar", async () => {
    localStorage.setItem("orch:projects-view", "list");
    renderHome();
    expect((await screen.findAllByText("Owner")).length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Team")).toHaveLength(0);
    expect(document.querySelectorAll('[title="dev@test"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[title="Ana Lima"]')).toHaveLength(0);
  });
});
