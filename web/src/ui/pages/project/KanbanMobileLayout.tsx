import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { CardType } from "../../../domain/card.ts";
import type { KanbanColumnDef, KanbanOwnerFilter, KanbanSituationFilter } from "../../../domain/kanban.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { ClearFiltersButton } from "../../../shared/ui/ds/clear-filters-button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import type { Person } from "../../../shared/ui/ds/people-combo.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusFilter } from "../../../shared/ui/ds/status-filter.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs, type SwipeTabTone } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";
import { t, type I18nKey } from "../../i18n/index.ts";
import { KANBAN_LEGEND } from "./constants.ts";
import {
  KANBAN_COLUMN_ICON,
  KanbanColumnCards,
  kanbanColumnLabel,
  type KanbanFilterParams,
} from "./KanbanColumnCards.tsx";
import type { CardListState } from "./use-card-list.ts";

type KanbanView = "quadro" | "lista";
type KanbanGroup = "estado" | "tipo";

const SITUATION_LABELS: Record<Exclude<KanbanSituationFilter, "all">, I18nKey> = {
  you: "ui.needs.you",
  bad: "ui.with.errors",
  agent: "ui.agents.2",
  ok: "ui.shipped",
  idle: "ui.idle",
};

const STATUS_ORDER = ["you", "bad", "agent", "ok", "idle"] as const;

function columnSwipeTone(key: string): SwipeTabTone | undefined {
  if (key === "you") return "you";
  if (key === "agent") return "agent";
  if (key === "done") return "ok";
  return "idle";
}

export type KanbanMobileLayoutProps = {
  pid: string;
  loading: boolean;
  columns: KanbanColumnDef[];
  group: KanbanGroup;
  pickGroup: (g: KanbanGroup) => void;
  /** The page filters, sent to the API by every column. */
  filters: KanbanFilterParams;
  /** The list the API answered for the page filters: the totals and the count of every filter. */
  list: CardListState;
  created: string | null;
  developerName: (email: string) => string;
  ownerScope: KanbanOwnerFilter;
  pickOwner: (k: KanbanOwnerFilter) => void;
  situation: KanbanSituationFilter;
  setSituation: (s: KanbanSituationFilter) => void;
  query: string;
  setQuery: (q: string) => void;
  typeFilter: "all" | CardType;
  setTypeFilter: (t: "all" | CardType) => void;
  owners: string[];
  setOwners: (ids: string[]) => void;
  people: Person[];
  peopleToken: string;
  profileEmail: string;
  studioToast: (
    tone: "ok" | "error" | "info",
    text: string,
    detail?: string[],
    vars?: Record<string, string | number>,
  ) => void;
  filterRef: RefObject<HTMLInputElement | null>;
  view: KanbanView;
  pickView: (v: KanbanView) => void;
  noMine: boolean;
  pickOwnerAll: () => void;
  filterCount: number;
  clearFilters: () => void;
  boardCount: number;
  listPanel?: ReactNode;
};

function FiltersSheet({
  open,
  onOpenChange,
  props,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  props: KanbanMobileLayoutProps;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("ui.filters")} fullScreen>
      <div className="flex flex-col gap-4">
        <FilterField
          inputRef={props.filterRef}
          value={props.query}
          onValue={props.setQuery}
          placeholder={t("ui.search.or.filter")}
          label={t("ui.search.or.filter.cards")}
          sections={[
            {
              id: "kb-tipo",
              title: t("ui.type"),
              value: props.typeFilter,
              onChange: (k) => props.setTypeFilter(k as "all" | CardType),
              options: [
                { k: "all", label: t("ui.all") },
                { k: "feature", label: "feature", icon: <DsIcon name="sparkle" size={16} /> },
                { k: "bug", label: "bug", icon: <DsIcon name="bug" size={16} /> },
                { k: "hotfix", label: "hotfix", icon: <DsIcon name="bolt" size={16} /> },
              ],
            },
          ]}
          tokens={[
            ...(props.typeFilter !== "all"
              ? [
                  {
                    id: "tipo",
                    label: `${t("ui.type")}: ${props.typeFilter}`,
                    onRemove: () => props.setTypeFilter("all"),
                  },
                ]
              : []),
            ...(props.owners.length
              ? [{ id: "dono", label: props.peopleToken, onRemove: () => props.setOwners([]) }]
              : []),
          ]}
          onClear={() => {
            props.setTypeFilter("all");
            props.setOwners([]);
            props.setQuery("");
          }}
          people={{
            id: "kb-dono",
            title: t("ui.owner"),
            people: props.people,
            selected: props.owners,
            onChange: (ids) => {
              props.setOwners(ids);
              if (props.ownerScope === "mine" && ids.some((id) => id !== props.profileEmail.toLowerCase())) {
                props.pickOwner("all");
                props.studioToast("ok", t("ui.filter.switched.to.everyone.you.picked"));
              }
            },
          }}
        />
        {props.view === "quadro" && (
          <SegGroup
            label={t("ui.group.by")}
            value={props.group}
            onChange={props.pickGroup}
            items={[
              { k: "estado", label: t("ui.by.status") },
              { k: "tipo", label: t("ui.by.type") },
            ]}
          />
        )}
        <ClearFiltersButton
          className="mobile-touch w-full justify-center"
          count={props.filterCount}
          onClear={props.clearFilters}
        />
      </div>
    </Sheet>
  );
}

export function KanbanMobileLayout(props: KanbanMobileLayoutProps) {
  const tier = useViewportTier();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnKey, setColumnKey] = useState(String(props.columns[0]?.key ?? "agent"));

  useEffect(() => {
    const keys = props.columns.map((c) => String(c.key));
    if (!keys.includes(columnKey)) setColumnKey(keys[0] ?? "agent");
  }, [props.columns, columnKey]);

  const activeFilters =
    (props.query.trim() ? 1 : 0) +
    (props.typeFilter !== "all" ? 1 : 0) +
    (props.owners.length ? 1 : 0) +
    (props.situation !== "all" ? 1 : 0);
  const counts = props.list.counts;
  const statusCounts = counts?.status ?? { all: 0, you: 0, bad: 0, agent: 0, ok: 0, idle: 0 };
  const columnCount = (key: string) => counts?.columns[key] ?? 0;

  if (props.loading) {
    return (
      <div className="kanban-mobile flex flex-col gap-4" data-testid="kanban-mobile">
        <div className="h-28 animate-shimmer rounded-2xl border border-line bg-panel" />
        <div className="h-11 animate-shimmer rounded-xl border border-line bg-panel" />
        <div className="h-48 animate-shimmer rounded-2xl border border-line bg-panel" />
      </div>
    );
  }

  if (props.noMine) {
    return (
      <div className="kanban-mobile" data-testid="kanban-mobile">
        <EmptyState icon="user" title={t("ui.no.cards.assigned.to.you")} text={t("ui.you.have.not.created.any.cards")}>
          <Button variant="neutral" size={36} className="mobile-touch" onClick={props.pickOwnerAll}>
            {t("ui.view.all.cards")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  const panelFor = (col: KanbanColumnDef) => (
    <KanbanColumnCards
      pid={props.pid}
      col={col}
      filters={props.filters}
      created={props.created}
      developerName={props.developerName}
      mobile
    />
  );

  return (
    <div className="kanban-mobile flex flex-col gap-3" data-testid="kanban-mobile">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 text-[15px] font-semibold text-text">{t("ui.cards")}</h3>
        <span className="text-[13px] text-faint tabular-nums">
          {props.filterCount > 0 || props.ownerScope === "mine"
            ? t("ui.of", { done: props.list.total, total: props.boardCount })
            : props.boardCount}
        </span>
        <span className="ml-auto" />
        <SegGroup
          label={t("ui.view.2")}
          value={props.view}
          onChange={props.pickView}
          items={[
            { k: "quadro", icon: <DsIcon name="grid" size={16} />, aria: t("ui.board") },
            { k: "lista", icon: <DsIcon name="list" size={16} />, aria: t("ui.list") },
          ]}
        />
      </div>

      <SegGroup
        label={t("ui.card.owner")}
        value={props.ownerScope}
        onChange={(k) => props.pickOwner(k as KanbanOwnerFilter)}
        items={[
          {
            k: "mine",
            label: t("ui.my.cards"),
            icon: <DsIcon name="user" size={16} />,
            count: counts?.scope.mine ?? 0,
            tone: "status",
          },
          { k: "all", label: t("ui.all"), count: counts?.scope.all ?? 0, tone: "status" },
        ]}
      />

      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full min-h-11 border-line-2"
        icon="search"
        onClick={() => setFiltersOpen(true)}
      >
        {activeFilters > 0 ? t("ui.filters.active", { n: activeFilters }) : t("ui.filters")}
      </Button>

      <div className="flex items-center gap-2">
        <StatusFilter
          label={t("ui.filter.by.status")}
          value={props.situation}
          onChange={props.setSituation}
          items={[
            { k: "all", label: t("ui.all"), count: statusCounts.all },
            ...STATUS_ORDER.map((k) => ({ k, label: t(SITUATION_LABELS[k]), count: statusCounts[k] })),
          ]}
        />
        <LegendButton items={KANBAN_LEGEND} title={t("ui.color.legend")} foot={t("ui.hover.a.card.s.lane.to")} />
      </div>

      {props.view === "lista" && props.listPanel ? (
        props.listPanel
      ) : tier === "phone" ? (
        <SwipeTabs
          label={t("ui.board")}
          value={columnKey}
          onChange={setColumnKey}
          stretch
          mobileShell
          items={props.columns.map((col) => ({
            key: String(col.key),
            label: kanbanColumnLabel(col.title),
            count: columnCount(String(col.key)),
            tone: columnSwipeTone(String(col.key)),
            panel: panelFor(col),
          }))}
        />
      ) : (
        <div className="kanban-mobile-tablet-scroll" data-testid="kanban-mobile-tablet-scroll">
          {props.columns.map((col) => (
            <section
              key={String(col.key)}
              className="kanban-mobile-tablet-col"
              aria-label={kanbanColumnLabel(col.title)}
            >
              <header className="kanban-mobile-tablet-head">
                <span className="text-agent" style={{ color: col.color }}>
                  <DsIcon name={KANBAN_COLUMN_ICON[col.icon] ?? "card"} size={16} />
                </span>
                <span className="text-[13px] font-semibold text-text">{kanbanColumnLabel(col.title)}</span>
                <span className="kanban-col-count">{columnCount(String(col.key))}</span>
              </header>
              {panelFor(col)}
            </section>
          ))}
        </div>
      )}

      <FiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} props={props} />
    </div>
  );
}
