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
import { actionButtonClassName } from "../src/shared/ui/ds/action-button.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { TerminalView } from "../src/ui/pages/Terminal.tsx";
import {
  TerminalDesktopLayout,
  type TerminalDesktopLayoutProps,
} from "../src/ui/pages/terminal/TerminalDesktopLayout.tsx";

const term = (id: string, title: string): TerminalInfo => ({
  id,
  project: "demo",
  cwd: "/tmp/demo",
  title,
  kind: "project",
  card: "",
  started: 1,
  running: true,
  exit: null,
});
const termA = term("a", "zsh");
const termB = term("b", "npm test");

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
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

function newHub() {
  const hub = new TerminalHub(new HttpStudioApi(""));
  hub.available = true;
  vi.spyOn(hub, "running").mockReturnValue(false);
  vi.spyOn(hub, "screen").mockReturnValue(null);
  return hub;
}

function wrap(ui: ReactNode, hub: TerminalHub) {
  const studio = { api: new HttpStudioApi(""), terminals: hub, watch: () => () => {}, toast: vi.fn() };
  return (
    <QueryClientProvider client={createStudioQueryClient()}>
      <StudioProvider studio={studio as unknown as Studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

function layout(hub: TerminalHub, over: Partial<TerminalDesktopLayoutProps> = {}) {
  const props: TerminalDesktopLayoutProps = {
    hub,
    journal: false,
    term: null,
    list: [termA, termB],
    showing: "a",
    current: termA,
    split: null,
    setActive: vi.fn(),
    setSplit: vi.fn(),
    setPicking: vi.fn(),
    nameOf: () => "orch-demo",
    toJournal: vi.fn(),
    toTerminals: vi.fn(),
    onFilterTerm: vi.fn(),
    ask: vi.fn(),
    again: vi.fn(),
    open: vi.fn(),
    onSize: vi.fn(),
    ...over,
  };
  return render(wrap(<TerminalDesktopLayout {...props} />, hub));
}

describe("Terminal desktop layout (approved mockup)", () => {
  it("has one header bar and the shells edge to edge, with no page title or frame around them", () => {
    const { container } = layout(newHub());
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector("[class*='rounded-b-']")).toBeNull();
    expect(container.querySelector("[class*='rounded-t-']")).toBeNull();
    expect(screen.getAllByRole("tablist")).toHaveLength(2); // the view switch and the open terminals
  });

  it("highlights the active tab and only it", () => {
    layout(newHub());
    const tabs = within(screen.getByRole("tablist", { name: "Open terminals" })).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    expect(tabs[0].className).toContain("from-selected-from");
    expect(tabs[0].className).toContain("text-white");
    expect(tabs[1].className).not.toContain("from-selected-from");
  });

  it("marks the split toggle as on while split", () => {
    layout(newHub(), { split: "b" });
    const toggle = screen.getByRole("button", { name: "Unsplit" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(toggle.className).toContain("from-selected-from");
    expect(toggle.className).not.toContain("bg-text");
  });

  it("offers the journal and a violet primary to open a terminal when none is open", () => {
    layout(newHub(), { list: [], current: null, showing: "" });
    const primary = screen.getByRole("button", { name: "New terminal" });
    expect(primary.className).toContain("from-violet");
    expect(primary.className).not.toContain("bg-text");
    expect(screen.getByRole("button", { name: "Journal" })).toBeTruthy();
  });
});

describe("the shared primary action button", () => {
  it("is the violet gradient of the design system, never white", () => {
    const primary = actionButtonClassName({ variant: "primary" });
    expect(primary).toContain("bg-gradient-to-br");
    expect(primary).toContain("from-violet");
    expect(primary).not.toMatch(/\bbg-text\b|\bbg-white\b/);
  });
});

describe("TerminalView sizing", () => {
  it("does not resize the shell from a view that is not rendered", () => {
    const hub = newHub();
    const resize = vi.spyOn(hub, "resize").mockImplementation(() => {});
    render(wrap(<TerminalView id="a" />, hub)); // jsdom lays nothing out: the box has no size, like display: none
    expect(resize).not.toHaveBeenCalled();
  });

  it("sizes the shell from a rendered view", () => {
    const hub = newHub();
    const resize = vi.spyOn(hub, "resize").mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(812);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(424);
    render(wrap(<TerminalView id="a" />, hub));
    expect(resize).toHaveBeenCalledWith("a", 100, 20); // (812 - 32) / 7.8 columns, (424 - 24) / 20 rows
  });
});
