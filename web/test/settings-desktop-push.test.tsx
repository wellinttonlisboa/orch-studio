/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { SettingsDialog } from "../src/ui/pages/settings/index.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { useChromeStore } from "../src/ui/chrome-store.ts";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const device = (id: string, label: string, pushEnabled: boolean) => ({
  id,
  label,
  createdAt: "2026-12-01T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
  lastSeenAt: new Date().toISOString(),
  revoked: false,
  pushEnabled,
});

let devices = [device("d1", "iPhone", true), device("d2", "iPad", false), device("d3", "Android device", true)];

const server = setupServer(http.get("/api/devices", () => HttpResponse.json({ devices })));

beforeAll(() => {
  setLang("en");
  server.listen({ onUnhandledRequest: "error" });
});
beforeEach(() => {
  localStorage.setItem("orch-studio-token", "studio-token");
  useChromeStore.setState({ settings: null });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  localStorage.clear();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const studio = { api, queryClient } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("Settings > Notifications in the desktop session", () => {
  it("summarises push per paired device and opens Devices", async () => {
    devices = [device("d1", "iPhone", true), device("d2", "iPad", false), device("d3", "Android device", true)];
    render(wrap(<SettingsDialog section="notifications" onClose={() => undefined} />));
    expect(await screen.findByText(/2 of 3 paired devices receive alerts/)).toBeInTheDocument();

    const list = screen.getByRole("region", { name: "Paired devices" });
    expect(within(list).getByText("iPhone")).toBeInTheDocument();
    expect(within(list).getByText("iPad")).toBeInTheDocument();
    expect(within(list).getAllByText("Push on")).toHaveLength(2);
    expect(within(list).getAllByText("Push off")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Open Devices" }));
    expect(useChromeStore.getState().settings).toBe("devices");
  });

  it("shows the compact empty state with a way to pair when no device is paired", async () => {
    devices = [];
    render(wrap(<SettingsDialog section="notifications" onClose={() => undefined} />));
    expect(await screen.findByText("No paired devices yet")).toBeInTheDocument();
    expect(screen.getByText(/Pair a phone or tablet in Devices/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pair in Devices" }));
    await waitFor(() => expect(useChromeStore.getState().settings).toBe("devices"));
  });
});
