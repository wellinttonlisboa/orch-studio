/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { NewCardDialog } from "../src/ui/pages/new-card/NewCardDialog.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import { cardSummary } from "../src/infrastructure/schemas.ts";

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));

vi.mock("../src/ui/router/navigation.tsx", () => ({
  navigate: vi.fn(),
  href: { card: (pid: string, id: string) => `/p/${pid}/c/${id}`, home: (pid: string) => `/p/${pid}` },
}));

const sprints = {
  current: "S1",
  next: null,
  sprints: [
    {
      id: "S1",
      name: "Sprint 1",
      start: "2026-12-01",
      end: "2026-12-14",
      workingDays: 10,
      day: 5,
      state: "current" as const,
      cards: [],
      goal: "",
      off: [],
    },
  ],
};

const server = setupServer(
  http.get("http://test/api/projects/demo/sprints", () => HttpResponse.json(sprints)),
  http.get("http://test/api/projects/demo/board", () => HttpResponse.json([])),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("http://test");
  const queryClient = createStudioQueryClient();
  const studio = {
    api,
    queryClient,
    store: { get: () => ({}), subscribe: () => () => {} },
    toast: vi.fn(),
  } as unknown as Studio;
  queryClient.setQueryData(
    ["orch", "projects", "demo", "cards"],
    [
      cardSummary.parse({
        id: "1",
        title: "T",
        type: "feature",
        situation: "ready",
        phase: "specify",
        facts: NO_FACTS,
      }),
    ],
  );
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("NewCardDialog mobile sheet", () => {
  it("uses full-screen sheet shell below desktop", async () => {
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />));
    const dialog = await screen.findByRole("dialog", { name: /new card/i });
    expect(dialog.className).toMatch(/max-md:top-0/);
    expect(screen.getByTestId("new-card-submit")).toBeTruthy();
  });
});
