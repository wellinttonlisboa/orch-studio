import { useMemo, useState } from "react";
import { removable, type SprintNumbers, type SprintReport } from "../../../domain/sprint.ts";
import {
  filterCounts,
  filterSprints,
  sprintDateRangeShort,
  sprintDayLabel,
  sprintStatusChip,
  waitingCardHint,
  type SprintFilter,
} from "../../../domain/sprints-page.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";

export type SprintsListMobileLayoutProps = {
  pid: string | null;
  report: SprintReport;
  filter: SprintFilter;
  setFilter: (f: SprintFilter) => void;
  cur: SprintNumbers | undefined;
  onNewSprint: () => void;
  onEdit: (s: SprintNumbers) => void;
  onRemove: (s: SprintNumbers) => void;
};

function sprintBlockedCount(s: SprintNumbers): number {
  return s.items?.filter((c) => c.situation === "blocked").length ?? 0;
}

function StateCount({
  tone,
  label,
  value,
}: {
  tone: "you" | "bad" | "agent" | "ok" | "neutral";
  label: string;
  value: number;
}) {
  const ink =
    tone === "you"
      ? "text-you-ink"
      : tone === "bad"
        ? "text-bad-ink"
        : tone === "agent"
          ? "text-agent-ink"
          : tone === "ok"
            ? "text-ok-ink"
            : "text-text";
  return (
    <div className="sprints-mobile-state-count rounded-xl border border-line bg-panel px-3 py-2.5">
      <div className="mb-1 flex items-center gap-1.5 text-[12px] text-muted">
        <span
          className="h-3 w-[3px] shrink-0 rounded-[2px]"
          style={{ background: STATUS_TONE[tone].dot }}
          aria-hidden
        />
        {label}
      </div>
      <div className={`text-[20px] font-bold tabular-nums leading-none ${ink}`}>{value}</div>
    </div>
  );
}

function ActiveSprintSummary({ pid, sprint }: { pid: string | null; sprint: SprintNumbers }) {
  const waitHint = waitingCardHint(sprint);
  const daysLeft = Math.max(0, sprint.workingDays - sprint.day);
  const pct = sprint.workingDays > 0 ? (sprint.day / sprint.workingDays) * 100 : 0;
  const blocked = sprintBlockedCount(sprint);
  const ready = Math.max(0, sprint.cards - sprint.waiting - sprint.agents - sprint.shipped - blocked);
  const title = sprint.state === "current" ? t("ui.from.today", { name: sprint.name }) : sprint.name;

  return (
    <section className="sprints-mobile-active flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-start gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
          <DsIcon name="flag" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold text-text">{title}</div>
          <div className="text-[12px] text-faint">
            {sprintDateRangeShort(sprint)} · {sprintDayLabel(sprint)}
          </div>
          {sprint.goal ? <p className="mt-1 text-[13px] text-muted">{sprint.goal}</p> : null}
        </div>
        <Button
          variant="neutral"
          size={36}
          className="mobile-touch shrink-0"
          iconRight="arrow"
          onClick={() => navigate(href.sprints(pid, sprint.id))}
        >
          {t("ui.open")}
        </Button>
      </div>
      <div>
        <div className="mb-1 flex justify-between text-[12px] text-muted">
          <span>{t("ui.sprint.progress")}</span>
          <span className="tabular-nums text-text-2">{t("ui.sprint.days.left", { n: daysLeft })}</span>
        </div>
        <ProgressBar pct={pct} tone="neutral" label={t("ui.sprint.progress")} />
      </div>
      <div className="sprints-mobile-state-grid">
        <StateCount tone="you" label={t("ui.needs.you")} value={sprint.waiting} />
        <StateCount tone="bad" label={t("ui.with.errors")} value={blocked} />
        <StateCount tone="agent" label={t("ui.agents.working")} value={sprint.agents} />
        <StateCount tone="ok" label={t("ui.shipped.2")} value={sprint.shipped} />
        <StateCount tone="neutral" label={t("ui.cards")} value={sprint.cards} />
        <StateCount tone="neutral" label={t("ui.ready.for.agents")} value={ready} />
      </div>
      <BurndownChart sprint={sprint} height={130} />
      <p className="text-[12px] text-faint">
        {waitHint ? t("ui.needs.you.for", { t: waitHint }) : t("ui.nothing.pending")}
        {sprint.cost > 0 ? ` · ${money(sprint.cost)}` : ""}
      </p>
    </section>
  );
}

function SprintListCard({
  pid,
  sprint,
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
  const chip = sprintStatusChip(sprint, today);
  const canRemove = removable(sprint);
  return (
    <article
      className="sprints-mobile-card mobile-touch"
      data-testid="sprints-mobile-card"
      tabIndex={0}
      role="button"
      onClick={() => navigate(href.sprints(pid, sprint.id))}
      onKeyDown={(e) => e.key === "Enter" && navigate(href.sprints(pid, sprint.id))}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <b className="block truncate text-[15px] font-semibold text-text">{sprint.name}</b>
          <span className="text-[12px] text-faint">{sprintDateRangeShort(sprint)}</span>
        </div>
        <StatusChip tone={chip.tone} className={chip.pulse ? "animate-pulse" : undefined}>
          {chip.label}
        </StatusChip>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div>
          <div className="font-semibold tabular-nums text-text">{sprint.cards}</div>
          <div className="text-faint">{t("ui.cards")}</div>
        </div>
        <div>
          <div className="font-semibold tabular-nums text-ok-ink">{sprint.shipped}</div>
          <div className="text-faint">{t("ui.shipped.2")}</div>
        </div>
        <div>
          <div className="font-semibold tabular-nums text-text">{sprint.cost ? money(sprint.cost) : "—"}</div>
          <div className="text-faint">{t("ui.cost.2")}</div>
        </div>
      </div>
      <div
        className="mt-3 flex justify-end gap-0.5"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <IconButton size={36} icon="edit" label={t("ui.edit.3", { name: sprint.name })} onClick={onEdit} />
        <IconButton
          size={36}
          icon="trash"
          className="text-bad-ink"
          disabled={!canRemove}
          label={t("ui.remove", { name: sprint.name })}
          onClick={onRemove}
        />
      </div>
    </article>
  );
}

export function SprintsListMobileLayout(props: SprintsListMobileLayoutProps) {
  const tier = useViewportTier();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [swipeKey, setSwipeKey] = useState("open");
  const counts = filterCounts(props.report);
  const shown = filterSprints(props.report, props.filter);
  const openSprints = useMemo(() => shown.filter((s) => s.state === "current" || s.state === "planned"), [shown]);
  const closedSprints = useMemo(() => shown.filter((s) => s.state === "ended" || s.state === "closed"), [shown]);
  const useSwipe = props.filter === "all";
  const gridClass =
    tier === "tablet" ? "sprints-mobile-card-grid sprints-mobile-card-grid--tablet" : "sprints-mobile-card-grid";

  const listPanel = (items: SprintNumbers[]) => (
    <div className={gridClass}>
      {items.length === 0 ? (
        <p className="col-span-full py-8 text-center text-[13px] text-faint">{t("ui.no.sprint.in.this.filter")}</p>
      ) : (
        items.map((s) => (
          <SprintListCard
            key={s.id}
            pid={props.pid}
            sprint={s}
            today={props.report.today}
            onEdit={() => props.onEdit(s)}
            onRemove={() => props.onRemove(s)}
          />
        ))
      )}
    </div>
  );

  return (
    <div className="sprints-mobile flex flex-col gap-3 pb-24" data-testid="sprints-mobile">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-[18px] font-bold text-text">{t("ui.sprints")}</h2>
        <span className="text-[13px] text-faint">{t("ui.global.settings.apply.to.every.project")}</span>
      </div>

      {!props.cur && (
        <Banner
          tone="you"
          icon="calendar"
          sub={t("ui.new.cards.need.one.create.the")}
          actions={
            <>
              {" "}
              <Button variant="you" size={36} className="mobile-touch" icon="plus" onClick={props.onNewSprint}>
                {t("ui.create.next")}
              </Button>
            </>
          }
        >
          {t("ui.no.sprint.covers.today")}
        </Banner>
      )}

      {props.cur && <ActiveSprintSummary pid={props.pid} sprint={props.cur} />}

      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full min-h-11 border-line-2"
        icon="search"
        onClick={() => setSheetOpen(true)}
      >
        {props.filter !== "all" ? t("ui.filters.active", { n: 1 }) : t("ui.filters.and.actions")}
      </Button>

      {useSwipe ? (
        <SwipeTabs
          label={t("ui.sprints")}
          value={swipeKey}
          onChange={setSwipeKey}
          stretch
          mobileShell
          items={[
            {
              key: "open",
              label: t("ui.open.8"),
              count: openSprints.length,
              tone: "agent",
              panel: listPanel(openSprints),
            },
            {
              key: "closed",
              label: t("ui.ended.2"),
              count: closedSprints.length,
              tone: "idle",
              panel: listPanel(closedSprints),
            },
          ]}
        />
      ) : (
        listPanel(shown)
      )}

      <button
        type="button"
        className="mobile-fab fixed right-4 z-30 inline-flex h-[52px] items-center gap-2 rounded-[14px] bg-gradient-to-br from-violet to-violet-2 px-4 text-[15px] font-semibold text-white shadow-[0_10px_26px_-8px_#6d5cffcc] max-lg:bottom-[calc(110px+env(safe-area-inset-bottom))] lg:hidden"
        onClick={props.onNewSprint}
      >
        <DsIcon name="plus" size={20} className="text-white" />
        {t("ui.new.sprint")}
      </button>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen} title={t("ui.filters.and.actions")} fullScreen>
        <div className="flex flex-col gap-4">
          <SegGroup
            label={t("ui.which.sprints")}
            value={props.filter}
            onChange={props.setFilter}
            items={[
              { k: "all", label: t("ui.all.3"), count: counts.all },
              { k: "open", label: t("ui.open.8"), count: counts.open },
              { k: "closed", label: t("ui.ended.2"), count: counts.closed },
            ]}
          />
          <Button
            variant="primary"
            size={36}
            className="mobile-touch w-full"
            icon="plus"
            onClick={() => {
              setSheetOpen(false);
              props.onNewSprint();
            }}
          >
            {t("ui.new.sprint")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
