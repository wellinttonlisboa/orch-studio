import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { modelSettings, profile as profileSchema } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { SettingsDialog, type SettingsSection } from "../src/ui/pages/settings/index.ts";
type Mode =
  "perfil" | "interface" | "modelos" | "fluxo" | "carregando" | "erro-salvar" | "validacao" | "salvo" | "tema-claro";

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
  mine: { mode: "custom", fixed: "", changes: 2 },
  steps: [
    {
      skill: "specify",
      part: "Refine",
      auto: "sonnet",
      team: "",
      teamEffective: "sonnet",
      mine: "sonnet",
      effective: "sonnet",
      rule: "mine:specify",
      stats: { sonnet: { runs: 12, cost: 0.02, first: 11, decided: 12 } },
    },
    {
      skill: "plan",
      part: "Plan",
      auto: "opus",
      team: "",
      teamEffective: "opus",
      mine: "",
      effective: "opus",
      rule: "skill:plan",
      stats: { opus: { runs: 4, cost: 0.2, first: 3, decided: 4 } },
    },
  ],
  catalog: [
    { name: "haiku", label: "Haiku", cost: 1, for: "rápido" },
    { name: "sonnet", label: "Sonnet", cost: 2, for: "código" },
    { name: "opus", label: "Opus", cost: 4, for: "raciocínio" },
    { name: "fable", label: "Fable", cost: 4, for: "capaz" },
  ],
  available: {
    checked_at: "2026-12-11T10:00:00Z",
    models: {
      haiku: { ok: true, error: "" },
      sonnet: { ok: true, error: "" },
      opus: { ok: true, error: "" },
      fable: { ok: false, error: "não testado" },
    },
  },
});

function Harness({ mode, section }: { mode: Mode; section: SettingsSection }) {
  useEffect(() => {
    if (mode === "tema-claro") {
      document.documentElement.dataset.theme = "light";
      return () => {
        document.documentElement.dataset.theme = "dark";
      };
    }
    document.documentElement.dataset.theme = "dark";
  }, [mode]);

  const queryClient = createStudioQueryClient();
  queryClient.setQueryData(["orch", "profile", null], profile);
  queryClient.setQueryData(["orch", "models", null], models);
  queryClient.setQueryData(["orch", "session"], { version: "2.12.0", port: 4317, editor: "" });

  const studio = {
    api: {
      profile: async () => profile,
      models: async () => models,
      changeProfile: async () => profile,
      changeModels: async () => models,
      checkModels: async () => models,
      session: async () => ({ version: "2.12.0", port: 4317, editor: "" }),
    },
    queryClient,
    store: {
      get: () => ({ busy: null, locked: 0, live: {}, knowledge: {} }),
      set: () => {},
      sub: () => () => {},
    },
    toast: () => {},
    watch: () => {},
    changeModels: async () => models,
    checkModels: async () => models,
  } as unknown as Studio;

  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <div className="min-h-[700px] bg-bg p-4 color-scheme-dark">
          <SettingsDialog
            section={section}
            onClose={() => undefined}
            loadingPreview={mode === "carregando"}
            saveErrorPreview={
              mode === "erro-salvar"
                ? "Não deu para salvar no git: o repositório tem um merge em andamento."
                : undefined
            }
            validationPreview={mode === "validacao"}
            savedPreview={mode === "salvo"}
          />
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

const story =
  (mode: Mode, section: SettingsSection): Story =>
  () => <Harness mode={mode} section={section} />;

export const Perfil = story("perfil", "profile");
export const Interface = story("interface", "ui");
export const Modelos = story("modelos", "models");
export const Fluxo = story("fluxo", "flow");
export const Carregando = story("carregando", "profile");
export const ErroSalvar = story("erro-salvar", "profile");
export const Validacao = story("validacao", "profile");
export const Salvo = story("salvo", "profile");
export const TemaClaro = story("tema-claro", "ui");
