/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Studio } from "../src/application/studio.ts";
import { TerminalHub } from "../src/application/terminals.ts";
import type { TerminalInfo } from "../src/domain/terminal.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { TerminalMobileLayout } from "../src/ui/pages/terminal/TerminalMobileLayout.tsx";

const termA: TerminalInfo = {
  id: "a",
  project: "demo",
  cwd: "/tmp/demo",
  title: "zsh",
  kind: "project",
  card: "",
  started: 1,
  running: true,
  exit: null,
};

const server = setupServer(
  http.get("/api/projects", () => HttpResponse.json([])),
  http.get("/api/terminals/journal/options", () => HttpResponse.json({ projects: [], cards: [] })),
  http.get("/api/terminals/journal", () =>
    HttpResponse.json({ rows: [], total: 0, offset: 0, limit: 100, nextOffset: null }),
  ),
);

beforeAll(() => {
  setLang("en");
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  } as never;
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => cleanup());
afterAll(() => server.close());

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

function wrap(ui: ReactNode, hub: TerminalHub) {
  const api = new HttpStudioApi("");
  const studio = {
    api,
    terminals: hub,
    watch: () => () => {},
    toast: vi.fn(),
  } as unknown as Studio;
  const client = createStudioQueryClient();
  return (
    <QueryClientProvider client={client}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("Terminal mobile layout", () => {
  it("shows SwipeTabs and read-only shell banner when terminals are open", () => {
    const hub = new TerminalHub(new HttpStudioApi(""));
    hub.available = true;
    vi.spyOn(hub, "list").mockReturnValue([termA]);
    vi.spyOn(hub, "running").mockReturnValue(true);
    vi.spyOn(hub, "screen").mockReturnValue(null);

    const props = {
      hub,
      journal: false,
      term: null,
      list: [termA],
      showing: "a",
      current: termA,
      setActive: vi.fn(),
      setPicking: vi.fn(),
      nameOf: () => "orch-demo",
      toJournal: vi.fn(),
      toTerminals: vi.fn(),
      onFilterTerm: vi.fn(),
      ask: vi.fn(),
      open: vi.fn(),
    };

    render(wrap(<TerminalMobileLayout {...props} />, hub));
    const mobile = screen.getByTestId("terminal-mobile");
    expect(within(mobile).getByRole("tab", { name: /^Terminals$/ })).toBeTruthy();
    expect(within(mobile).getByRole("tab", { name: /^Journal$/ })).toBeTruthy();
    expect(within(mobile).getByTestId("terminal-mobile-readonly-banner")).toBeTruthy();
    expect(within(mobile).getByTestId("terminal-mobile-shell")).toBeTruthy();
  });
});
