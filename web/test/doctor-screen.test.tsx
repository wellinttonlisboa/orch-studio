/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { DoctorPage, HealthDialog } from "../src/ui/pages/doctor/index.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { health as healthSchema } from "../src/infrastructure/schemas.ts";
import type { Project } from "../src/domain/project.ts";
import { doctorHeadline } from "../src/domain/doctor-page.ts";
import { setLang } from "../src/ui/i18n/index.ts";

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

const baseCheck = {
  ok: true,
  required: true,
  detail: "ok",
  fix: "",
  how: "manual" as const,
  fixed: "",
};

const healthStopped = healthSchema.parse({
  ok: false,
  reasons: ["pending"],
  checked: "2026-12-13T10:00:00",
  version: "2.12.0",
  pending: [
    {
      key: "files",
      name: "Orch Studio files",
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
    { key: "python", name: "Python", scope: "machine", ...baseCheck, detail: "3.15.2" },
    {
      key: "files",
      name: "Orch Studio files",
      ok: false,
      required: true,
      detail: "skills/triage 1.8.1",
      fix: "orch init --update-files",
      how: "auto",
      fixed: "",
      scope: "repo",
    },
  ],
  sprint: { id: "", name: "", start: "", end: "", days: 0 },
});

const healthContext = healthSchema.parse({
  ok: true,
  reasons: [],
  checked: "2026-12-13T10:00:00",
  version: "2.12.0",
  pending: [],
  warnings: [],
  checks: [
    {
      key: "context",
      name: "Contexto do projeto",
      ok: false,
      required: false,
      detail: "AGENTS.md sem arquitetura",
      fix: "",
      how: "manual",
      fixed: "",
      scope: "repo",
    },
  ],
  sprint: { id: "", name: "", start: "", end: "", days: 0 },
});

const healthNever = healthSchema.parse({
  ok: false,
  reasons: ["never"],
  checked: "",
  version: "2.12.0",
  pending: [],
  warnings: [],
  checks: [],
  sprint: { id: "", name: "", start: "", end: "", days: 0 },
});

const healthWarnings = healthSchema.parse({
  ok: true,
  reasons: [],
  checked: "2026-12-13T10:00:00",
  version: "2.12.0",
  pending: [],
  warnings: [
    {
      key: "sprint",
      name: "Sprint de hoje",
      ok: false,
      required: false,
      detail: "nenhuma sprint cobre hoje",
      fix: "orch sprint add",
      how: "partial",
      fixed: "",
      scope: "repo",
    },
  ],
  checks: [
    { key: "python", name: "Python", scope: "machine", ...baseCheck },
    {
      key: "sprint",
      name: "Sprint de hoje",
      ok: false,
      required: false,
      detail: "nenhuma sprint cobre hoje",
      fix: "orch sprint add",
      how: "partial",
      fixed: "",
      scope: "repo",
    },
  ],
  sprint: { id: "2", name: "Sprint 2", start: "2026-12-15", end: "2026-12-29", days: 10 },
});

const healthOk = healthSchema.parse({
  ok: true,
  reasons: [],
  checked: "2026-12-13T10:00:00",
  version: "2.12.0",
  pending: [],
  warnings: [],
  checks: [{ key: "python", name: "Python", scope: "machine", ...baseCheck }],
  sprint: { id: "", name: "", start: "", end: "", days: 0 },
});

let healthMode: "stopped" | "context" | "never" | "warnings" | "ok" | "loading" | "error" = "stopped";

const server = setupServer(
  http.get("/api/projects/demo/health", () => {
    if (healthMode === "loading") return new Promise(() => {});
    if (healthMode === "error") return HttpResponse.error();
    const body =
      healthMode === "context"
        ? healthContext
        : healthMode === "never"
          ? healthNever
          : healthMode === "warnings"
            ? healthWarnings
            : healthMode === "ok"
              ? healthOk
              : healthStopped;
    return HttpResponse.json(body);
  }),
);

function wrap(ui: ReactNode, busy: string | null = null) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const studio = {
    api,
    queryClient,
    store: {
      get: () => ({ busy, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: (cb: () => void) => {
        cb();
        return () => {};
      },
    },
    toast: vi.fn(),
    checkHealth: vi.fn(),
    watch: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

beforeAll(() => {
  setLang("pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  healthMode = "stopped";
});
afterAll(() => server.close());

describe("doctor domain", () => {
  it("headline for pending required files", () => {
    const h = doctorHeadline(healthStopped);
    expect(h.title).toBe("ui.orch.is.stopped.in.this.project");
    expect(h.tone).toBe("bad");
  });
});

describe("DoctorPage UI", () => {
  it("shows mandatory pending state with files check", async () => {
    healthMode = "stopped";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/parado neste projeto/i)).toBeTruthy());
    expect(screen.getByText(/Arquivos do Orch Studio/i)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Resolver/ }).length).toBeGreaterThan(0);
  });

  it("shows missing context state", async () => {
    healthMode = "context";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/Falta o contexto/i)).toBeTruthy());
    expect(screen.getByRole("button", { name: /Analisar o projeto/i })).toBeTruthy();
  });

  it("shows first verification empty state", async () => {
    healthMode = "never";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/ainda não foi verificada/i)).toBeTruthy());
    expect(screen.getByText(/Nenhuma verificação ainda/i)).toBeTruthy();
  });

  it("shows ok with warnings", async () => {
    healthMode = "warnings";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/avisos/i)).toBeTruthy());
    expect(screen.getByText(/Sprint de hoje/i)).toBeTruthy();
  });

  it("shows all ok", async () => {
    healthMode = "ok";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/Tudo em dia/i)).toBeTruthy());
  });

  it("shows loading skeleton", () => {
    healthMode = "loading";
    const { container } = render(wrap(<DoctorPage project={project} />));
    expect(container.querySelector(".doctor-stack--loading")).toBeTruthy();
  });

  it("shows connection error", async () => {
    healthMode = "error";
    render(wrap(<DoctorPage project={project} />));
    await waitFor(() => expect(screen.getByText(/Servidor não responde/i)).toBeTruthy());
  });

  it("shows verifying state while health-check runs", async () => {
    healthMode = "stopped";
    render(wrap(<DoctorPage project={project} />, "health-check"));
    await waitFor(() => expect(screen.getByText(/Verificando a máquina/i)).toBeTruthy());
    expect(screen.getAllByText(/^verificando$/i).length).toBeGreaterThan(0);
  });
});

describe("HealthDialog", () => {
  it("renders dialog with checks table", () => {
    render(wrap(<HealthDialog project={project} health={healthWarnings} onClose={() => undefined} />));
    expect(screen.getByRole("dialog", { name: /Saúde de orch-demo/i })).toBeTruthy();
    expect(screen.getByText(/avisos/i)).toBeTruthy();
  });
});
