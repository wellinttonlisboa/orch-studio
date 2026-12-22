import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { blockTitle } from "../../../domain/card.ts";
import type { Project } from "../../../domain/project.ts";
import { editable, firstTimeRate, removable, type SprintReport } from "../../../domain/sprint.ts";
import {
  cardSituationLine,
  partBarSegments,
  partDistribution,
  phaseLabel,
  sprintDateRangeShort,
  sprintDayLabel,
} from "../../../domain/sprints-page.ts";
import { sprintDetailQueryOptions } from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { cn } from "../../../shared/lib/cn.ts";
import { pageClassName } from "../../../shared/ui/ds/layout.tsx";
import { useWorkBlock } from "../../components/new-menu.tsx";
import { useStudio } from "../../context.tsx";
import { ApiError } from "../../../application/ports.ts";
import { resolveApiError } from "../../i18n/resolve-api-message.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";
import { CloseSprintDialog, RemoveSprintDialog, SprintDialog } from "./SprintDialogs.tsx";
import { SprintDetailMobileLayout } from "./SprintDetailMobileLayout.tsx";

type Open = { kind: "edit" } | { kind: "remove" } | { kind: "close" } | null;

export function SprintDetailPage({ project, id }: { project: Project | null; id: string }) {
  const pid = project?.id ?? null;
  // Sprints are machine-wide: with no project the API is read from the global endpoints.
  const apiPid = pid;
  const blocked = useWorkBlock(pid);
  const studio = useStudio();
  const qc = useQueryClient();
  const [open, setOpen] = useState<Open>(null);
  const q = useQuery({ ...sprintDetailQueryOptions(studio.api, apiPid, id) });

  const done = (r: SprintReport) => {
    void qc.invalidateQueries({ queryKey: queryKeys.sprintReport(apiPid) });
    setOpen(null);
    if (!r.sprints.some((x) => x.id === id)) navigate(href.sprints(pid));
    else void q.refetch();
  };

  if (q.isError) {
    const msg =
      q.error instanceof ApiError
        ? resolveApiError(q.error)
        : q.error instanceof Error
          ? q.error.message
          : String(q.error);
    return (
      <div className={cn(pageClassName("gap-4"), "sprints-stack")}>
        <EmptyState icon="alert" title={t("ui.could.not.load.sprint")} text={msg}>
          <Button variant="primary" size={36} onClick={() => void q.refetch()}>
            {t("ui.try.again")}
          </Button>
          <Button variant="neutral" size={36} onClick={() => navigate(href.sprints(pid))}>
            {t("ui.back.to.sprints")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className={cn(pageClassName("gap-4"), "sprints-stack", "sprints-stack--loading")}>
        <Skeleton className="h-10 w-[280px] rounded-lg" />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-[240px] rounded-2xl" />
          <Skeleton className="h-[240px] rounded-2xl" />
        </div>
        <Skeleton className="h-[280px] rounded-2xl" />
      </div>
    );
  }

  const report = q.data;
  const s = report?.sprint;
  if (!report || !s) return null;

  const items = s.items ?? [];
  const openCount = items.filter((c) => c.situation !== "done").length;
  const dist = partDistribution(s);
  const segments = partBarSegments(s);
  const sub = [sprintDateRangeShort(s), sprintDayLabel(s), s.goal ? t("ui.goal.2", { g: s.goal }) : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={cn(pageClassName("gap-4"), "sprints-stack")}>
      <div className="lg:hidden">
        <SprintDetailMobileLayout
          pid={pid}
          project={project}
          sprint={s}
          blocked={blocked}
          onCloseSprint={() => setOpen({ kind: "close" })}
          onEdit={() => setOpen({ kind: "edit" })}
          onRemove={() => setOpen({ kind: "remove" })}
        />
      </div>

      <div className="hidden flex-col gap-4 lg:flex" data-testid="sprints-detail-desktop">
        <PageHead eyebrow={t("ui.sprints.2")} title={s.name} sub={sub}>
          {s.state === "current" && (
            <Button variant="neutral" size={36} icon="flag" onClick={() => setOpen({ kind: "close" })}>
              {t("ui.close.the.sprint")}
            </Button>
          )}
          {editable(s) &&
            pid &&
            (blocked ? (
              <Button variant="primary" size={36} icon="lock" disabled title={blocked}>
                {t("ui.new.card.in.this.sprint")}
              </Button>
            ) : (
              <Button variant="primary" size={36} icon="plus" onClick={() => pid && navigate(href.newCard(pid, s.id))}>
                {t("ui.new.card.in.this.sprint")}
              </Button>
            ))}
        </PageHead>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel
            title={t("ui.open.cards.per.day")}
            icon="pulse"
            sub={t("ui.today.of", { open: openCount, total: s.cards })}
          >
            <BurndownChart sprint={s} height={170} />
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel title={t("ui.where.the.cards.are", { n: s.cards })} icon="layers">
              <div className="mb-3 flex h-3 gap-0.5 overflow-hidden rounded-md">
                {segments.map((seg, i) => (
                  <span key={i} style={{ flex: seg.flex, background: seg.color }} />
                ))}
              </div>
              {dist.map((row) => (
                <div key={row.label} className="grid h-6 grid-cols-[12px_1fr_30px] items-center gap-2 text-[13px]">
                  <span className="size-2 rounded-full" style={{ background: STATUS_TONE[row.tone].dot }} aria-hidden />
                  <span>{row.label}</span>
                  <b className="text-right tabular-nums">{row.count}</b>
                </div>
              ))}
            </Panel>
            {!!s.developers?.length && (
              <Panel title={t("ui.who.is.in.the.sprint")} icon="users">
                {s.developers.map((p) => (
                  <div key={p.user || p.name} className="grid h-[34px] grid-cols-[30px_1fr_auto] items-center gap-2.5">
                    <span className="grid size-7 place-items-center rounded-full border border-line-2 text-xs font-semibold text-text-2">
                      {p.initials}
                    </span>
                    <span className="text-[13.5px]">{p.name}</span>
                    <span className="text-xs text-faint">
                      {[
                        p.cards ? t("ui.cards.2", { n: p.cards }) : "",
                        p.decisions ? t("ui.decided.in", { n: p.decisions }) : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                ))}
              </Panel>
            )}
          </div>
        </div>

        <div className="sprints-kpi-grid sprints-kpi-grid--detail">
          <KpiCard
            label={t("ui.cards")}
            value={String(s.cards)}
            sub={t("ui.shipped.count", { n: s.shipped })}
            tone="neutral"
            icon="card"
          />
          <KpiCard
            label={t("ui.needs.you")}
            value={String(s.waiting)}
            sub={t("ui.pending.decisions")}
            tone={s.waiting ? "you" : "neutral"}
            icon="hand"
          />
          <KpiCard
            label={t("ui.first.time")}
            value={firstTimeRate(s)}
            sub={t("ui.first.time.approvals")}
            tone="neutral"
            icon="sparkle"
          />
          <KpiCard label={t("ui.cost.2")} value={money(s.cost)} sub={t("ui.sum.of.cards")} tone="neutral" icon="coin" />
        </div>

        <DataTable>
          <DataTableHead
            className="sprints-cards-head"
            columns={[
              "#",
              t("ui.card.2"),
              t("ui.project.3"),
              t("ui.type"),
              t("ui.step"),
              t("ui.status"),
              <span key="c" className="text-right">
                {t("ui.cost.2")}
              </span>,
            ]}
          />
          {items.map((c) => {
            const sit = cardSituationLine(c);
            const blockedLabel =
              c.situation === "blocked" && c.blocked
                ? t(blockTitle(c.blocked, c.blockedDetail).reason, blockTitle(c.blocked, c.blockedDetail).vars)
                : sit.label;
            const cardPid = c.projectId || pid || "";
            return (
              <DataTableRow
                key={`${c.projectId}-${c.id}`}
                className="sprints-cards-row"
                onClick={() => cardPid && navigate(href.card(cardPid, c.id))}
              >
                <span className="font-mono text-xs text-faint">{c.id}</span>
                <b className="truncate font-semibold">{c.title}</b>
                <span className="truncate text-[13px] text-muted">{c.projectName || project?.name || ""}</span>
                <TypeChip type={c.type} />
                <span className="text-[13px] text-muted">{phaseLabel(c.phase)}</span>
                <StatusChip tone={sit.tone} className={sit.pulse ? "animate-pulse" : undefined}>
                  {blockedLabel}
                </StatusChip>
                <span className="text-right text-[13px] tabular-nums">{money(c.cost)}</span>
              </DataTableRow>
            );
          })}
        </DataTable>

        <div className="flex flex-wrap gap-2">
          <Button variant="neutral" size={36} onClick={() => navigate(href.sprints(pid))}>
            {t("ui.back.to.sprints")}
          </Button>
          {editable(s) && (
            <Button variant="neutral" size={36} icon="edit" onClick={() => setOpen({ kind: "edit" })}>
              {t("ui.edit")}
            </Button>
          )}
          {removable(s) && (
            <Button variant="destructive" size={36} icon="trash" onClick={() => setOpen({ kind: "remove" })}>
              {t("ui.remove.2")}
            </Button>
          )}
        </div>
      </div>

      {open?.kind === "edit" && (
        <SprintDialog pid={pid} report={report} sprint={s} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.kind === "remove" && (
        <RemoveSprintDialog pid={pid} sprint={s} onClose={() => setOpen(null)} onDone={done} />
      )}
      {open?.kind === "close" && (
        <CloseSprintDialog pid={pid} report={report} sprint={s} onClose={() => setOpen(null)} onDone={done} />
      )}
    </div>
  );
}
