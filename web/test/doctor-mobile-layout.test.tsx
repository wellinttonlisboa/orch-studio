/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { DoctorPage } from "../src/ui/pages/doctor/DoctorPage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { health as healthSchema } from "../src/infrastructure/schemas.ts";
import type { Project } from "../src/domain/project.ts";

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));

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

const healthStopped = healthSchema.parse({
  ok: false,
  reasons: ["pending"],
  checked: "2026-12-13T10:00:00",
  version: "2.12.0",
  pending: [
    {
      key: "files",
      name: "Orch Studio files",
      ok: false,
      required: true,
      detail: "skills/triage outdated",
      fix: "orch init --update-files",
      how: "auto",
      fixed: "",
      scope: "repo",
    },
  ],
  warnings: [],
  checks: [
    {
      key: "files",
      name: "Orch Studio files",
      ok: false,
      required: true,
      detail: "skills/triage outdated",
      fix: "orch init --update-files",
      how: "auto",
      fixed: "",
      scope: "repo",
    },
  ],
  sprint: { id: "", name: "", start: "", end: "", days: 0 },
});

const server = setupServer(http.get("/api/projects/demo/health", () => HttpResponse.json(healthStopped)));

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const studio = {
    api,
    queryClient,
    store: { get: () => ({}), subscribe: () => () => {} },
    checkHealth: vi.fn(),
    toast: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("DoctorPage mobile layout", () => {
  it("renders card list instead of wide table", async () => {
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByTestId("doctor-checks-mobile")).toBeTruthy());
    expect(document.querySelector(".doctor-checks-grid")).toBeNull();
  });
});
