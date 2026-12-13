/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { attention, health, profile, projects, session, summaryFor } from "../scripts/fixtures/app-screenshot-api.mjs";
import { BootstrapRoot } from "../src/ui/splash/BootstrapRoot.tsx";

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json(session)),
  http.get("/api/projects", () => HttpResponse.json(projects)),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/attention", () => HttpResponse.json(attention)),
  http.get("/api/notifications", () => HttpResponse.json({ items: [], total: 0, unread: 0, actionUnread: 0 })),
  http.get("/api/projects/:pid/summary", ({ params }) => HttpResponse.json(summaryFor(String(params.pid)))),
  http.get("/api/projects/:pid/health", () => HttpResponse.json(health)),
  http.get("/api/projects/:pid/cards", () => HttpResponse.json([])),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  localStorage.clear();
  sessionStorage.clear();
});
afterAll(() => server.close());

describe("bootstrap for screenshots", () => {
  it("mounts the app shell after token boot", async () => {
    sessionStorage.setItem("orch-studio-seen", "1");
    window.history.pushState(null, "", "/");
    render(<BootstrapRoot token="screenshot" />);
    await waitFor(
      () => {
        expect(document.querySelector(".orch-app-shell, .home-page")).toBeTruthy();
      },
      { timeout: 20_000 },
    );
    expect(screen.queryByText(/Não consegui falar/i)).toBeNull();
  });
});
