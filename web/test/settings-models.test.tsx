/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/shell/viewport.ts", () => ({
  useViewportTier: () => "phone" as const,
}));
import { QueryClientProvider } from "@tanstack/react-query";
import { SettingsDialog } from "../src/ui/pages/settings/index.ts";
import { SettingsMobilePage } from "../src/ui/pages/settings/SettingsMobilePage.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { modelSettings, profile as profileSchema } from "../src/infrastructure/schemas.ts";
import { setLang, t } from "../src/ui/i18n/index.ts";
import { stepRowModel, stepSelectValue } from "../src/domain/models.ts";

const profile = profileSchema.parse({
  user: "dev@example.com",
  name: "Dev",
  email: "dev@example.com",
  login: "dev",
  host: "Machine",
  client: "zsh",
  since: "2026-11-30T12:00:00Z",
  fromGit: true,
  avatar: null,
});

const step = (skill: string, auto = "opus") => ({
  skill,
  part: "Refine",
  auto,
  team: "",
  teamEffective: auto,
  mine: "",
  effective: "sonnet",
  rule: "mine:fixed",
  stats: { sonnet: { runs: 1, cost: 0.01, first: 1, decided: 1 }, opus: { runs: 2, cost: 0.05, first: 1, decided: 2 } },
});

const allSteps = [
  "specify",
  "triage",
  "checklist",
  "plan",
  "test-design",
  "tasks",
  "prompt",
  "analyze",
  "implement",
  "converge",
  "review",
  "test-report",
  "signoff",
  "release",
  "knowledge",
  "retro",
].map((skill) => step(skill));

const modelsFixed = modelSettings.parse({
  team: { mode: "auto", fixed: "" },
  mine: { mode: "fixed", fixed: "sonnet", changes: 1 },
  steps: allSteps,
  catalog: [
    { name: "haiku", label: "Haiku", cost: 1, for: "fast" },
    { name: "sonnet", label: "Sonnet", cost: 2, for: "code" },
    { name: "opus", label: "Opus", cost: 4, for: "hard" },
  ],
  available: {
    checked_at: "2026-12-11T10:00:00Z",
    models: { haiku: { ok: true, error: "" }, sonnet: { ok: true, error: "" }, opus: { ok: true, error: "" } },
  },
});

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.16.10", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/models", () => HttpResponse.json(modelsFixed)),
);

beforeAll(() => {
  setLang("en");
  server.listen({ onUnhandledRequest: "error" });
});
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
      get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
      set: () => {},
      subscribe: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    changeModels: async () => modelsFixed,
    checkModels: async () => modelsFixed,
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("Settings Models", () => {
  it("uses a scrollable body inside the fixed-height settings shell", async () => {
    render(wrap(<SettingsDialog section="models" onClose={() => undefined} />));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Models" })).toBeInTheDocument());
    const shell = document.querySelector(".settings-shell") as HTMLElement;
    const pane = shell.querySelector(".flex.min-h-0.min-w-0.flex-col") as HTMLElement;
    const body = document.querySelector(".settings-body") as HTMLElement;
    expect(pane).not.toBeNull();
    expect(body).toHaveClass("min-h-0", "overflow-auto", "settings-body--stack");
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 200 });
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 800 });
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
  });

  it("keeps model section children from shrinking so the body can scroll", async () => {
    render(wrap(<SettingsDialog section="models" onClose={() => undefined} />));
    await waitFor(() => expect(document.querySelector(".settings-models-section")).not.toBeNull());
    expect(document.querySelector(".settings-models-section")).toHaveClass("shrink-0");
    expect(document.querySelector(".settings-body--stack")).not.toBeNull();
  });

  it("shows the fixed model on every step row instead of the suggested model", async () => {
    render(wrap(<SettingsDialog section="models" onClose={() => undefined} />));
    const stepSelects = () => screen.getAllByLabelText(/^Model for (?!everything)[a-z][a-z0-9-]*$/);
    await waitFor(() => expect(stepSelects().length).toBe(allSteps.length));
    for (const el of stepSelects()) {
      expect(el).toHaveValue("sonnet");
      expect(el).toBeDisabled();
    }
  });
});

describe("Settings Models on phone", () => {
  it.each([
    { lang: "en" as const, stepHeading: "Models", stepName: "Refinement" },
    { lang: "pt" as const, stepHeading: "Modelos", stepName: "Refinamento" },
    { lang: "es" as const, stepHeading: "Modelos", stepName: "Refinamiento" },
  ])("shows spaced cost and first-time headers in $lang", async ({ lang, stepHeading, stepName }) => {
    setLang(lang);
    render(wrap(<SettingsMobilePage section="models" pid={null} />));
    await waitFor(() => expect(screen.getByRole("heading", { name: stepHeading })).toBeInTheDocument());
    expect(screen.getByText(stepName)).toBeInTheDocument();
    expect(screen.getByText(t("ui.cost.2"))).toHaveClass("settings-models-head-cell--cost");
    const firstHead = document.querySelector(".settings-models-head-cell--first");
    expect(firstHead?.textContent).toContain(t("ui.first.time"));
    const grid = document.querySelector(".settings-models-head.settings-models-grid") as HTMLElement;
    expect(grid.className).toMatch(/minmax\(3rem,3\.25rem\)/);
    expect(grid.className).toMatch(/minmax\(3\.5rem,4rem\)/);
    expect(grid.className).toMatch(/gap-x-2\.5/);
  });
});

describe("step model helpers", () => {
  it("fixed mode uses the layer fixed model; custom and auto keep their rules", () => {
    const s = modelsFixed.steps[0]!;
    expect(stepSelectValue(modelsFixed, "mine", s)).toBe("sonnet");
    expect(stepRowModel(modelsFixed, "mine", s)).toBe("sonnet");

    const custom = modelSettings.parse({
      ...modelsFixed,
      mine: { mode: "custom", fixed: "", changes: 2 },
      steps: [{ ...s, mine: "haiku" }],
    });
    expect(stepSelectValue(custom, "mine", custom.steps[0]!)).toBe("haiku");
    expect(stepRowModel(custom, "mine", custom.steps[0]!)).toBe("haiku");

    const automatic = modelSettings.parse({
      ...modelsFixed,
      mine: { mode: "auto", fixed: "", changes: 0 },
    });
    expect(stepSelectValue(automatic, "mine", automatic.steps[0]!)).toBe("auto");
    expect(stepRowModel(automatic, "mine", automatic.steps[0]!)).toBe("opus");
  });
});
