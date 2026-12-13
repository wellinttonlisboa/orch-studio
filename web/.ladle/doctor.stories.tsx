import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import { health as healthSchema } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { DoctorPage, HealthDialog } from "../src/ui/pages/doctor/index.ts";
import type { Project } from "../src/domain/project.ts";

type Mode =
  "parado" | "contexto" | "primeira" | "avisos" | "tudo-ok" | "verificando" | "carregando" | "erro" | "dialogo-avisos";

const project: Project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "wlisboa@outlook.com",
  ownerName: "Wellintton Lisboa",
};

function fixture(mode: Mode) {
  if (mode === "primeira") {
    return healthSchema.parse({
      ok: false,
      reasons: ["never"],
      checked: "",
      version: "2.12.0",
      pending: [],
      warnings: [],
      checks: [],
      sprint: { id: "", name: "", start: "", end: "", days: 0 },
    });
  }
  if (mode === "parado") {
    return healthSchema.parse({
      ok: false,
      reasons: ["pending"],
      checked: "2026-12-13T09:00:00",
      version: "2.12.0",
      pending: [
        {
          key: "files",
          name: "Arquivos do Orch Studio",
          ok: false,
          required: true,
          detail: "skills/triage 1.8.1 no disco; 1.8.2 liberada",
          fix: "orch init --update-files",
          how: "auto",
          fixed: "",
          scope: "repo",
        },
      ],
      warnings: [],
      checks: [
        {
          key: "python",
          name: "Python",
          ok: true,
          required: true,
          detail: "3.15.2",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "machine",
        },
        {
          key: "git",
          name: "git",
          ok: true,
          required: true,
          detail: "2.54.0",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "machine",
        },
        {
          key: "files",
          name: "Arquivos do Orch Studio",
          ok: false,
          required: true,
          detail: "skills/triage 1.8.1 no disco; 1.8.2 liberada",
          fix: "orch init --update-files",
          how: "auto",
          fixed: "",
          scope: "repo",
        },
        {
          key: "contexto",
          name: "Contexto do projeto",
          ok: true,
          required: false,
          detail: "lido há 9 dias",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "repo",
        },
      ],
      sprint: { id: "1", name: "Sprint 1", start: "2026-11-30", end: "2026-12-14", days: 11 },
    });
  }
  if (mode === "contexto") {
    return healthSchema.parse({
      ok: true,
      reasons: [],
      checked: "2026-12-13T09:00:00",
      version: "2.12.0",
      pending: [],
      warnings: [],
      checks: [
        {
          key: "python",
          name: "Python",
          ok: true,
          required: true,
          detail: "3.15.2",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "machine",
        },
        {
          key: "context",
          name: "Contexto do projeto",
          ok: false,
          required: false,
          detail: "AGENTS.md sem arquitetura e convenções",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "repo",
        },
      ],
      sprint: { id: "", name: "", start: "", end: "", days: 0 },
    });
  }
  if (mode === "avisos" || mode === "dialogo-avisos") {
    return healthSchema.parse({
      ok: true,
      reasons: [],
      checked: "2026-12-13T09:00:00",
      version: "2.12.0",
      pending: [],
      warnings: [],
      checks: [
        {
          key: "python",
          name: "Python",
          ok: true,
          required: true,
          detail: "3.15.2",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "machine",
        },
        {
          key: "sprint",
          name: "Sprint de hoje",
          ok: false,
          required: false,
          detail: "nenhuma sprint cobre 12/12",
          fix: "orch sprint add",
          how: "partial",
          fixed: "",
          scope: "repo",
        },
        {
          key: "context",
          name: "Contexto do projeto",
          ok: false,
          required: false,
          detail: "lido há 9 dias",
          fix: "",
          how: "manual",
          fixed: "",
          scope: "repo",
        },
      ],
      sprint: { id: "3", name: "Sprint 3", start: "2026-12-15", end: "2026-12-29", days: 10 },
    });
  }
  return healthSchema.parse({
    ok: true,
    reasons: [],
    checked: "2026-12-13T09:00:00",
    version: "2.12.0",
    pending: [],
    warnings: [],
    checks: [
      {
        key: "python",
        name: "Python",
        ok: true,
        required: true,
        detail: "3.15.2",
        fix: "",
        how: "manual",
        fixed: "",
        scope: "machine",
      },
      {
        key: "git",
        name: "git",
        ok: true,
        required: true,
        detail: "2.54.0",
        fix: "",
        how: "manual",
        fixed: "",
        scope: "machine",
      },
      {
        key: "files",
        name: "Arquivos do Orch Studio",
        ok: true,
        required: true,
        detail: "skills e templates na 2.12.0",
        fix: "",
        how: "auto",
        fixed: "",
        scope: "repo",
      },
    ],
    sprint: { id: "1", name: "Sprint 1", start: "2026-11-30", end: "2026-12-14", days: 11 },
  });
}

function Shell({ mode, children }: { mode: Mode; children: React.ReactNode }) {
  const { queryClient, studio } = useMemo(() => {
    const queryClient = createStudioQueryClient();
    const baseApi = new HttpStudioApi("ladle");
    const api = {
      ...baseApi,
      health(pid: string) {
        if (mode === "erro") return Promise.reject(new Error("fetch failed"));
        if (mode === "carregando") return new Promise(() => {});
        return baseApi.health(pid);
      },
    };
    if (mode !== "carregando" && mode !== "erro") {
      queryClient.setQueryData(queryKeys.health("demo"), fixture(mode));
    }
    const busy = mode === "verificando" ? "health-check" : null;
    const studio = {
      api,
      queryClient,
      store: {
        get: () => ({ busy, locked: 0, live: {}, connected: true, toasts: [] }),
        subscribe: () => () => {},
      },
      toast: () => {},
      checkHealth: async () => {},
      watch: () => {},
    } as unknown as Studio;
    return { queryClient, studio };
  }, [mode]);

  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>
        <div className="p-6 text-text" style={{ background: "#070a16", minHeight: 720 }}>
          {children}
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Parado: Story = () => (
  <Shell mode="parado">
    <DoctorPage project={project} />
  </Shell>
);
export const Contexto: Story = () => (
  <Shell mode="contexto">
    <DoctorPage project={project} />
  </Shell>
);
export const Primeira: Story = () => (
  <Shell mode="primeira">
    <DoctorPage project={project} />
  </Shell>
);
export const Avisos: Story = () => (
  <Shell mode="avisos">
    <DoctorPage project={project} />
  </Shell>
);
export const TudoOk: Story = () => (
  <Shell mode="tudo-ok">
    <DoctorPage project={project} />
  </Shell>
);
export const Verificando: Story = () => (
  <Shell mode="verificando">
    <DoctorPage project={project} />
  </Shell>
);
export const Carregando: Story = () => (
  <Shell mode="carregando">
    <DoctorPage project={project} />
  </Shell>
);
export const Erro: Story = () => (
  <Shell mode="erro">
    <DoctorPage project={project} />
  </Shell>
);
export const DialogoAvisos: Story = () => (
  <Shell mode="dialogo-avisos">
    <HealthDialog project={project} health={fixture("dialogo-avisos")} onClose={() => undefined} />
  </Shell>
);
