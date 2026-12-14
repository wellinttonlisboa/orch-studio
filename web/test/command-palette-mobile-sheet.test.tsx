/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { commandPaletteResponse } from "../src/infrastructure/schemas.ts";
import { CommandPaletteDialog } from "../src/ui/components/command-palette/CommandPaletteDialog.tsx";

vi.mock("../src/ui/shell/viewport.ts", () => ({ useViewportTier: () => "phone" as const }));

vi.mock("../src/ui/router/navigation.tsx", () => ({
  navigate: vi.fn(),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
  useRoute: () => ({ name: "home" as const, pid: "demo" }),
}));

vi.mock("../src/ui/components/new-menu.tsx", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../src/ui/components/new-menu.tsx")>();
  return { ...orig, startNew: vi.fn(), useWorkBlock: () => null };
});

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
  ownerName: "Dev",
};

const server = setupServer(
  http.get("/api/command-palette", () => HttpResponse.json(commandPaletteResponse.parse({ items: [] }))),
  http.get("/api/projects/demo/cards", () => HttpResponse.json([])),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => cleanup());
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: (cb: () => void) => {
        cb();
        return () => {};
      },
    },
    toast: vi.fn(),
    openInEditor: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("CommandPaletteDialog mobile sheet", () => {
  it("uses sheet shell below desktop", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    await waitFor(() => expect(screen.getByTestId("cmd-pal-sheet")).toBeTruthy());
    expect(document.querySelector(".cmd-pal-overlay")).toBeNull();
    expect(document.querySelector(".cmd-pal-sheet-shell")).toBeTruthy();
  });
});
