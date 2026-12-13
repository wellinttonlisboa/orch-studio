/** @vitest-environment jsdom */
import type { ReactNode } from "react";

vi.mock("../src/ui/router/navigation.tsx", async () => {
  const React = await import("react");
  return {
    Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    navigate: vi.fn(),
    useRoute: () => ({
      name: "card" as const,
      pid: "demo",
      card: "31",
      screen: "specify" as const,
      step: "specify" as const,
    }),
  };
});
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { CardPage } from "../src/ui/pages/card/index.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { NO_FACTS, PHASE_KEYS, type PhaseKey } from "../src/domain/card.ts";
import { cardDetail } from "../src/infrastructure/schemas.ts";
import { setLang } from "../src/ui/i18n/index.ts";

const profile = { owner: "dev@test", name: "Wellintton", email: "dev@test", avatar: "", shortcuts: {} };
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
  ownerName: "Wellintton",
};

const summary = {
  today: "2026-12-13",
  days: [],
  open: 1,
  waiting: 1,
  agents: 0,
  blocked: 0,
  openByDay: [1, 1, 1, 1, 1, 1, 1],
  costByDay: [0, 0, 0, 0, 0, 0, 0],
  cost: 0.02,
  costBefore: 0,
  developers: [
    { user: "dev@test", name: "Wellintton", initials: "WL" },
    { user: "col@test", name: "Colega", initials: "CO" },
  ],
  sprint: { id: "S1", day: 3, workingDays: 10 },
  stack: "Python",
  findingsOpen: 0,
  lastActivityAt: "",
  live: null,
  doctorPending: 0,
};

const gate = {
  name: "feature",
  choice: "approve",
  reason: "",
  command: null,
  waiting: [{ target: "feature", what: "" }],
  openQuestions: ["q1", "q2"],
  proposedVerdict: null,
};

function phases(current: PhaseKey) {
  const idx = PHASE_KEYS.indexOf(current);
  return PHASE_KEYS.map((key) => ({
    key,
    label: key,
    state:
      key === current ? ("current" as const) : PHASE_KEYS.indexOf(key) < idx ? ("done" as const) : ("next" as const),
  }));
}

function detailFixture(over: Record<string, unknown> = {}) {
  const base = {
    id: "31",
    dir: "specs/31",
    title: "Somar dois números",
    owner: "dev@test",
    ownerName: "Wellintton",
    type: "feature",
    size: "medium",
    stage: "specify",
    phase: "specify",
    phaseIndex: 0,
    situation: "you",
    gate,
    blocked: "",
    blockedDetail: "",
    cost: 0.03,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: "",
    updatedAt: new Date().toISOString(),
    facts: {
      ...NO_FACTS,
      sprint: "S1",
      createdBy: "dev@test",
      createdAt: "2026-12-10T18:22:00Z",
      findingsOpen: 0,
      questions: { total: 2, open: 2 },
    },
    live: null,
    phases: phases("specify"),
    documents: [],
    prompts: [],
    criteria: [],
    tasks: [],
    tests: [],
    findings: [],
    questions: [],
    rollout: { items: [], missing: [] },
    workflow: { status: "", message: "", runs: 0, activities: [] },
    timeline: [],
    verdict: "",
    running: false,
    adrs: {},
  };
  return cardDetail.parse({ ...base, ...over });
}

const qualityCard = detailFixture({
  phase: "review",
  stage: "review",
  situation: "you",
  findings: [{ id: "F-1", severity: "high", status: "resolved", task: "TASK-1", kind: "code", text: "ok" }],
  tests: [
    { id: "T-1", criteria: ["C-1"], level: "unit", scenario: "s", automated: true, result: "passed" },
    { id: "T-2", criteria: ["C-1"], level: "integration", scenario: "s2", automated: true, result: "passed" },
  ],
  criteria: [{ id: "C-1", text: "crit" }],
  phases: phases("review"),
});

let cardPayload = detailFixture();
let cardStatus = 200;
const reassignSpy = vi.fn();

const server = setupServer(
  http.get("/api/session", () => HttpResponse.json({ version: "2.13.0", port: 4317, editor: "" })),
  http.get("/api/profile", () => HttpResponse.json(profile)),
  http.get("/api/projects/demo/summary", () => HttpResponse.json(summary)),
  http.get("/api/projects/demo/cards/31", () =>
    cardStatus === 200 ? HttpResponse.json(cardPayload) : new HttpResponse(null, { status: cardStatus }),
  ),
  http.get("/api/projects/demo/cards/31/live", () => HttpResponse.json({ running: false, items: [] })),
  http.post("/api/projects/demo/cards/31/reassign-owner", async ({ request }) => {
    const body = await request.json();
    reassignSpy(body);
    return HttpResponse.json({ ok: true });
  }),
);

beforeAll(() => {
  setLang("pt");
  localStorage.setItem("orch-studio-lang", "pt");
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  cardPayload = detailFixture();
  cardStatus = 200;
  reassignSpy.mockClear();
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
      get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
      subscribe: () => () => {},
    },
    toast: () => {},
    watch: vi.fn(),
    reassignOwner: async (pid: string, card: string, email: string, reason = "") => {
      await api.act(pid, card, "reassign-owner", { email, reason });
      return true;
    },
  } as unknown as Studio;
  return (
    <QueryClientProvider client={queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("card journey page", () => {
  it("mostra skeleton enquanto carrega", async () => {
    setLang("pt");
    server.use(
      http.get("/api/projects/demo/cards/31", async () => {
        await new Promise((r) => setTimeout(r, 400));
        return HttpResponse.json(cardPayload);
      }),
    );
    render(wrap(<CardPage project={project} cardId="31" screen="specify" step="specify" />));
    await waitFor(() => expect(document.querySelector(".card-page--loading")).toBeTruthy());
  });

  it("mostra estado de erro", async () => {
    cardStatus = 500;
    render(wrap(<CardPage project={project} cardId="31" screen={null} step={null} />));
    await waitFor(() => expect(screen.getByText(/Não deu para abrir o card 31/i)).toBeTruthy());
  });

  it("renderiza cabeçalho com tipo, dono e sprint", async () => {
    render(wrap(<CardPage project={project} cardId="31" screen="specify" step="specify" />));
    const mobile = await screen.findByTestId("card-detail-mobile");
    await waitFor(() => expect(within(mobile).getByRole("button", { name: "Somar dois números" })).toBeTruthy());
    expect(within(mobile).getByText(/Sprint S1/)).toBeTruthy();
    expect(within(mobile).getByText("feature")).toBeTruthy();
  });

  it("KPI de achados abertos fica vermelho mesmo com zero", async () => {
    cardPayload = qualityCard;
    render(wrap(<CardPage project={project} cardId="31" screen="quality" step="review" />));
    const mobile = await screen.findByTestId("card-detail-mobile");
    await within(mobile).findByText("Achados abertos");
    expect(document.body.innerHTML).toContain("248, 113, 113");
    expect(within(mobile).getByText("0", { selector: ".text-2xl" })).toBeTruthy();
  });

  it("mobile layout expõe SwipeTabs de visão geral e atividade", async () => {
    render(wrap(<CardPage project={project} cardId="31" screen="specify" step="specify" />));
    const mobile = await screen.findByTestId("card-detail-mobile");
    await waitFor(() => expect(within(mobile).getByRole("tab", { name: /Overview|Visão geral/i })).toBeTruthy());
    expect(within(mobile).getByRole("tab", { name: /Activity|Atividade/i })).toBeTruthy();
    expect(within(mobile).getByRole("tab", { name: /Decisions|Decisões/i })).toBeTruthy();
  });

  it("abre diálogo de devolver e envia motivo", async () => {
    const user = userEvent.setup();
    const act = vi.fn().mockResolvedValue(true);
    const api = new HttpStudioApi("test");
    const studio = {
      api,
      store: {
        get: () => ({ busy: null, locked: 0, live: {}, connected: true, toasts: [] }),
        subscribe: () => () => {},
      },
      watch: vi.fn(),
      reject: act,
      approve: vi.fn(),
      commit: vi.fn(),
      run: vi.fn(),
      cancel: vi.fn(),
      toast: vi.fn(),
    } as unknown as Studio;
    const client = createStudioQueryClient();
    render(
      <QueryClientProvider client={client}>
        <StudioProvider studio={studio}>
          <CardPage project={project} cardId="31" screen="specify" step="specify" />
        </StudioProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText("Devolver")).toBeTruthy());
    await user.click(screen.getAllByText("Devolver")[0]!);
    await user.type(screen.getByLabelText(/Motivo/), "falta detalhe");
    await user.click(screen.getAllByText("Devolver").pop()!);
    await waitFor(() => expect(act).toHaveBeenCalled());
  });

  it("chama reassign-owner pela API", async () => {
    const user = userEvent.setup();
    render(wrap(<CardPage project={project} cardId="31" screen="specify" step="specify" />));
    const mobile = await screen.findByTestId("card-detail-mobile");
    await waitFor(() => expect(within(mobile).getByRole("button", { name: "Somar dois números" })).toBeTruthy());
    await user.click(within(mobile).getByRole("button", { name: "Somar dois números" }));
    await user.click(screen.getByRole("button", { name: "Reatribuir dono" }));
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(reassignSpy).toHaveBeenCalledWith(expect.objectContaining({ email: "dev@test" })));
  });
});
