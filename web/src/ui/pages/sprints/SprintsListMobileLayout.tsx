import { useMemo, useState } from "react";
import { removable, type SprintNumbers, type SprintReport } from "../../../domain/sprint.ts";
import {
  filterCounts,
  filterSprints,
  sprintDateRangeShort,
  sprintStatusChip,
  type SprintFilter,
} from "../../../domain/sprints-page.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { SprintsCurrentHero } from "./SprintsCurrentHero.tsx";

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
  const stripe = STATUS_TONE[chip.tone].dot;
  return (
    <article
      className="sprints-mobile-card-row mobile-touch relative overflow-hidden"
      data-testid="sprints-mobile-card"
      tabIndex={0}
      role="button"
      style={{ boxShadow: `inset 3px 0 0 ${stripe}` }}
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
      {sprint.projects?.length ? (
        <div className="mt-2 flex min-w-0 flex-wrap gap-1.5">
          {sprint.projects.map((p) => (
            <span
              key={p.id}
              className="inline-flex max-w-full items-center gap-1 truncate rounded-md border border-line bg-raised px-2 py-0.5 text-xs text-text-2"
            >
              <DsIcon name="folder" size={16} />
              {p.name} {p.cards}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div>
          <div className="font-semibold tabular-nums text-text">{sprint.cards}</div>
          <div className="text-faint">{t("ui.cards")}</div>
        </div>
        <div>
          <div className="font-semibold tabular-nums text-ok-ink">
            {sprint.shipped}/{sprint.cards || "—"}
          </div>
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [swipeKey, setSwipeKey] = useState("open");
  const counts = filterCounts(props.report);
  const shown = filterSprints(props.report, props.filter);
  const openSprints = useMemo(() => shown.filter((s) => s.state === "current" || s.state === "planned"), [shown]);
  const closedSprints = useMemo(() => shown.filter((s) => s.state === "ended" || s.state === "closed"), [shown]);
  const useSwipe = props.filter === "all";

  const listPanel = (items: SprintNumbers[]) => (
    <div className="sprints-mobile-card-grid">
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
    <div className="sprints-mobile flex flex-col gap-4 pb-24" data-testid="sprints-mobile">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-[22px] font-bold tracking-tight text-text">{t("ui.sprints")}</h2>
        <p className="m-0 text-[13px] text-faint">{t("ui.global.settings.apply.to.every.project")}</p>
      </div>

      {!props.cur && (
        <Banner
          tone="you"
          icon="calendar"
          sub={t("ui.new.cards.need.one.create.the")}
          actions={
            <Button variant="you" size={36} className="mobile-touch" icon="plus" onClick={props.onNewSprint}>
              {t("ui.create.next")}
            </Button>
          }
        >
          {t("ui.no.sprint.covers.today")}
        </Banner>
      )}

      {props.cur && (
        <SprintsCurrentHero
          pid={props.pid}
          sprint={props.cur}
          chartHeight={170}
          testId="sprints-mobile-current-hero"
          touchOpen
        />
      )}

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
