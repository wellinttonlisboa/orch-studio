import type { Story } from "@ladle/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useMemo, type ReactNode } from "react";
import type { Studio } from "../src/application/studio.ts";
import type { Project } from "../src/domain/project.ts";
import { createStudioQueryClient } from "../src/infrastructure/query/client.ts";
import { HttpStudioApi } from "../src/infrastructure/http.ts";
import { queryKeys } from "../src/infrastructure/query/keys.ts";
import { sprintReport as sprintReportSchema } from "../src/infrastructure/schemas.ts";
import { StudioProvider } from "../src/ui/context.tsx";
import { RemoveSprintDialog } from "../src/ui/pages/sprints/SprintDialogs.tsx";
import { SprintDetailPage } from "../src/ui/pages/sprints/SprintDetailPage.tsx";
import { SprintsListPage } from "../src/ui/pages/sprints/SprintsListPage.tsx";
import { t } from "../src/ui/i18n/index.ts";

type Mode = "lista" | "detalhe" | "vazio" | "sem-hoje" | "carregando" | "erro" | "remover";

const project: Project = {
  id: "demo",
  name: "orch-demo",
  path: "/tmp",
  exists: true,
  initialized: true,
  git: true,
  branch: "main",
  filesOutdated: 0,
  owner: "wlisboa@outlook.com",
  ownerName: "Wellintton Lisboa",
};

function baseReport() {
  return sprintReportSchema.parse({
    today: "2026-12-13",
    current: "1",
    next: { id: "3", start: "2026-12-30", days: 10 },
    sprints: [
      {
        id: "2",
        name: "Sprint 2",
        start: "2026-12-15",
        end: "2026-12-29",
        goal: "",
        off: [],
        closed_at: "",
        workingDays: 10,
        day: 0,
        state: "planned",
        cardIds: [],
        cards: 0,
        shipped: 0,
        waiting: 0,
        agents: 0,
        carried: 0,
        firstTime: 0,
        decided: 0,
        cycleDays: null,
        cost: 0,
        tokens: 0,
        parts: { define: 0, plan: 0, build: 0, deliver: 0 },
        projects: [],
      },
      {
        id: "1",
        name: "Sprint 1",
        start: "2026-11-30",
        end: "2026-12-14",
        goal: "ui.ladle.example.pix.production",
        off: [],
        closed_at: "",
        workingDays: 11,
        day: 10,
        state: "current",
        cardIds: ["31", "32", "33", "34"],
        cards: 4,
        shipped: 1,
        waiting: 2,
        agents: 1,
        carried: 0,
        firstTime: 5,
        decided: 5,
        cycleDays: 2.1,
        cost: 0.14,
        tokens: 4000,
        parts: { define: 1, plan: 1, build: 1, deliver: 0 },
        projects: [
          { id: "demo", name: "orch-demo", cards: 3 },
          { id: "calc", name: "calculator", cards: 1 },
        ],
        burndown: [
          { day: "2026-12-07", ideal: 4, open: 4 },
          { day: "2026-12-13", ideal: 0, open: 3 },
        ],
        developers: [
          { user: "ad", name: "Ana Dev", initials: "AD", cards: 4, shipped: 1, cost: 0.1, decisions: 2 },
          { user: "wl", name: "Wellintton Lisboa", initials: "WL", cards: 0, shipped: 0, cost: 0, decisions: 0 },
        ],
        items: [
          {
            id: "31",
            title: "ui.ladle.example.sum.two.numbers",
            type: "feature",
            situation: "you",
            part: "define",
            phase: "specify",
            gate: "refinamento",
            choice: "",
            openQuestions: 2,
            blocked: "",
            blockedDetail: "",
            owner: "ad",
            ownerName: "Ana Dev",
            initials: "AD",
            createdAt: "2026-12-01",
            doneAt: "",
            from: "",
            cost: 0.02,
            tokens: 100,
            first: 0,
            decided: 0,
            projectId: "demo",
            projectName: "orch-demo",
          },
          {
            id: "34",
            title: "Corrigir arredondamento",
            type: "hotfix",
            situation: "agent",
            part: "define",
            phase: "specify",
            gate: "",
            choice: "",
            openQuestions: 0,
            blocked: "",
            blockedDetail: "",
            owner: "wl",
            ownerName: "WL",
            initials: "WL",
            createdAt: "2026-12-02",
            doneAt: "",
            from: "",
            cost: 0.01,
            tokens: 50,
            first: 0,
            decided: 0,
            projectId: "calc",
            projectName: "calculator",
          },
        ],
      },
    ],
  });
}

function Shell({ mode, children }: { mode: Mode; children: ReactNode }) {
  const api = useMemo(() => new HttpStudioApi(""), []);
  const qc = useMemo(() => createStudioQueryClient(), []);
  const report = baseReport();
  if (mode === "lista" || mode === "detalhe" || mode === "sem-hoje" || mode === "remover") {
    qc.setQueryData(queryKeys.sprintReport("demo"), mode === "sem-hoje" ? { ...report, current: null } : report);
  }
  if (mode === "detalhe") {
    qc.setQueryData(queryKeys.sprintDetail("demo", "1"), { ...report, sprint: report.sprints[1] });
  }
  if (mode === "vazio") {
    qc.setQueryData(
      queryKeys.sprintReport("demo"),
      sprintReportSchema.parse({ today: "2026-12-13", current: null, next: report.next, sprints: [] }),
    );
  }
  if (mode === "carregando") {
    qc.removeQueries({ queryKey: queryKeys.sprintReport("demo") });
  }
  if (mode === "erro") {
    qc.setQueryData(queryKeys.sprintReport("demo"), () => {
      throw new Error(t("ui.server.not.responding"));
    });
  }
  const studio = { api } as unknown as Studio;
  return (
    <QueryClientProvider client={qc}>
      <StudioProvider studio={studio}>
        <div className="p-6">{children}</div>
      </StudioProvider>
    </QueryClientProvider>
  );
}

export const Lista: Story = () => (
  <Shell mode="lista">
    <SprintsListPage project={project} />
  </Shell>
);
export const Detalhe: Story = () => (
  <Shell mode="detalhe">
    <SprintDetailPage project={project} id="1" />
  </Shell>
);
export const Vazio: Story = () => (
  <Shell mode="vazio">
    <SprintsListPage project={project} />
  </Shell>
);
export const SemHoje: Story = () => (
  <Shell mode="sem-hoje">
    <SprintsListPage project={project} />
  </Shell>
);
export const Carregando: Story = () => (
  <Shell mode="carregando">
    <SprintsListPage project={project} />
  </Shell>
);
export const Erro: Story = () => (
  <Shell mode="erro">
    <SprintsListPage project={project} />
  </Shell>
);
export const Remover: Story = () => (
  <Shell mode="remover">
    <SprintsListPage project={project} />
    <RemoveSprintDialog pid="demo" sprint={baseReport().sprints[0]!} onClose={() => {}} onDone={() => {}} />
  </Shell>
);
