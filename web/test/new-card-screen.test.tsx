/** @vitest-environment jsdom */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { NewCardDialog } from "../src/ui/pages/new-card/NewCardDialog.tsx";
import { StudioProvider } from "../src/ui/context.tsx";
import type { Studio } from "../src/application/studio.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { setLang } from "../src/ui/i18n/index.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import { cardSummary } from "../src/infrastructure/schemas.ts";

vi.mock("../src/ui/router/navigation.tsx", () => ({
  navigate: vi.fn(),
  href: { card: (pid: string, id: string) => `/p/${pid}/c/${id}`, home: (pid: string) => `/p/${pid}` },
}));

const sprints = {
  current: "S1",
  next: { id: "S2", start: "2026-12-15", days: 10 },
  sprints: [
    {
      id: "S1",
      name: "Sprint 1",
      start: "2026-12-01",
      end: "2026-12-14",
      workingDays: 10,
      day: 5,
      state: "current" as const,
      cards: ["1"],
      goal: "",
      off: [],
    },
  ],
};

const board = [
  cardSummary.parse({
    id: "31",
    title: "Existente",
    type: "feature",
    situation: "ready",
    phase: "specify",
    facts: NO_FACTS,
  }),
];

let createFails = false;

const server = setupServer(
  http.get("http://test/api/projects/demo/sprints", () => HttpResponse.json(sprints)),
  http.get("http://test/api/projects/demo/cards", () => HttpResponse.json(board)),
  http.get("http://test/api/projects/demo/tracker", ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";
    return HttpResponse.json({
      tracker: "none",
      items: q ? [{ id: "212", key: "ORCH-212", title: "Pix dinâmico", type: "feature" }] : [],
    });
  }),
  http.post("http://test/api/projects/demo/cards", async ({ request }) => {
    if (createFails) return HttpResponse.json({ error: "falha" }, { status: 500 });
    const body = (await request.json()) as { id: string; title: string };
    return HttpResponse.json(
      cardSummary.parse({
        id: body.id,
        title: body.title,
        type: "feature",
        situation: "ready",
        phase: "specify",
        facts: NO_FACTS,
      }),
    );
  }),
);

function makeStudio(): Studio {
  const queryClient = createStudioQueryClient();
  const api = new HttpStudioApi("tok", "http://test");
  return {
    api,
    queryClient,
    toast: vi.fn(),
    watch: vi.fn(),
    loadBoard: vi.fn(),
  } as unknown as Studio;
}

function wrap(ui: ReactNode, studio: Studio) {
  return (
    <QueryClientProvider client={studio.queryClient}>
      <StudioProvider studio={studio}>{ui}</StudioProvider>
    </QueryClientProvider>
  );
}

describe("NewCardDialog", () => {
  beforeAll(() => {
    server.listen();
    setLang("pt");
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (k === "orch-studio-start-on-create" ? "on" : null),
      setItem: vi.fn(),
    } as Storage);
  });
  afterEach(() => {
    cleanup();
    createFails = false;
    server.resetHandlers();
  });
  afterAll(() => server.close());

  it("valida título vazio", async () => {
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />, studio));
    fireEvent.click(screen.getByRole("button", { name: /Criar e começar/i }));
    expect(await screen.findByText("Informe um título")).toBeTruthy();
  });

  it("mostra bloqueio com ação Analisar", () => {
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" blocked="Analise o projeto antes" onClose={() => {}} />, studio));
    expect(screen.getByText(/Analise o projeto antes/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Criar e começar/i })).toBeDisabled();
  });

  it("lista resultados do tracker", async () => {
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />, studio));
    fireEvent.click(screen.getByRole("radio", { name: /Do tracker/i }));
    const input = await screen.findByPlaceholderText(/Buscar ou filtrar/i);
    fireEvent.change(input, { target: { value: "pix" } });
    expect(await screen.findByText("Pix dinâmico", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("exibe erro ao criar", async () => {
    createFails = true;
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />, studio));
    await waitFor(() => expect(screen.getByRole("combobox")).toBeTruthy());
    fireEvent.change(screen.getByPlaceholderText(/O que muda/i), { target: { value: "Novo Pix" } });
    fireEvent.click(screen.getByRole("button", { name: /Criar e começar/i }));
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent(/falha|Não deu para criar/i);
  });

  it("mostra sucesso ao criar", async () => {
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />, studio));
    await waitFor(() => expect(screen.getByRole("combobox")).toBeTruthy());
    fireEvent.change(screen.getByPlaceholderText(/O que muda/i), { target: { value: "Novo Pix" } });
    fireEvent.click(screen.getByRole("button", { name: /Criar e começar/i }));
    expect(await screen.findByText(/Card criado/i, {}, { timeout: 3000 })).toBeTruthy();
  });

  it("mostra severidade em bug", () => {
    const studio = makeStudio();
    render(wrap(<NewCardDialog pid="demo" onClose={() => {}} />, studio));
    fireEvent.click(screen.getByRole("radio", { name: /^bug$/i }));
    expect(screen.getByText("Severidade")).toBeTruthy();
  });
});
