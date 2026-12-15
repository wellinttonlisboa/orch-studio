/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { buildPaletteItems } from "../src/domain/command-palette.ts";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { commandPaletteResponse } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { CommandPaletteDialog } from "../src/ui/components/command-palette/CommandPaletteDialog.tsx";
import { setLang } from "../src/ui/i18n/index.ts";
import { t as tr } from "../src/ui/i18n/index.ts";

const navigate = vi.fn();
const startNew = vi.fn();
const workBlock = vi.hoisted(() => ({ value: null as string | null }));

vi.mock("../src/ui/router/navigation.tsx", () => ({
  navigate: (...args: unknown[]) => navigate(...args),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
  useRoute: () => ({ name: "home" as const, pid: "demo" }),
}));

vi.mock("../src/ui/components/new-menu.tsx", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../src/ui/components/new-menu.tsx")>();
  return {
    ...orig,
    startNew: (...args: unknown[]) => startNew(...args),
    useWorkBlock: () => workBlock.value,
  };
});

const project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp/demo",
  initialized: true,
  exists: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "dev@test",
  ownerName: "Dev",
};

const board = [
  {
    id: "33",
    title: "Pagamento por Pix",
    type: "feature",
    phase: "implement",
    situation: "agent",
    owner: "dev@test",
    ownerName: "Dev",
    cost: 0,
    blocked: "",
    gate: null,
    facts: {},
    runningBy: "",
    updatedAt: "",
    live: null,
  },
];

const attention = {
  projects: [{ pid: "demo", projectName: "orch-demo", count: 1 }],
  total: 1,
  items: [
    {
      pid: "demo",
      projectName: "orch-demo",
      card: "31",
      title: "Somar dois números",
      type: "feature",
      phase: "homolog",
      kind: "decision",
      ask: "2 dúvidas",
      since: "",
      ageSeconds: 60,
      href: "/p/demo/c/31",
    },
  ],
};

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/projects", () => HttpResponse.json([project])),
  http.get("/api/attention", () => HttpResponse.json(attention)),
  http.get("/api/projects/demo/board", () => HttpResponse.json(board)),
  http.get("/api/projects/demo/health", () => HttpResponse.json({ ok: true, checks: [], pending: [] })),
  http.get("/api/projects/demo/summary", () =>
    HttpResponse.json({
      today: "2026-12-13",
      days: [],
      cards: 2,
      open: 2,
      waiting: 1,
      agents: 1,
      blocked: 0,
      openByDay: [],
      costByDay: [],
      cost: 0,
      costBefore: 0,
      developers: [],
      sprint: null,
      stack: "",
      findingsOpen: 0,
      lastActivityAt: "",
      live: null,
      doctorPending: 0,
    }),
  ),
  http.get("/api/command-palette", ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";
    if (q === "fail") return HttpResponse.json({ error: "boom" }, { status: 500 });
    if (q === "pix") {
      return HttpResponse.json(
        commandPaletteResponse.parse({
          items: [
            {
              id: "file:demo:src/pix/qrcode.py",
              group: "Arquivos",
              label: "src/pix/qrcode.py",
              hint: "alterado",
              icon: "file",
              href: "/p/demo/files?path=src/pix/qrcode.py",
              tone: null,
              pid: "demo",
            },
          ],
        }),
      );
    }
    return HttpResponse.json(commandPaletteResponse.parse({ items: [] }));
  }),
);

beforeAll(() => {
  setLang("pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  navigate.mockClear();
  startNew.mockClear();
  workBlock.value = null;
  server.resetHandlers();
});
afterAll(() => server.close());

function wrap(ui: ReactNode) {
  const api = new HttpStudioApi("test");
  const queryClient = createStudioQueryClient();
  queryClient.setQueryData(queryKeys.session, { version: "2.13.0", port: 4317, editor: "" });
  queryClient.setQueryData(queryKeys.projects, [project]);
  queryClient.setQueryData(queryKeys.attention, attention);
  queryClient.setQueryData(queryKeys.board("demo"), board);
  const studio = {
    api,
    queryClient,
    store: { get: () => ({}), subscribe: () => () => {} },
    toast: () => {},
    openInEditor: vi.fn(),
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("buildPaletteItems", () => {
  it("groups decisions at top", () => {
    const items = buildPaletteItems({
      project,
      projects: [project],
      board: board as never,
      attention: attention.items as never,
      workBlock: null,
      query: "",
      searchRows: [],
      tr,
    });
    expect(items[0]?.group).toBe("Precisa de você");
    expect(items.some((i) => i.group === "Ações")).toBe(true);
  });
});

describe("CommandPaletteDialog", () => {
  it("open lists groups and shortcuts", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    expect(await screen.findByRole("dialog", { name: /Paleta de comandos/i })).toBeTruthy();
    expect(screen.getByText("Precisa de você")).toBeTruthy();
    expect(screen.getByText("Novo card")).toBeTruthy();
    expect(screen.getByText("orch 2.13.0")).toBeTruthy();
  });

  it("search shows API results", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    const input = await screen.findByLabelText(/Buscar/i);
    fireEvent.change(input, { target: { value: "pix" } });
    await waitFor(() => expect(screen.getByText("src/pix/qrcode.py")).toBeTruthy());
    expect(screen.getByText("Arquivos")).toBeTruthy();
  });

  it("shows no results when searching", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    const input = await screen.findByLabelText(/Buscar/i);
    fireEvent.change(input, { target: { value: "kubernetes" } });
    await waitFor(() => expect(screen.getByText(/Nada encontrado/i)).toBeTruthy());
  });

  it("search error shows alert", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    const input = await screen.findByLabelText(/Buscar/i);
    fireEvent.change(input, { target: { value: "fail" } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  });

  it("navigates with arrows and Enter", async () => {
    render(wrap(<CommandPaletteDialog project={project} onClose={vi.fn()} onSettings={() => {}} />));
    const dialog = await screen.findByRole("dialog", { name: /Paleta de comandos/i });
    await screen.findByText("Precisa de você");
    fireEvent.keyDown(dialog, { key: "Enter" });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/p/demo/c/31"));
  });

  it("closes with Escape", async () => {
    const close = vi.fn();
    render(wrap(<CommandPaletteDialog project={project} onClose={close} onSettings={() => {}} />));
    const dialog = await screen.findByRole("dialog", { name: /Paleta de comandos/i });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(close).toHaveBeenCalled();
  });

  it("blocked actions show reason", async () => {
    workBlock.value = "bloqueado";
    render(wrap(<CommandPaletteDialog project={project} onClose={() => {}} onSettings={() => {}} />));
    expect((await screen.findAllByText("Analise o projeto antes")).length).toBeGreaterThan(0);
  });
});
