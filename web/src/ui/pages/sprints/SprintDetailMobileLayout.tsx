import { useState } from "react";
import { blockTitle } from "../../../domain/card.ts";
import type { Project } from "../../../domain/project.ts";
import { editable, firstTimeRate, removable, type SprintNumbers } from "../../../domain/sprint.ts";
import {
  cardSituationLine,
  partBarSegments,
  partDistribution,
  phaseLabel,
  sprintDateRangeShort,
  sprintDayLabel,
} from "../../../domain/sprints-page.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";

export type SprintDetailMobileLayoutProps = {
  pid: string | null;
  project: Project | null;
  sprint: SprintNumbers;
  blocked: string | null;
  onCloseSprint: () => void;
  onEdit: () => void;
  onRemove: () => void;
};

function OverviewPanel({ sprint }: { sprint: SprintNumbers }) {
  const openCount = (sprint.items ?? []).filter((c) => c.situation !== "done").length;
  const dist = partDistribution(sprint);
  const segments = partBarSegments(sprint);

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={t("ui.open.cards.per.day")}
        icon="pulse"
        sub={t("ui.today.of", { open: openCount, total: sprint.cards })}
      >
        <BurndownChart sprint={sprint} height={160} />
      </Panel>
      <Panel title={t("ui.where.the.cards.are", { n: sprint.cards })} icon="layers">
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
      <div className="sprints-mobile-kpi-strip">
        <KpiCard
          label={t("ui.cards")}
          value={String(sprint.cards)}
          sub={t("ui.shipped.5", { n: sprint.shipped })}
          tone="neutral"
          icon="card"
        />
        <KpiCard
          label={t("ui.waiting.on.you.2")}
          value={String(sprint.waiting)}
          sub={t("ui.pending.decisions")}
          tone={sprint.waiting ? "you" : "neutral"}
          icon="hand"
        />
        <KpiCard
          label={t("ui.first.time")}
          value={firstTimeRate(sprint)}
          sub={t("ui.first.time.approvals")}
          tone="neutral"
          icon="sparkle"
        />
        <KpiCard
          label={t("ui.cost.2")}
          value={money(sprint.cost)}
          sub={t("ui.sum.of.cards")}
          tone="neutral"
          icon="coin"
        />
      </div>
    </div>
  );
}

function CardsPanel({ pid, project, sprint }: { pid: string | null; project: Project | null; sprint: SprintNumbers }) {
  const items = sprint.items ?? [];
  if (!items.length) {
    return <p className="py-10 text-center text-[13px] text-faint">{t("ui.no.card.in.this.sprint.yet")}</p>;
  }
  return (
    <div className="sprints-mobile-card-list flex flex-col gap-2.5">
      {items.map((c) => {
        const sit = cardSituationLine(c);
        const blockedLabel =
          c.situation === "blocked" && c.blocked
            ? t(blockTitle(c.blocked, c.blockedDetail).reason, blockTitle(c.blocked, c.blockedDetail).vars)
            : sit.label;
        const cardPid = c.projectId || pid || "";
        const strip = STATUS_TONE[sit.tone].dot;
        return (
          <article
            key={`${c.projectId}-${c.id}`}
            className="sprints-mobile-card-row mobile-touch"
            style={{ boxShadow: `inset 3px 0 0 ${strip}` }}
            tabIndex={0}
            role="button"
            onClick={() => cardPid && navigate(href.card(cardPid, c.id))}
            onKeyDown={(e) => e.key === "Enter" && navigate(href.card(cardPid, c.id))}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <TypeChip type={c.type} />
              <span className="font-mono text-[12px] text-faint">{c.id}</span>
            </div>
            <b className="mt-1 block text-[15px] font-semibold text-text">{c.title}</b>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              <span>{c.projectName || project?.name || ""}</span>
              <span>·</span>
              <span>{phaseLabel(c.phase)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <StatusChip tone={sit.tone} className={sit.pulse ? "animate-pulse" : undefined}>
                {blockedLabel}
              </StatusChip>
              <span className="text-[13px] tabular-nums text-text-2">{money(c.cost)}</span>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function TeamPanel({ sprint }: { sprint: SprintNumbers }) {
  const devs = sprint.developers ?? [];
  if (!devs.length) {
    return <p className="py-10 text-center text-[13px] text-faint">{t("ui.none")}</p>;
  }
  return (
    <Panel title={t("ui.who.is.in.the.sprint")} icon="users">
      {devs.map((p) => (
        <div key={p.user || p.name} className="grid h-[34px] grid-cols-[30px_1fr_auto] items-center gap-2.5">
          <span className="grid size-7 place-items-center rounded-full border border-line-2 text-xs font-semibold text-text-2">
            {p.initials}
          </span>
          <span className="text-[13.5px]">{p.name}</span>
          <span className="text-xs text-faint">
            {[p.cards ? t("ui.cards.2", { n: p.cards }) : "", p.decisions ? t("ui.decided.in", { n: p.decisions }) : ""]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      ))}
    </Panel>
  );
}

export function SprintDetailMobileLayout(props: SprintDetailMobileLayoutProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [tab, setTab] = useState("overview");
  const s = props.sprint;
  const sub = [sprintDateRangeShort(s), sprintDayLabel(s), s.goal ? t("ui.goal.2", { g: s.goal }) : ""]
    .filter(Boolean)
    .join(" · ");
  const hasTeam = !!s.developers?.length;
  const canNewCard = editable(s) && !props.blocked && !!props.pid;

  const tabs = [
    {
      key: "overview",
      label: t("ui.overview"),
      panel: <OverviewPanel sprint={s} />,
    },
    {
      key: "cards",
      label: t("ui.cards"),
      count: s.items?.length ?? s.cards,
      panel: <CardsPanel pid={props.pid} project={props.project} sprint={s} />,
    },
    ...(hasTeam
      ? [
          {
            key: "team",
            label: t("ui.team"),
            count: s.developers!.length,
            panel: <TeamPanel sprint={s} />,
          },
        ]
      : []),
  ];

  return (
    <div className="sprints-mobile flex flex-col gap-3 pb-24" data-testid="sprints-detail-mobile">
      <div>
        <p className="m-0 text-[12px] font-medium text-muted">{t("ui.sprints.2")}</p>
        <h2 className="m-0 text-[20px] font-bold text-text">{s.name}</h2>
        <p className="mt-1 text-[13px] text-faint">{sub}</p>
      </div>

      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full min-h-11 border-line-2"
        icon="gear"
        onClick={() => setSheetOpen(true)}
      >
        {t("ui.filters.and.actions")}
      </Button>

      <SwipeTabs label={s.name} value={tab} onChange={setTab} stretch mobileShell items={tabs} />

      {canNewCard && (
        <button
          type="button"
          className="mobile-fab fixed right-4 z-30 inline-flex h-[52px] items-center gap-2 rounded-[14px] bg-gradient-to-br from-violet to-violet-2 px-4 text-[15px] font-semibold text-white shadow-[0_10px_26px_-8px_#6d5cffcc] max-lg:bottom-[calc(110px+env(safe-area-inset-bottom))] lg:hidden"
          onClick={() => props.pid && navigate(href.newCard(props.pid, s.id))}
        >
          <DsIcon name="plus" size={20} className="text-white" />
          {t("ui.new.card.in.this.sprint")}
        </button>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={t("ui.filters.and.actions")} fullScreen>
        <div className="flex flex-col gap-3">
          <Button
            variant="neutral"
            size={36}
            className="mobile-touch w-full"
            onClick={() => navigate(href.sprints(props.pid))}
          >
            {t("ui.back.to.sprints")}
          </Button>
          {s.state === "current" && (
            <Button
              variant="neutral"
              size={36}
              className="mobile-touch w-full"
              icon="flag"
              onClick={() => {
                setSheetOpen(false);
                props.onCloseSprint();
              }}
            >
              {t("ui.close.the.sprint")}
            </Button>
          )}
          {editable(s) && (
            <Button
              variant="neutral"
              size={36}
              className="mobile-touch w-full"
              icon="edit"
              onClick={() => {
                setSheetOpen(false);
                props.onEdit();
              }}
            >
              {t("ui.edit")}
            </Button>
          )}
          {removable(s) && (
            <Button
              variant="destructive"
              size={36}
              className="mobile-touch w-full"
              icon="trash"
              onClick={() => {
                setSheetOpen(false);
                props.onRemove();
              }}
            >
              {t("ui.remove.2")}
            </Button>
          )}
          {editable(s) && props.blocked && (
            <Button
              variant="primary"
              size={36}
              className="mobile-touch w-full"
              icon="lock"
              disabled
              title={props.blocked}
            >
              {t("ui.new.card.in.this.sprint")}
            </Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
