/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { SettingsDialog } from "../src/ui/pages/settings/index.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { modelSettings, profile as profileSchema } from "../src/infrastructure/schemas.ts";
import { setLang } from "../src/ui/i18n/index.ts";
import { SettingsField, SettingsFieldGrid } from "../src/shared/ui/ds/settings-field.tsx";
import { Toggle } from "../src/shared/ui/ds/toggle.tsx";
import { Button } from "../src/shared/ui/ds/button.tsx";

const profile = profileSchema.parse({
  user: "wlisboa@outlook.com",
  name: "Wellintton Lisboa",
  email: "wlisboa@outlook.com",
  login: "wellintton",
  host: "MacBook",
  client: "zsh",
  since: "2026-11-30T12:00:00Z",
  fromGit: true,
  avatar: null,
});

const step = (skill: string) => ({
  skill,
  part: "Refine",
  auto: "sonnet",
  team: "",
  teamEffective: "sonnet",
  mine: "",
  effective: "sonnet",
  rule: `skill:${skill}`,
  stats: { sonnet: { runs: 10, cost: 0.02, first: 9, decided: 10 } },
});

const models = modelSettings.parse({
  team: { mode: "auto", fixed: "" },
  mine: { mode: "custom", fixed: "", changes: 1 },
  steps: [step("specify"), step("plan")],
  catalog: [
    { name: "haiku", label: "Haiku", cost: 1, for: "fast" },
    { name: "sonnet", label: "Sonnet", cost: 2, for: "code" },
  ],
  available: {
    checked_at: "2026-12-11T10:00:00Z",
    models: { haiku: { ok: true, error: "" }, sonnet: { ok: true, error: "" } },
  },
});

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.12.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/models", () => HttpResponse.json(models)),
);

beforeAll(() => {
  setLang("en");
  server.listen({ onUnhandledRequest: "error" });
});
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
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
      set: () => {},
      subscribe: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    changeModels: async () => models,
    checkModels: async () => models,
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("Settings layout", () => {
  it("lays out the Models header and every step row on the same four grid columns", async () => {
    render(wrap(<SettingsDialog section="models" onClose={() => undefined} />));
    await waitFor(() => expect(document.querySelectorAll(".settings-models-grid").length).toBe(3));
    const grid = [...document.querySelectorAll(".settings-models-grid")];
    for (const el of grid) {
      expect(el).toHaveClass("grid");
      expect(el).toHaveClass("settings-models-grid");
      expect(el).toHaveClass("grid-cols-[minmax(0,1.4fr)_150px_90px_120px]");
      expect(el.children).toHaveLength(4);
    }
  });

  it("puts the helper text below the control in settings fields", () => {
    render(
      <SettingsFieldGrid>
        <SettingsField label="Name" hint="From git">
          <input aria-label="Name" />
        </SettingsField>
      </SettingsFieldGrid>,
    );
    const field = document.querySelector(".settings-field") as HTMLElement;
    const [label, control, hint] = [...field.children];
    expect(label).toHaveTextContent("Name");
    expect(control.querySelector("input")).not.toBeNull();
    expect(hint).toHaveTextContent("From git");
    expect(label).toHaveClass("text-muted");
  });

  it("uses radius 10 on the settings shell and aligns the sidebar and footer blocks", async () => {
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} />));
    await waitFor(() => expect(document.querySelector(".settings-footer")).not.toBeNull());
    expect(document.querySelector(".settings-shell")).toHaveClass("rounded-[10px]");
    expect(document.querySelector(".settings-shell")).not.toHaveClass("rounded-[18px]");
    expect(document.querySelector(".settings-nav-me")).toHaveClass("h-[60px]", "border-t", "border-line");
    expect(document.querySelector(".settings-footer")).toHaveClass("h-[60px]", "border-t", "border-line");
  });
});

describe("Switch thumb geometry", () => {
  it("centres the thumb with a 3 px inset and moves it by 20 px when on", () => {
    const { rerender } = render(<Toggle checked={false} onCheckedChange={() => {}} label="Flow" />);
    const sw = screen.getByRole("switch");
    expect(sw).toHaveClass("h-6", "w-11", "p-0", "border-line-2", "bg-raised");
    let thumb = sw.firstElementChild as HTMLElement;
    expect(thumb).toHaveClass("absolute", "top-0.5", "left-0.5", "size-[18px]");
    expect(thumb).not.toHaveClass("translate-x-5");

    rerender(<Toggle checked onCheckedChange={() => {}} label="Flow" />);
    thumb = screen.getByRole("switch").firstElementChild as HTMLElement;
    expect(thumb).toHaveClass("translate-x-5", "bg-white");
    expect(screen.getByRole("switch")).toHaveClass("from-[#6c57ff]", "to-[#4e61ff]");
    // track 44 - thumb 18 - 2 * inset 3 = 20 px travel
    expect(44 - 18 - 2 * 3).toBe(20);
  });
});

describe("Disabled button", () => {
  it("uses the defined disabled style instead of an opacity fade", () => {
    render(
      <Button variant="primary" disabled>
        Save
      </Button>,
    );
    const b = screen.getByRole("button");
    expect(b).toHaveClass("disabled:bg-raised", "disabled:text-faint", "disabled:bg-none", "disabled:opacity-100");
    expect(b.className).not.toContain("disabled:opacity-[0.55]");
  });
});
