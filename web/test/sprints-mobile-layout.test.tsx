/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import type { Project } from "../src/domain/project.ts";
import { sprintReport as sprintReportSchema } from "../src/infrastructure/schemas.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { SprintsListPage } from "../src/ui/pages/sprints/SprintsListPage.tsx";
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

const server = setupServer(
  http.get("/api/projects/demo/sprints", ({ request }) => {
    const url = new URL(request.url);
    if (url.searchParams.get("report") === "1") return HttpResponse.json(reportFixture);
    return HttpResponse.json({ current: "1", next: reportFixture.next, sprints: [] });
  }),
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

describe("SprintsListPage mobile layout", () => {
  it("opens filters sheet from mobile chrome", async () => {
    const user = userEvent.setup();
    render(wrap(<SprintsListPage project={project} />));
    const mobile = await screen.findByTestId("sprints-mobile");
    await user.click(within(mobile).getByRole("button", { name: /Filtros e ações/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
