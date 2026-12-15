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
import { Banner } from "../../../shared/ui/ds/banner.tsx";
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
import { cn } from "../../../shared/lib/cn.ts";
import { grid4ClassName, pageClassName } from "../../../shared/ui/ds/layout.tsx";
import { useStudio } from "../../context.tsx";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";
import { RemoveSprintDialog, SprintDialog } from "./SprintDialogs.tsx";
import { SprintsListMobileLayout } from "./SprintsListMobileLayout.tsx";

type Open =
  { kind: "new" } | { kind: "edit"; sprint: SprintNumbers } | { kind: "remove"; sprint: SprintNumbers } | null;

function sprintsPageClass(extra?: string) {
  return cn(pageClassName("gap-4"), "sprints-stack", extra);
}

export function SprintsListPage({ project }: { project: Project | null }) {
  const pid = project?.id ?? null;
  // Sprints are machine-wide: with no project the API is read from the global endpoints.
  const apiPid = pid;
  const studio = useStudio();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<SprintFilter>("all");
  const [open, setOpen] = useState<Open>(null);
  const q = useQuery({ ...sprintReportQueryOptions(studio.api, apiPid) });

  const done = (r: SprintReport) => {
    qc.setQueryData(queryKeys.sprintReport(apiPid), r);
    setOpen(null);
  };

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className={sprintsPageClass()}>
        <EmptyState icon="alert" title={t("ui.could.not.load.sprints")} text={msg}>
          <Button variant="primary" size={36} onClick={() => void q.refetch()}>
            {t("ui.try.again")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className={sprintsPageClass("sprints-stack--loading")}>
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
      <div className={sprintsPageClass()}>
        <PageHead title={t("ui.sprints")} sub={t("ui.team.cycles.every.card.starts.in")} />
        <EmptyState icon="flag" title={t("ui.no.sprints.yet")} text={t("ui.create.the.first.sprint.to.start")}>
          <Button variant="primary" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
            {t("ui.new.sprint")}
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
    <div className={sprintsPageClass()}>
      <div className="hidden lg:block">
        <PageHead title={t("ui.sprints")} sub={t("ui.global.settings.apply.to.every.project")}>
          <SegGroup
            label={t("ui.which.sprints")}
            value={filter}
            onChange={setFilter}
            items={[
              { k: "all", label: t("ui.all.3"), count: counts.all },
              { k: "open", label: t("ui.open.8"), count: counts.open },
              { k: "closed", label: t("ui.ended.2"), count: counts.closed },
            ]}
          />
          <Button variant="primary" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
            {t("ui.new.sprint")}
          </Button>
        </PageHead>
      </div>

      <div className="lg:hidden">
        <SprintsListMobileLayout
          pid={pid}
          report={report}
          filter={filter}
          setFilter={setFilter}
          cur={cur}
          onNewSprint={() => setOpen({ kind: "new" })}
          onEdit={(sprint) => setOpen({ kind: "edit", sprint })}
          onRemove={(sprint) => setOpen({ kind: "remove", sprint })}
        />
      </div>

      <div className="hidden flex-col gap-4 lg:flex" data-testid="sprints-desktop">
        {!cur && (
          <Banner
            tone="you"
            icon="calendar"
            sub={t("ui.new.cards.need.one.create.the")}
            actions={
              <Button variant="you" size={36} icon="plus" onClick={() => setOpen({ kind: "new" })}>
                {t("ui.create.next")}
              </Button>
            }
          >
            {t("ui.no.sprint.covers.today")}
          </Banner>
        )}

        {cur && <CurrentHero pid={pid} sprint={cur} today={report.today} />}

        <DataTable>
          <DataTableHead
            className="sprints-table-head"
            columns={[
              t("ui.sprint"),
              <span key="dates" className="sprints-col-hide-narrow">
                {t("ui.dates")}
              </span>,
              t("ui.projects"),
              <span key="cards" className="text-right">
                {t("ui.cards")}
              </span>,
              <span key="ship" className="sprints-col-hide-narrow text-right">
                {t("ui.shipped.2")}
              </span>,
              <span key="ft" className="sprints-col-hide-narrow text-right">
                {t("ui.first.time")}
              </span>,
              <span key="cost" className="sprints-col-hide-narrow text-right">
                {t("ui.cost.2")}
              </span>,
              t("ui.status"),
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
      </div>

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

function CurrentHero({ pid, sprint }: { pid: string | null; sprint: SprintNumbers; today: string }) {
  const waitHint = waitingCardHint(sprint);
  const title = sprint.state === "current" ? t("ui.from.today", { name: sprint.name }) : sprint.name;
  return (
    <div className="sprints-current-hero" data-testid="sprints-current-hero">
      <div className={grid4ClassName("gap-2")}>
        <KpiCard
          className="h-auto min-h-0 py-3"
          label={t("ui.cards.in.sprint")}
          value={String(sprint.cards)}
          sub={t("ui.shipped.count", { n: sprint.shipped })}
          tone="neutral"
          icon="card"
        />
        <KpiCard
          className="h-auto min-h-0 py-3"
          label={t("ui.needs.you")}
          value={String(sprint.waiting)}
          sub={waitHint ?? t("ui.nothing.pending")}
          tone={sprint.waiting ? "you" : "neutral"}
          icon="hand"
        />
        <KpiCard
          className="h-auto min-h-0 py-3"
          label={t("ui.agents.working")}
          value={String(sprint.agents)}
          sub={sprint.agents ? t("ui.cards.in.progress") : t("ui.none")}
          tone={sprint.agents ? "agent" : "neutral"}
          icon="bot"
        />
        <KpiCard
          className="h-auto min-h-0 py-3"
          label={t("ui.ai.cost")}
          value={money(sprint.cost)}
          sub={t("ui.in.sprint")}
          tone="neutral"
          icon="coin"
        />
      </div>
      <section className="overflow-hidden rounded-2xl border border-line bg-panel">
        <header className="flex min-h-[52px] items-center gap-2.5 border-b border-line px-4 py-3">
          <span className="grid size-9 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
            <DsIcon name="flag" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-text">{title}</div>
            <div className="text-xs text-faint">
              {sprintDateRangeShort(sprint)} · {sprintDayLabel(sprint)}
              {sprint.goal ? ` · ${sprint.goal}` : ""}
            </div>
          </div>
          <Button variant="neutral" size={36} iconRight="arrow" onClick={() => navigate(href.sprints(pid, sprint.id))}>
            {t("ui.open")}
          </Button>
        </header>
        <div className="px-4 pb-4 pt-2">
          <BurndownChart sprint={sprint} height={220} />
        </div>
      </section>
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
  pid: string | null;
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
              <DsIcon name="folder" size={16} />
              {p.name} {p.cards}
            </span>
          ))
        ) : (
          <span className="text-[13px] text-faint">{t("ui.none.yet")}</span>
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
        <IconButton size={36} icon="edit" label={t("ui.edit.3", { name: s.name })} onClick={onEdit} />
        <IconButton
          size={36}
          icon="trash"
          className="text-bad-ink"
          disabled={!canRemove}
          label={t("ui.remove", { name: s.name })}
          title={canRemove ? t("ui.remove.2") : t("ui.has.card.s.move.them.to", { n: s.cards })}
          onClick={onRemove}
        />
      </span>
    </DataTableRow>
  );
}

function MotionHeroSkeleton() {
  return (
    <div className="sprints-current-hero">
      <div className={grid4ClassName("gap-2")}>
        <Skeleton className="h-[92px] rounded-2xl" />
        <Skeleton className="h-[92px] rounded-2xl" />
        <Skeleton className="h-[92px] rounded-2xl" />
        <Skeleton className="h-[92px] rounded-2xl" />
      </div>
      <Skeleton className="h-[300px] rounded-2xl" />
    </div>
  );
}

function MotionEmptyFilter() {
  return <div className="px-4 py-6 text-sm text-faint">{t("ui.no.sprint.in.this.filter")}</div>;
}
