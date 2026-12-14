/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { AttentionPage } from "../src/ui/pages/attention/AttentionPage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { setLang } from "../src/ui/i18n/index.ts";

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));

vi.mock("../src/infrastructure/http.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/infrastructure/http.ts")>();
  return {
    ...actual,
    TokenStore: { has: () => false },
    hadDeviceSession: () => true,
  };
});

vi.mock("../src/pwa/push-support.ts", () => ({
  pushEnvironmentUsable: () => true,
  currentPushPermission: () => "default" as NotificationPermission,
  isIphoneLike: () => false,
  isAndroidChrome: () => true,
}));

const server = setupServer(
  http.get("/api/attention", () =>
    HttpResponse.json({
      total: 1,
      projects: [{ pid: "demo", projectName: "demo", count: 1 }],
      items: [
        {
          pid: "demo",
          projectName: "demo",
          card: "1",
          title: "Pix",
          type: "feature",
          phase: "tasks",
          kind: "decision",
          ask: "Approve",
          since: "",
          ageSeconds: 60,
          href: "/p/demo/c/1",
        },
      ],
    }),
  ),
  http.get("/api/push/preferences", () =>
    HttpResponse.json({ enabled: false, subscribed: false, notifyYou: true, notifyBad: true, notifyOk: false }),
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
  localStorage.clear();
  server.resetHandlers();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("device");
  const queryClient = createStudioQueryClient();
  const studio = {
    api,
    queryClient,
    store: { get: () => ({}), subscribe: () => () => {} },
    toast: vi.fn(),
    act: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    answer: vi.fn(),
    commit: vi.fn(),
    loadCard: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("Attention push prompt", () => {
  it("shows push sheet on first Needs you visit and respects Not now cooldown", async () => {
    const user = userEvent.setup();
    render(wrap(<AttentionPage />));
    await waitFor(() => expect(screen.getByText(/Enable push notifications/i)).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /Not now/i }));
    await waitFor(() => expect(screen.queryByText(/Enable push notifications/i)).not.toBeInTheDocument());
    expect(localStorage.getItem("orch:push-prompt-dismissed-at")).toBeTruthy();
  });
});
