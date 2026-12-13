import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Project } from "../../../domain/project.ts";
import { firstTimeRate, removable, type SprintNumbers, type SprintReport } from "../../../domain/sprint.ts";
import {
  currentSprint,
  filterCounts,
  filterSprints,
  sprintDateRangeShort,
  sprintDayLabel,
  sprintStatusChip,
  waitingCardHint,
  type SprintFilter,
} from "../../../domain/sprints-page.ts";
import { sprintReportQueryOptions } from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { ActionBar } from "../../../shared/ui/ds/action-bar.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { money, t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";
import { RemoveSprintDialog, SprintDialog } from "./SprintDialogs.tsx";

type Open =
  { kind: "new" } | { kind: "edit"; sprint: SprintNumbers } | { kind: "remove"; sprint: SprintNumbers } | null;

export function SprintsListPage({ project }: { project: Project }) {
  const pid = project.id;
  const studio = useStudio();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<SprintFilter>("all");
  const [open, setOpen] = useState<Open>(null);
  const q = useQuery({ ...sprintReportQueryOptions(studio.api, pid) });

  const done = (r: SprintReport) => {
    qc.setQueryData(queryKeys.sprintReport(pid), r);
    setOpen(null);
  };

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className="sprints-stack">
        <EmptyState icon="alert" title={tr("Não foi possível carregar as sprints")} text={msg}>
          <Button variant="primary" size={36} onClick={() => void q.refetch()}>
            {tr("Tentar de novo")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className="sprints-stack sprints-stack--loading">
        <Skeleton className="h-10 w-[320px] rounded-lg" />
        <MotionHeroSkeleton />
        <Skeleton className="h-[220px] rounded-2xl" />
      </div>
    );
  }

  const report = q.data;
  if (!report) return null;

  if (!report.sprints.length) {
    return (
      <div className="sprints-stack">
        <PageHead title={tr("Sprints")} sub={tr("Os ciclos do time: todo card nasce numa sprint.")} />
        <EmptyState
          icon="flag"
          title={tr("Nenhuma sprint ainda")}
          text={tr("Crie a primeira para começar a criar cards. Ela começa hoje e conta só os dias úteis.")}
        >
          <Button variant="primary" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
            {tr("Nova sprint")}
          </Button>
        </EmptyState>
        {open?.kind === "new" && (
          <SprintDialog pid={pid} report={report} onClose={() => setOpen(null)} onSaved={done} />
        )}
      </div>
    );
  }

  const counts = filterCounts(report);
  const shown = filterSprints(report, filter);
  const cur = currentSprint(report);

  return (
    <div className="sprints-stack">
      <PageHead
        title={tr("Sprints")}
        sub={tr(
          "Globais: valem para todos os projetos desta máquina. Todo card nasce numa sprint; uma sprint sem cards pode ser removida.",
        )}
      >
        <SegGroup
          label={tr("Quais sprints")}
          value={filter}
          onChange={setFilter}
          items={[
            { k: "all", label: tr("Todas"), count: counts.all },
            { k: "open", label: tr("Abertas"), count: counts.open },
            { k: "closed", label: tr("Encerradas"), count: counts.closed },
          ]}
        />
        <Button variant="primary" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
          {tr("Nova sprint")}
        </Button>
      </PageHead>

      {!cur && (
        <ActionBar
          tone="you"
          icon="calendar"
          message={tr("Nenhuma sprint cobre hoje")}
          sub={tr("Novos cards precisam de uma. Crie a próxima em Nova sprint.")}
        >
          <Button variant="you" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
            {tr("Criar a próxima")}
          </Button>
        </ActionBar>
      )}

      {cur && <CurrentHero pid={pid} sprint={cur} today={report.today} />}

      <DataTable>
        <DataTableHead
          className="sprints-table-head"
          columns={[
            tr("Sprint"),
            <span key="dates" className="sprints-col-hide-narrow">
              {tr("Datas")}
            </span>,
            tr("Projetos"),
            <span key="cards" className="text-right">
              {tr("Cards")}
            </span>,
            <span key="ship" className="sprints-col-hide-narrow text-right">
              {tr("Entregues")}
            </span>,
            <span key="ft" className="sprints-col-hide-narrow text-right">
              {tr("De primeira")}
            </span>,
            <span key="cost" className="sprints-col-hide-narrow text-right">
              {tr("Custo")}
            </span>,
            tr("Situação"),
            "",
          ]}
        />
        {shown.length === 0 ? (
          <MotionEmptyFilter />
        ) : (
          shown.map((s) => (
            <SprintRow
              key={s.id}
              pid={pid}
              sprint={s}
              today={report.today}
              onEdit={() => setOpen({ kind: "edit", sprint: s })}
              onRemove={() => setOpen({ kind: "remove", sprint: s })}
            />
          ))
        )}
      </DataTable>

      {open?.kind === "new" && <SprintDialog pid={pid} report={report} onClose={() => setOpen(null)} onSaved={done} />}
      {open?.kind === "edit" && (
        <SprintDialog pid={pid} report={report} sprint={open.sprint} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.kind === "remove" && (
        <RemoveSprintDialog pid={pid} sprint={open.sprint} onClose={() => setOpen(null)} onDone={done} />
      )}
    </div>
  );
}

function CurrentHero({ pid, sprint }: { pid: string; sprint: SprintNumbers; today: string }) {
  const waitHint = waitingCardHint(sprint);
  const title = sprint.state === "current" ? tr("{name} · de hoje", { name: sprint.name }) : sprint.name;
  return (
    <div className="sprints-hero-grid">
      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <header className="flex min-h-[52px] items-center gap-2.5 border-b border-line px-4 py-3">
          <span className="grid size-9 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
            <DsIcon name="flag" size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-text">{title}</div>
            <div className="text-xs text-faint">
              {sprintDateRangeShort(sprint)} · {sprintDayLabel(sprint)}
              {sprint.goal ? ` · ${sprint.goal}` : ""}
            </div>
          </div>
          <Button variant="neutral" size={36} iconRight="chev" onClick={() => navigate(href.sprints(pid, sprint.id))}>
            {tr("Abrir")}
          </Button>
        </header>
        <div className="p-4">
          <BurndownChart sprint={sprint} height={150} />
        </div>
      </section>
      <div className="sprints-kpi-grid">
        <KpiCard
          label={tr("Cards na sprint")}
          value={String(sprint.cards)}
          sub={tr("{n} entregue(s)", { n: sprint.shipped })}
          tone="neutral"
          icon="card"
        />
        <KpiCard
          label={tr("Esperam você")}
          value={String(sprint.waiting)}
          sub={waitHint ?? tr("nada pendente")}
          tone={sprint.waiting ? "you" : "neutral"}
          icon="hand"
        />
        <KpiCard
          label={tr("Agentes trabalhando")}
          value={String(sprint.agents)}
          sub={sprint.agents ? tr("cards em execução") : tr("nenhum")}
          tone={sprint.agents ? "agent" : "neutral"}
          icon="bot"
        />
        <KpiCard
          label={tr("Custo de IA")}
          value={money(sprint.cost)}
          sub={tr("na sprint")}
          tone="neutral"
          icon="coin"
        />
      </div>
    </div>
  );
}

function SprintRow({
  pid,
  sprint: s,
  today,
  onEdit,
  onRemove,
}: {
  pid: string;
  sprint: SprintNumbers;
  today: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const chip = sprintStatusChip(s, today);
  const canRemove = removable(s);
  return (
    <DataTableRow className="sprints-table-row" onClick={() => navigate(href.sprints(pid, s.id))}>
      <b className="truncate font-semibold">{s.name}</b>
      <span className="sprints-col-hide-narrow text-[13px] text-muted">{sprintDateRangeShort(s)}</span>
      <span className="flex min-w-0 gap-1.5 overflow-hidden">
        {s.projects?.length ? (
          s.projects.map((p) => (
            <span
              key={p.id}
              className="inline-flex max-w-full items-center gap-1 truncate rounded-md border border-line bg-raised px-2 py-0.5 text-xs text-text-2"
            >
              <DsIcon name="folder" size={12} />
              {p.name} {p.cards}
            </span>
          ))
        ) : (
          <span className="text-[13px] text-faint">{tr("nenhum ainda")}</span>
        )}
      </span>
      <span className="text-right text-[13px] tabular-nums">{s.cards}</span>
      <span className="sprints-col-hide-narrow text-right text-[13px] tabular-nums">
        {s.shipped}/{s.cards || "—"}
      </span>
      <span className="sprints-col-hide-narrow text-right text-[13px]">{firstTimeRate(s)}</span>
      <span className="sprints-col-hide-narrow text-right text-[13px]">{s.cost ? money(s.cost) : "—"}</span>
      <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
      <span
        className="flex justify-end gap-0.5"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <IconButton size={36} icon="edit" label={tr("Editar {name}", { name: s.name })} onClick={onEdit} />
        <IconButton
          size={36}
          icon="trash"
          className="text-bad-ink"
          disabled={!canRemove}
          label={tr("Remover {name}", { name: s.name })}
          title={canRemove ? tr("Remover") : tr("Tem {n} card(s): mova-os para outra sprint antes", { n: s.cards })}
          onClick={onRemove}
        />
      </span>
    </DataTableRow>
  );
}

function MotionHeroSkeleton() {
  return (
    <div className="sprints-hero-grid">
      <Skeleton className="h-[220px] rounded-2xl" />
      <Skeleton className="h-[220px] rounded-2xl" />
    </div>
  );
}

function MotionEmptyFilter() {
  return <div className="px-4 py-6 text-sm text-faint">{tr("Nenhuma sprint neste filtro.")}</div>;
}
