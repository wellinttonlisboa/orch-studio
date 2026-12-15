/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Project } from "../src/domain/project.ts";
import { filterSprints } from "../src/domain/sprints-page.ts";
import { sprintReport as sprintReportSchema } from "../src/infrastructure/schemas.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { SprintsListPage } from "../src/ui/pages/sprints/SprintsListPage.tsx";
import { SprintDetailPage } from "../src/ui/pages/sprints/SprintDetailPage.tsx";
import { RemoveSprintDialog } from "../src/ui/pages/sprints/SprintDialogs.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const project: Project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "wlisboa@outlook.com",
  ownerName: "Wellintton Lisboa",
};

const reportFixture = sprintReportSchema.parse({
  today: "2026-12-13",
  current: "1",
  next: { id: "3", start: "2026-12-30", days: 10 },
  sprints: [
    {
      id: "2",
      name: "Sprint 2",
      start: "2026-12-15",
      end: "2026-12-29",
      goal: "",
      off: [],
      closed_at: "",
      workingDays: 10,
      day: 0,
      state: "planned",
      cardIds: [],
      cards: 0,
      shipped: 0,
      waiting: 0,
      agents: 0,
      carried: 0,
      firstTime: 0,
      decided: 0,
      cycleDays: null,
      cost: 0,
      tokens: 0,
      parts: { define: 0, plan: 0, build: 0, deliver: 0 },
      projects: [],
    },
    {
      id: "1",
      name: "Sprint 1",
      start: "2026-11-30",
      end: "2026-12-14",
      goal: "Pix",
      off: [],
      closed_at: "",
      workingDays: 11,
      day: 10,
      state: "current",
      cardIds: ["31", "32"],
      cards: 2,
      shipped: 0,
      waiting: 1,
      agents: 1,
      carried: 0,
      firstTime: 1,
      decided: 1,
      cycleDays: null,
      cost: 0.14,
      tokens: 1000,
      parts: { define: 1, plan: 0, build: 0, deliver: 0 },
      projects: [{ id: "demo", name: "orch-demo", cards: 2 }],
      burndown: [
        { day: "2026-12-07", ideal: 2, open: 2 },
        { day: "2026-12-13", ideal: 0, open: 2 },
      ],
    },
  ],
});

const detailFixture = sprintReportSchema.parse({
  ...reportFixture,
  sprint: {
    ...reportFixture.sprints[1]!,
    items: [
      {
        id: "31",
        title: "Pagamento por Pix",
        type: "feature",
        situation: "you",
        part: "define",
        phase: "homolog",
        gate: "homologação",
        choice: "",
        openQuestions: 0,
        blocked: "",
        blockedDetail: "",
        owner: "wl@x",
        ownerName: "WL",
        initials: "WL",
        createdAt: "2026-12-01",
        doneAt: "",
        from: "",
        cost: 0.11,
        tokens: 100,
        first: 0,
        decided: 0,
        projectId: "demo",
        projectName: "orch-demo",
      },
    ],
  },
});

const server = setupServer(
  http.get("/api/projects/demo/sprints", ({ request }) => {
    const url = new URL(request.url);
    if (url.searchParams.get("report") === "1") return HttpResponse.json(reportFixture);
    return HttpResponse.json({ current: "1", next: reportFixture.next, sprints: [] });
  }),
  http.get("/api/projects/demo/sprints/1", () => HttpResponse.json(detailFixture)),
  http.get("/api/projects/demo/sprints/2", () =>
    HttpResponse.json(sprintReportSchema.parse({ ...reportFixture, sprint: reportFixture.sprints[0] })),
  ),
);

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("");
  const studio = { api } as unknown as Studio;
  const qc = createStudioQueryClient();
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

beforeAll(() => {
  setLang("pt");
  server.listen();
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

describe("sprints-page domain", () => {
  it("filters open and closed", () => {
    expect(filterSprints(reportFixture, "open").map((s) => s.id)).toEqual(["2", "1"]);
    const ended = sprintReportSchema.parse({
      ...reportFixture,
      sprints: [{ ...reportFixture.sprints[0]!, state: "ended" }],
    });
    expect(filterSprints(ended, "closed")).toHaveLength(1);
  });
});

describe("SprintsListPage", () => {
  it("shows list with current sprint and table", async () => {
    render(wrap(<SprintsListPage project={project} />));
    expect(document.querySelector(".sprints-stack")?.className).toMatch(/px-8|px-4/);
    const desktop = await screen.findByTestId("sprints-desktop");
    await waitFor(() => expect(within(desktop).getByText("Sprint 1", { hidden: true })).toBeTruthy());
    expect(within(desktop).getByTestId("sprints-current-hero")).toBeTruthy();
    expect(within(desktop).getByText("Sprint 2", { hidden: true })).toBeTruthy();
    const mobile = screen.getByTestId("sprints-mobile");
    expect(within(mobile).getByText("Sprint 1")).toBeTruthy();
  });

  it("empty state", async () => {
    server.use(
      http.get("/api/projects/demo/sprints", () =>
        HttpResponse.json(
          sprintReportSchema.parse({ today: "2026-12-13", current: null, next: reportFixture.next, sprints: [] }),
        ),
      ),
    );
    render(wrap(<SprintsListPage project={project} />));
    await waitFor(() => expect(screen.getByText("Nenhuma sprint ainda")).toBeTruthy());
  });

  it("loading state", () => {
    server.use(http.get("/api/projects/demo/sprints", () => new Promise(() => {})));
    render(wrap(<SprintsListPage project={project} />));
    expect(document.querySelector(".sprints-stack--loading")).toBeTruthy();
  });

  it("error state", async () => {
    server.use(
      http.get("/api/projects/demo/sprints", ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get("report") === "1") return new HttpResponse(null, { status: 500 });
        return HttpResponse.json({ current: "1", next: reportFixture.next, sprints: [] });
      }),
    );
    render(wrap(<SprintsListPage project={project} />));
    await waitFor(() => expect(screen.getByText("Não foi possível carregar as sprints")).toBeTruthy());
  });
});

describe("SprintDetailPage", () => {
  it("renders detail and cards", async () => {
    render(wrap(<SprintDetailPage project={project} id="1" />));
    const desktop = await screen.findByTestId("sprints-detail-desktop");
    await waitFor(() => expect(within(desktop).getByText("Pagamento por Pix")).toBeTruthy());
    expect(within(desktop).getByText("Encerrar a sprint")).toBeTruthy();
    const mobile = screen.getByTestId("sprints-detail-mobile");
    expect(within(mobile).getByText("Pagamento por Pix")).toBeTruthy();
  });
});

describe("Sprints mobile layout", () => {
  it("shows KPI hero and sprint history cards on mobile", async () => {
    render(wrap(<SprintsListPage project={project} />));
    const mobile = await screen.findByTestId("sprints-mobile");
    await waitFor(() => expect(within(mobile).getByTestId("sprints-mobile-current-hero")).toBeTruthy());
    expect(within(mobile).getByText("Cards na sprint")).toBeTruthy();
    expect(within(mobile).getByText("Precisa de você")).toBeTruthy();
    expect(within(mobile).queryByText(/Progresso da sprint/i)).toBeFalsy();
    expect(within(mobile).getAllByTestId("sprints-mobile-card").length).toBeGreaterThan(0);
  });
});

describe("RemoveSprintDialog", () => {
  it("shows removal copy", () => {
    const sprint = reportFixture.sprints[0]!;
    render(wrap(<RemoveSprintDialog pid="demo" sprint={sprint} onClose={() => {}} onDone={() => {}} />));
    expect(screen.getByText(/Remover a Sprint 2/)).toBeTruthy();
    expect(screen.getByText(/banco global/)).toBeTruthy();
  });
});
