import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Studio } from "../src/application/ports.ts";
import { NO_FACTS } from "../src/domain/card.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { NewCardDialog } from "../src/ui/pages/new-card/NewCardDialog.tsx";
import { Skeleton } from "../src/shared/ui/ds/skeleton.tsx";

const sprints = {
  current: "1",
  next: { id: "2", start: "2026-12-15", days: 10 },
  sprints: [
    {
      id: "1",
      name: "Sprint 1",
      start: "2026-12-01",
      end: "2026-12-14",
      workingDays: 11,
      day: 10,
      state: "current" as const,
      cards: ["31"],
      goal: "Pix in production",
      off: [],
    },
    {
      id: "2",
      name: "Sprint 2",
      start: "2026-12-15",
      end: "2026-12-29",
      workingDays: 10,
      day: 0,
      state: "planned" as const,
      cards: [],
      goal: "",
      off: [],
    },
  ],
};

const board = [
  {
    id: "31",
    dir: "specs/31",
    title: "Add two numbers",
    type: "feature" as const,
    size: "small" as const,
    stage: "specify",
    phase: "specify" as const,
    phaseIndex: 0,
    situation: "you" as const,
    gate: null,
    blocked: null,
    blockedDetail: null,
    cost: 0,
    tokens: { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 },
    runningBy: null,
    updatedAt: new Date().toISOString(),
    facts: { ...NO_FACTS, createdBy: "dev@test" },
    live: null,
  },
];

type Mode = "escrever" | "bug" | "tracker" | "bloqueado" | "erro" | "enviando" | "sucesso";

function mockStudio(mode: Mode): Studio {
  const queryClient = createStudioQueryClient();
  const createFail = mode === "erro";
  const api = {
    sprints: async () => sprints,
    board: async () => board,
    trackerSearch: async (_pid: string, q: string) => ({
      tracker: "none",
      items: q
        ? [
            { id: "212", key: "ORCH-212", title: "Pagamento por Pix com QR dinâmico", type: "feature" as const },
            { id: "219", key: "ORCH-219", title: "Pix: estorno parcial", type: "feature" as const },
            { id: "224", key: "ORCH-224", title: "Pix QR does not open on iOS", type: "bug" as const },
          ]
        : [],
    }),
    createCard: async () => {
      if (mode === "enviando") {
        await new Promise((r) => setTimeout(r, 120_000));
      }
      if (createFail) throw new Error("orch serve did not respond");
      if (mode === "sucesso") {
        await new Promise((r) => setTimeout(r, 400));
      }
      return { id: "35", title: "Novo", type: "feature", situation: "ready" };
    },
    analyzeProject: async () => ({
      prepared: false,
      claude: true,
      empty: [],
      needed: true,
      agent: false,
      running: true,
      log: "",
    }),
  };
  return {
    api: api as Studio["api"],
    queryClient,
    toast: () => {},
    watch: () => () => {},
    loadBoard: async () => {},
  } as Studio;
}

function Preview({ mode }: { mode: Mode }) {
  const studio = mockStudio(mode);
  const blocked =
    mode === "bloqueado" ? "Analyze the project first: without context, cards and sessions cannot start." : null;
  return (
    <QueryClientProvider client={studio.queryClient}>
      <StudioProvider studio={studio}>
        <div className="relative min-h-[720px] bg-bg p-6">
          <div className="mb-4 flex flex-col gap-2 opacity-40">
            <Skeleton className="h-10 w-72" />
            <div className="grid grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((k) => (
                <Skeleton key={k} className="h-[108px] rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-[280px] rounded-2xl" />
          </div>
          <NewCardDialog pid="demo" sprint="1" blocked={blocked} onClose={() => {}} />
        </div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

function Shell({ mode, label }: { mode: Mode; label: string }) {
  return (
    <div>
      <p className="mb-3 text-sm text-muted">{label}</p>
      <Preview mode={mode} />
    </div>
  );
}

export const Escrever: Story = () => <Shell mode="escrever" label="Escrever o card" />;
export const Bug: Story = () => <Shell mode="bug" label="Bug com severidade" />;
export const Tracker: Story = () => <Shell mode="tracker" label="Buscar no tracker" />;
export const Bloqueado: Story = () => <Shell mode="bloqueado" label="Projeto sem contexto" />;
export const Erro: Story = () => <Shell mode="erro" label="Create error (click Create and start)" />;
export const Enviando: Story = () => <AutoSubmitShell mode="enviando" label="Enviando" title="Pagamento por Pix" />;
export const Sucesso: Story = () => <AutoSubmitShell mode="sucesso" label="Sucesso" title="Pagamento por Pix" />;

function AutoSubmitShell({ mode, label, title }: { mode: Mode; label: string; title: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    const id = window.setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>("input[placeholder]");
      if (input && title) {
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
        nativeInputValueSetter?.call(input, title);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      document.querySelector<HTMLButtonElement>('[data-testid="new-card-submit"]')?.click();
      done.current = true;
    }, 1400);
    return () => window.clearTimeout(id);
  }, [title]);
  return <Shell mode={mode} label={label} />;
}

export const Galeria: Story = () => {
  const [mode, setMode] = useState<Mode>("escrever");
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["escrever", "Escrever"],
            ["bug", "Bug"],
            ["tracker", "Tracker"],
            ["bloqueado", "Bloqueado"],
            ["erro", "Erro"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            className={`rounded-[10px] border px-3 py-1.5 text-sm ${mode === k ? "border-violet bg-raised" : "border-line"}`}
            onClick={() => setMode(k)}
          >
            {l}
          </button>
        ))}
      </div>
      <Preview mode={mode} />
    </div>
  );
};
