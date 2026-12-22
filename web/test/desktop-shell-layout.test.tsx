/** @vitest-environment jsdom */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  shellContentClassName,
  shellRailNavClassName,
  shellStatusBarClassName,
  shellTopbarClassName,
  studioAppShellClassName,
} from "../src/shared/ui/ds/shell-chrome.tsx";
import { Rail, StatusBar } from "../src/ui/components/shell.tsx";
import { setLang } from "../src/ui/i18n/index.ts";

const projectsRoute = { name: "projects" as const };

vi.mock("../src/ui/context.tsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/ui/context.tsx")>();
  return {
    ...actual,
    useProjects: () => [],
    useBoard: () => ({ board: [] }),
    useStudioState: (sel: (s: { connected: boolean }) => unknown) => sel({ connected: true }),
    useSummariesMap: () => ({}),
    useSessionVersion: () => "2.12.0",
    useProjectHealth: () => undefined,
  };
});

vi.mock("../src/ui/pages/Terminal.tsx", () => ({
  useTerminals: () => ({
    count: () => 0,
    runningCount: () => 0,
    load: async () => undefined,
  }),
}));

vi.mock("../src/ui/components/update.tsx", () => ({
  useUpdateCheck: () => [null],
}));

function mockDesktopViewport() {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280, writable: true });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("min-width: 1024") || query.includes("min-width: 768"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe("desktop shell layout (lg+)", () => {
  beforeEach(() => {
    setLang("en");
    mockDesktopViewport();
  });

  afterEach(() => {
    cleanup();
  });

  it("keeps the studio shell root as a full-width column at lg+", () => {
    const root = studioAppShellClassName();
    expect(root).toContain("flex-col");
    expect(root).not.toContain("max-lg:flex-col");
    expect(root).toContain("overflow-hidden");
    expect(root).toContain("max-h-dvh");
    expect(shellStatusBarClassName()).toContain("w-full");
    expect(shellTopbarClassName()).toContain("border-b");
  });

  it("locks document scroll and leaves overflow-y on the content column only", () => {
    const css = readFileSync(resolve(__dirname, "../src/ui/styles.css"), "utf-8");
    expect(css).toMatch(/#root\s*\{[^}]*overflow:\s*hidden/s);
    expect(shellContentClassName()).toContain("overflow-y-auto");
    expect(shellContentClassName()).toContain("min-h-0");
  });

  it("exposes approved chrome class names (full-width top bar, 52px flush rail, flat status bar)", () => {
    expect(shellTopbarClassName()).toMatch(/border-b border-line/);
    expect(shellTopbarClassName()).not.toMatch(/rounded/);
    expect(shellRailNavClassName()).toMatch(/w-\[52px\]/);
    expect(shellRailNavClassName()).toMatch(/border-r border-line bg-rail/);
    expect(shellRailNavClassName()).not.toMatch(/rounded/);
    expect(shellStatusBarClassName()).toMatch(/w-full/);
    expect(shellStatusBarClassName()).toMatch(/border-t border-line bg-statusbar/);
    expect(shellStatusBarClassName()).not.toMatch(/rounded/);
    expect(shellStatusBarClassName()).not.toMatch(/mx-/);
  });

  it("renders rail without logo mark and status bar with orch version", () => {
    render(
      <>
        <Rail route={projectsRoute} />
        <StatusBar project={null} onAbout={() => undefined} />
      </>,
    );
    expect(screen.getByTestId("desktop-shell-rail")).toBeInTheDocument();
    expect(screen.queryByLabelText(/orch studio/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("desktop-shell-statusbar")).toBeInTheDocument();
    expect(screen.getByTestId("desktop-shell-orch-version")).toHaveTextContent("orch 2.12.0");
  });
});
