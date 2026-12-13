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
import { useWorkBlock } from "../../components/new-menu.tsx";
import { useStudio } from "../../context.tsx";
import { money, t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";
import { CloseSprintDialog, RemoveSprintDialog, SprintDialog } from "./SprintDialogs.tsx";

type Open = { kind: "edit" } | { kind: "remove" } | { kind: "close" } | null;

export function SprintDetailPage({ project, id }: { project: Project; id: string }) {
  const pid = project.id;
  const blocked = useWorkBlock(pid);
  const studio = useStudio();
  const qc = useQueryClient();
  const [open, setOpen] = useState<Open>(null);
  const q = useQuery({ ...sprintDetailQueryOptions(studio.api, pid, id) });

  const done = (r: SprintReport) => {
    void qc.invalidateQueries({ queryKey: queryKeys.sprintReport(pid) });
    setOpen(null);
    if (!r.sprints.some((x) => x.id === id)) navigate(href.sprints(pid));
    else void q.refetch();
  };

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className="sprints-stack">
        <EmptyState icon="alert" title={tr("Não foi possível carregar a sprint")} text={msg}>
          <Button variant="primary" size={36} onClick={() => void q.refetch()}>
            {tr("Tentar de novo")}
          </Button>
          <Button variant="neutral" size={36} onClick={() => navigate(href.sprints(pid))}>
            {tr("Voltar para as sprints")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className="sprints-stack sprints-stack--loading">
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
  const sub = [sprintDateRangeShort(s), sprintDayLabel(s), s.goal ? tr("objetivo: {g}", { g: s.goal }) : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="sprints-stack">
      <PageHead eyebrow={tr("Sprints ›")} title={s.name} sub={sub}>
        {s.state === "current" && (
          <Button variant="neutral" size={36} icon="flag" onClick={() => setOpen({ kind: "close" })}>
            {tr("Encerrar a sprint")}
          </Button>
        )}
        {editable(s) &&
          (blocked ? (
            <Button variant="primary" size={36} icon="lock" disabled title={blocked}>
              {tr("Novo card nesta sprint")}
            </Button>
          ) : (
            <Button variant="primary" size={36} icon="plus" onClick={() => navigate(href.newCard(pid, s.id))}>
              {tr("Novo card nesta sprint")}
            </Button>
          ))}
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel
          title={tr("Cards abertos por dia")}
          icon="pulse"
          sub={tr("hoje {open} de {total}", { open: openCount, total: s.cards })}
        >
          <BurndownChart sprint={s} height={170} />
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel title={tr("Onde estão os {n} cards", { n: s.cards })} icon="layers">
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
            <Panel title={tr("Quem está na sprint")} icon="users">
              {s.developers.map((p) => (
                <div key={p.user || p.name} className="grid h-[34px] grid-cols-[30px_1fr_auto] items-center gap-2.5">
                  <span className="grid size-7 place-items-center rounded-full border border-line-2 text-[11px] font-semibold text-text-2">
                    {p.initials}
                  </span>
                  <span className="text-[13.5px]">{p.name}</span>
                  <span className="text-xs text-faint">
                    {[
                      p.cards ? tr("{n} cards", { n: p.cards }) : "",
                      p.decisions ? tr("decidiu em {n}", { n: p.decisions }) : "",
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
          label={tr("Cards")}
          value={String(s.cards)}
          sub={tr("{n} entregues", { n: s.shipped })}
          tone="neutral"
          icon="card"
        />
        <KpiCard
          label={tr("Esperam você")}
          value={String(s.waiting)}
          sub={tr("decisões pendentes")}
          tone={s.waiting ? "you" : "neutral"}
          icon="hand"
        />
        <KpiCard
          label={tr("De primeira")}
          value={firstTimeRate(s)}
          sub={tr("aprovações na primeira")}
          tone="neutral"
          icon="sparkle"
        />
        <KpiCard label={tr("Custo")} value={money(s.cost)} sub={tr("soma dos cards")} tone="neutral" icon="coin" />
      </div>

      <DataTable>
        <DataTableHead
          className="sprints-cards-head"
          columns={[
            "#",
            tr("Card"),
            tr("Projeto"),
            tr("Tipo"),
            tr("Etapa"),
            tr("Situação"),
            <span key="c" className="text-right">
              {tr("Custo")}
            </span>,
          ]}
        />
        {items.map((c) => {
          const sit = cardSituationLine(c);
          const blockedLabel =
            c.situation === "blocked" && c.blocked
              ? tr(blockTitle(c.blocked, c.blockedDetail).reason, blockTitle(c.blocked, c.blockedDetail).vars)
              : sit.label;
          const cardPid = c.projectId || pid;
          return (
            <DataTableRow
              key={`${c.projectId}-${c.id}`}
              className="sprints-cards-row"
              onClick={() => navigate(href.card(cardPid, c.id))}
            >
              <span className="font-mono text-xs text-faint">{c.id}</span>
              <b className="truncate font-semibold">{c.title}</b>
              <span className="truncate text-[13px] text-muted">{c.projectName || project.name}</span>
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
          {tr("Voltar para as sprints")}
        </Button>
        {editable(s) && (
          <Button variant="neutral" size={36} icon="edit" onClick={() => setOpen({ kind: "edit" })}>
            {tr("Editar")}
          </Button>
        )}
        {removable(s) && (
          <Button variant="destructive" size={36} icon="trash" onClick={() => setOpen({ kind: "remove" })}>
            {tr("Remover")}
          </Button>
        )}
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
