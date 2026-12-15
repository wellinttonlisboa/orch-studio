/** @vitest-environment jsdom */
import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BootstrapRoot } from "../src/ui/splash/BootstrapRoot.tsx";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    RouterProvider: () => <div data-testid="app-shell">App shell</div>,
  };
});

vi.mock("../src/infrastructure/connection/connection-monitor.ts", () => ({
  registerConnectionMonitor: () => () => {},
}));

const project = {
  id: "demo",
  name: "demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  owner: "dev@test",
  ownerName: "Dev",
};

const profile = {
  owner: "dev@test",
  name: "Dev",
  email: "dev@test",
  avatar: "",
  shortcuts: {},
};

let sessionFetches = 0;

const server = setupServer(
  http.get("/api/session", () => {
    sessionFetches += 1;
    return HttpResponse.json({ version: "2.13.0", port: 4317, editor: "cursor" });
  }),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("BootstrapRoot", () => {
  beforeEach(() => {
    sessionFetches = 0;
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    window.history.replaceState({}, "", "/p/demo");
  });

  it("runs boot once with a token and keeps AppShell mounted", async () => {
    render(<BootstrapRoot token="studio-token" />);

    await waitFor(() => {
      expect(screen.getByTestId("app-shell")).toBeInTheDocument();
    });

    expect(sessionFetches).toBeLessThanOrEqual(2);

    await waitFor(
      () => {
        expect(sessionFetches).toBeLessThanOrEqual(2);
      },
      { timeout: 800 },
    );

    expect(screen.getByTestId("app-shell")).toBeInTheDocument();
  });

  it("goes straight to the app without ever showing the progress when the boot is fast", async () => {
    let progressShown = false;
    const watch = new MutationObserver(() => {
      if (document.querySelector('[role="progressbar"]')) progressShown = true;
    });
    watch.observe(document.body, { childList: true, subtree: true });
    const startedAt = performance.now();
    render(<BootstrapRoot token="studio-token" />);
    await waitFor(() => expect(screen.getByTestId("app-shell")).toBeInTheDocument());
    watch.disconnect();
    expect(performance.now() - startedAt).toBeLessThan(300);
    expect(progressShown).toBe(false);
  });
});
