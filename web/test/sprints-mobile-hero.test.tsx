/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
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
import { SprintsListMobileLayout } from "../src/ui/pages/sprints/SprintsListMobileLayout.tsx";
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

const report = sprintReportSchema.parse({
  today: "2026-12-13",
  current: "1",
  next: { id: "3", start: "2026-12-30", days: 10 },
  sprints: [
    {
      id: "1",
      name: "Sprint 1",
      start: "2026-11-30",
      end: "2026-12-14",
      goal: "",
      off: [],
      closed_at: "",
      workingDays: 11,
      day: 10,
      state: "current",
      cardIds: ["31"],
      cards: 2,
      shipped: 0,
      waiting: 0,
      agents: 0,
      carried: 0,
      firstTime: 0,
      decided: 0,
      cycleDays: null,
      cost: 0.13,
      tokens: 0,
      parts: { define: 0, plan: 0, build: 0, deliver: 0 },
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
    if (url.searchParams.get("report") === "1") return HttpResponse.json(report);
    return HttpResponse.json({ current: "1", next: report.next, sprints: [] });
  }),
);

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("");
  const studio = { api } as unknown as Studio;
  return (
    <QueryClientProvider client={createStudioQueryClient()}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

beforeAll(() => {
  setLang("en");
  server.listen();
});
afterEach(() => cleanup());
afterAll(() => server.close());

describe("SprintsListMobileLayout hero", () => {
  it("renders four KPI labels and chart panel stripe", () => {
    const cur = report.sprints[0]!;
    render(
      wrap(
        <SprintsListMobileLayout
          pid={project.id}
          report={report}
          filter="all"
          setFilter={() => {}}
          cur={cur}
          onNewSprint={() => {}}
          onEdit={() => {}}
          onRemove={() => {}}
        />,
      ),
    );
    const hero = screen.getByTestId("sprints-mobile-current-hero");
    expect(within(hero).getByText("Cards in sprint")).toBeTruthy();
    expect(within(hero).getByText("Needs you")).toBeTruthy();
    expect(within(hero).getByText("Agents working")).toBeTruthy();
    expect(within(hero).getByText("AI cost")).toBeTruthy();
    const panel = within(hero)
      .getByRole("img", { name: /Open cards per day/i })
      .closest("section");
    expect(panel?.getAttribute("style")).toMatch(/3px.*inset/);
  });
});
