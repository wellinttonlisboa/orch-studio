/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { ProjectsPage } from "../src/ui/pages/Projects.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import * as schema from "../src/infrastructure/schemas.ts";
import { homeFilterMatch, homeStrip } from "../src/domain/project.ts";
import { setLang } from "../src/ui/i18n/index.ts";
import { TopBar } from "../src/ui/components/shell.tsx";

const profile = {
  owner: "dev@test",
  name: "Wellintton",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

const summaryReady = {
  today: "2026-12-13",
  days: [],
  cards: 3,
  open: 3,
  waiting: 2,
  agents: 1,
  blocked: 0,
  openByDay: [1, 2, 3, 3, 3, 3, 3],
  costByDay: [0, 0, 0.1, 0, 0, 0, 0],
  cost: 0.1,
  costBefore: 0.08,
  developers: [{ user: "dev@test", name: "Wellintton", initials: "WL" }],
  sprint: { id: "S1", day: 2, workingDays: 10 },
  stack: "Python",
  findingsOpen: 0,
  lastActivityAt: "",
  live: { card: "OD-1", text: "Implementando" },
  doctorPending: 0,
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

const attentionPayload = {
  projects: [{ pid: "demo", projectName: "orch-demo", count: 1 }],
  total: 1,
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "OD-12",
      title: "Exportação CSV",
      type: "feature",
      phase: "tasks",
      kind: "decision",
      ask: "Aprovar o plano",
      since: "",
      ageSeconds: 720,
      href: "/p/demo/c/OD-12",
    },
  ],
};

const pushPrefs = {
  enabled: false,
  subscribed: false,
  notifyYou: true,
  notifyBad: true,
  notifyOk: false,
};

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects", () => HttpResponse.json([projectReady])),
  http.get("/api/attention", () => HttpResponse.json(attentionPayload)),
  http.get("/api/notifications", () =>
    HttpResponse.json({
      items: [],
      total: 0,
      unread: 0,
      actionUnread: 0,
      filter: "all",
      counts: { all: 0, unread: 0, needsYou: 0 },
      actionError: false,
      nextCursor: null,
    }),
  ),
  http.get("/api/update", () =>
    HttpResponse.json({
      current: "2.13.0",
      latest: null,
      available: false,
      reason: "",
      behind: 0,
      changes: 0,
      notes: [],
      ts: 0,
      skills: [],
      source: { kind: "unknown", path: "", index: "" },
      error: null,
    }),
  ),
  http.get("/api/update/job", () => HttpResponse.json(null)),
  http.get("/api/push/preferences", () => HttpResponse.json(pushPrefs)),
  http.get("/api/projects/demo/summary", () => HttpResponse.json(summaryReady)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
);

beforeAll(() =>
  server.listen({
    onUnhandledRequest: (req) => {
      throw new Error(`Unhandled ${req.method} ${req.url}`);
    },
  }),
);
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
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
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("top bar on the projects screen", () => {
  const bar = (
    <TopBar
      route={{ name: "projects" }}
      project={null}
      tabs={[]}
      closeTab={() => {}}
      onPalette={() => {}}
      onProfile={() => {}}
      onSettings={() => {}}
    />
  );

  it("hides New project while there are no projects, because the first-run home has the one action", async () => {
    server.use(http.get("/api/projects", () => HttpResponse.json([])));
    render(wrap(bar));
    await waitFor(() => expect(screen.getByRole("button", { name: /Search/i })).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("button", { name: "New project" })).toBeNull();
  });

  it("shows New project once a project exists", async () => {
    render(wrap(bar));
    expect(await screen.findByRole("button", { name: "New project" })).toBeInTheDocument();
  });
});

describe("homeStrip and filters", () => {
  it("prioritizes waiting-for-you over agent", () => {
    expect(homeStrip(projectReady, { ...summaryReady, waiting: 1, agents: 2 }, 0)).toBe("you");
  });

  it("counts error before agent", () => {
    expect(homeStrip(projectReady, { ...summaryReady, waiting: 0, blocked: 1, agents: 1 }, 0)).toBe("bad");
  });

  it("filters needs-you situation", () => {
    expect(homeFilterMatch(projectReady, summaryReady, 0, "you")).toBe(true);
    expect(homeFilterMatch(projectReady, { ...summaryReady, waiting: 0 }, 0, "you")).toBe(false);
  });
});

describe("ProjectsPage (home)", () => {
  beforeEach(() => {
    setLang("en");
    try {
      localStorage.removeItem("orch:projects-view");
      localStorage.removeItem("orch:home-order");
      localStorage.setItem("orch-studio-lang", "en");
    } catch {
      /* jsdom */
    }
  });

  it("shows greeting and KPIs with real data", async () => {
    render(wrap(<ProjectsPage />));
    const mobile = await screen.findByTestId("home-mobile");
    expect(within(mobile).getByText("Exportação CSV")).toBeInTheDocument();
    expect(screen.getAllByText("Needs you").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
  });

  it("shows decision queue", async () => {
    render(wrap(<ProjectsPage />));
    await screen.findByTestId("home-mobile");
    const mobile = await screen.findByTestId("home-mobile");
    expect(within(mobile).getByText("Exportação CSV")).toBeInTheDocument();
    expect(within(mobile).getByTestId("home-mobile-attention-queue")).toBeInTheDocument();
  });

  it("shows skeleton while loading projects", async () => {
    server.use(
      http.get("/api/projects", async () => {
        await new Promise((r) => setTimeout(r, 200));
        return HttpResponse.json([projectReady]);
      }),
    );
    render(wrap(<ProjectsPage />));
    expect(document.querySelector(".animate-shimmer")).toBeTruthy();
  });

  it("shows the first-run steps with no projects", async () => {
    server.use(http.get("/api/projects", () => HttpResponse.json([])));
    render(wrap(<ProjectsPage />));
    await waitFor(() => {
      expect(screen.getAllByText(/Start with your first project/i, { hidden: true }).length).toBeGreaterThan(0);
    });
    const [steps] = screen.getAllByRole("list", { name: "First steps", hidden: true });
    const items = within(steps!).getAllByRole("listitem", { hidden: true });
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveAttribute("aria-current", "step");
    expect(within(items[0]!).getByText("Next step")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Later")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Open repository folder", hidden: true }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "New project", hidden: true })).toBeNull();
  });

  it("keeps the first-run steps until the first card exists, with the real state of the project", async () => {
    server.use(
      http.get("/api/projects/demo/summary", () =>
        HttpResponse.json({ ...summaryReady, cards: 0, open: 0, waiting: 0 }),
      ),
    );
    render(wrap(<ProjectsPage />));
    const [steps] = await screen.findAllByRole("list", { name: "First steps", hidden: true });
    const items = within(steps!).getAllByRole("listitem", { hidden: true });
    expect(within(items[0]!).getByText("Done")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Done")).toBeInTheDocument();
    expect(within(items[2]!).getByText("Done")).toBeInTheDocument();
    expect(items[3]).toHaveAttribute("aria-current", "step");
    expect(screen.getAllByText(/orch-demo · 3 of 4 steps done/, { hidden: true }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "New card", hidden: true }).length).toBeGreaterThan(0);
  });

  it("points the first run at the sprint when the project is started but has none", async () => {
    server.use(
      http.get("/api/projects/demo/summary", () =>
        HttpResponse.json({ ...summaryReady, cards: 0, open: 0, waiting: 0, sprint: null }),
      ),
    );
    render(wrap(<ProjectsPage />));
    const [steps] = await screen.findAllByRole("list", { name: "First steps", hidden: true });
    const items = within(steps!).getAllByRole("listitem", { hidden: true });
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(screen.getAllByRole("button", { name: "New sprint", hidden: true }).length).toBeGreaterThan(0);
  });

  it("offers to start a project that is not initialized yet, in the first run", async () => {
    server.use(
      http.get("/api/projects", () => HttpResponse.json([{ ...projectReady, initialized: false, git: false }])),
    );
    render(wrap(<ProjectsPage />));
    const [steps] = await screen.findAllByRole("list", { name: "First steps", hidden: true });
    const items = within(steps!).getAllByRole("listitem", { hidden: true });
    expect(within(items[0]!).getByText("Done")).toBeInTheDocument();
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(screen.getAllByRole("button", { name: "Start project", hidden: true }).length).toBeGreaterThan(0);
  });

  it("renders project card in grid", async () => {
    render(wrap(<ProjectsPage />));
    const mobile = await screen.findByTestId("home-mobile");
    expect(within(mobile).getAllByRole("heading", { name: "orch-demo" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("radiogroup", { name: /Status/i, hidden: true })).toBeInTheDocument();
    await userEvent.setup().click(within(mobile).getByRole("button", { name: /^Filters/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(within(mobile).getAllByTestId("home-mobile-project-grid").length).toBeGreaterThan(0);
  });
});

describe("attention Zod", () => {
  it("validates API response", () => {
    const parsed = schema.attentionResponse.parse(attentionPayload);
    expect(parsed.items[0]?.kind).toBe("decision");
  });
});
