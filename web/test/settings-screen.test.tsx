/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

const profile = profileSchema.parse({
  user: "wlisboa@outlook.com",
  name: "Wellintton Lisboa",
  email: "wlisboa@outlook.com",
  login: "wellintton",
  host: "MacBook de Wellintton",
  client: "zsh · iTerm2",
  since: "2026-11-30T12:00:00Z",
  fromGit: true,
  avatar: null,
});

const models = modelSettings.parse({
  team: { mode: "auto", fixed: "" },
  mine: { mode: "custom", fixed: "", changes: 1 },
  steps: [
    {
      skill: "specify",
      part: "Refine",
      auto: "sonnet",
      team: "",
      teamEffective: "sonnet",
      mine: "",
      effective: "sonnet",
      rule: "skill:specify",
      stats: { sonnet: { runs: 10, cost: 0.02, first: 9, decided: 10 } },
    },
  ],
  catalog: [
    { name: "haiku", label: "Haiku", cost: 1, for: "rápido" },
    { name: "sonnet", label: "Sonnet", cost: 2, for: "código" },
    { name: "opus", label: "Opus", cost: 4, for: "raciocínio" },
  ],
  available: {
    checked_at: "2026-12-11T10:00:00Z",
    models: { haiku: { ok: true, error: "" }, sonnet: { ok: true, error: "" }, opus: { ok: true, error: "" } },
  },
});

let modelsFail = false;

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.12.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/models", () => {
    if (modelsFail) return HttpResponse.json({ error: "falhou" }, { status: 500 });
    return HttpResponse.json(models);
  }),
);

beforeAll(() => {
  setLang("pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  modelsFail = false;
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
      subscribe: (listener: () => void) => {
        listener();
        return () => {};
      },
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

describe("Configurações", () => {
  it("mostra Perfil com dados do git", async () => {
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} />));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument());
    expect(screen.getByDisplayValue("Wellintton Lisboa")).toBeInTheDocument();
    expect(screen.getByText(/MacBook de Wellintton/)).toBeInTheDocument();
  });

  it("navega para Interface, Modelos e Fluxo", async () => {
    const user = userEvent.setup();
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} />));
    const nav = screen.getByRole("navigation");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument());
    await user.click(within(nav).getByRole("button", { name: "Interface" }));
    expect(screen.getByRole("heading", { name: "Interface" })).toBeInTheDocument();
    await user.click(within(nav).getByRole("button", { name: /^Modelos$/ }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Modelos" })).toBeInTheDocument());
    await user.click(within(nav).getByRole("button", { name: "Fluxo dos agentes" }));
    expect(screen.getByRole("switch", { name: /Começar o refinamento/ })).toBeInTheDocument();
  });

  it("estado carregando no perfil", () => {
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} loadingPreview />));
    expect(screen.getByRole("dialog", { name: "Configurações" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Perfil" })).not.toBeInTheDocument();
  });

  it("erro ao salvar no git", async () => {
    render(
      wrap(
        <SettingsDialog
          section="profile"
          onClose={() => undefined}
          saveErrorPreview="Não deu para salvar no git: o repositório tem um merge em andamento."
        />,
      ),
    );
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/merge em andamento/));
  });

  it("validação de e-mail", async () => {
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} validationPreview />));
    await waitFor(() => expect(screen.getByText(/e-mail válido/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /Salvar/ })).toBeDisabled();
  });

  it("indicador de salvo", async () => {
    render(wrap(<SettingsDialog section="profile" onClose={() => undefined} savedPreview />));
    await waitFor(() => expect(screen.getByText("Perfil salvo")).toBeInTheDocument());
  });

  it("erro ao carregar modelos", async () => {
    modelsFail = true;
    render(wrap(<SettingsDialog section="models" onClose={() => undefined} />));
    expect(await screen.findByText(/Não deu para carregar os modelos/i)).toBeInTheDocument();
  });
});
