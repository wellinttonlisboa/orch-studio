import { useState, type ReactNode, type RefObject } from "react";
import type { AttentionItem } from "../../../domain/attention.ts";
import {
  homeFilterMatch,
  homeStripRank,
  involves,
  type HomeSituationFilter,
  type HomeStrip,
  type Project,
  type ProjectSummary,
} from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t, type I18nKey } from "../../i18n/index.ts";
import { HOME_LEGEND } from "./constants.ts";
import { HomeAttentionQueue } from "./HomeAttentionQueue.tsx";
import { HomeKpiStrip } from "./HomeKpiStrip.tsx";

type HomeView = "grid" | "list";
type HomeOrder = "priority" | "recent" | "name";

export type HomeMobileLayoutProps = {
  greeting: string;
  subtitle: string;
  waiting: number;
  youProjects: number;
  agents: number;
  openCards: number;
  readyCount: number;
  costTotal: number;
  costDelta: number | null;
  costDays: number[];
  decisions: AttentionItem[];
  openDecisionId: string | null;
  onToggleDecision: (cardId: string) => void;
  onReviewSequence: () => void;
  projects: Project[];
  summaries: Record<string, ProjectSummary | undefined>;
  pendingOf: (p: Project) => number;
  stripOf: (p: Project) => HomeStrip;
  situation: HomeSituationFilter;
  setSituation: (s: HomeSituationFilter) => void;
  counts: Record<HomeSituationFilter, number>;
  query: string;
  setQuery: (q: string) => void;
  team: string[];
  setTeam: (t: string[]) => void;
  order: HomeOrder;
  pickOrder: (o: HomeOrder) => void;
  view: HomeView;
  pickView: (v: HomeView) => void;
  peopleMap: { id: string; name: string; initials: string }[];
  filterRef: RefObject<HTMLInputElement | null>;
  onFilterYou: () => void;
  onFilterAgent: () => void;
  renderProjectCard: (p: Project) => ReactNode;
};

function situationProjects(props: HomeMobileLayoutProps, situation: HomeSituationFilter): Project[] {
  const q = props.query.trim().toLowerCase();
  return props.projects
    .filter((p) => homeFilterMatch(p, props.summaries[p.id], props.pendingOf(p), situation))
    .filter((p) => props.team.length === 0 || props.team.some((u) => involves(p, props.summaries[p.id], u)))
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q))
    .sort((a, b) => {
      if (props.order === "name") return a.name.localeCompare(b.name);
      if (props.order === "priority") return homeStripRank(props.stripOf(a)) - homeStripRank(props.stripOf(b));
      return 0;
    });
}

function MobileFiltersSheet({
  open,
  onOpenChange,
  props,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  props: HomeMobileLayoutProps;
}) {
  const peopleToken =
    props.team.length > 0
      ? `${t("ui.team")}: ${props.team.map((id) => props.peopleMap.find((x) => x.id === id)?.name ?? id).join(", ")}`
      : "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("ui.filters")} fullScreen>
      <div className="flex flex-col gap-4">
        <FilterField
          inputRef={props.filterRef}
          value={props.query}
          onValue={props.setQuery}
          placeholder={t("ui.search.or.filter")}
          label={t("ui.search.or.filter.projects")}
          sections={[
            {
              id: "h-ord",
              title: t("ui.sort.by"),
              value: props.order,
              onChange: (k) => props.pickOrder(k as HomeOrder),
              options: [
                { k: "priority", label: t("ui.sort.the.projects") },
                { k: "recent", label: t("ui.most.recent") },
                { k: "name", label: t("ui.name.a.z") },
              ],
            },
          ]}
          tokens={[
            ...(props.team.length ? [{ id: "time", label: peopleToken, onRemove: () => props.setTeam([]) }] : []),
            ...(props.order !== "priority"
              ? [
                  {
                    id: "ord",
                    label: `${t("ui.order")}: ${props.order === "recent" ? t("ui.most.recent") : t("ui.name.a.z")}`,
                    onRemove: () => props.pickOrder("priority"),
                  },
                ]
              : []),
          ]}
          onClear={() => {
            props.setTeam([]);
            props.pickOrder("priority");
            props.setQuery("");
          }}
          people={{
            id: "h-time",
            title: t("ui.team"),
            people: props.peopleMap,
            selected: props.team,
            onChange: props.setTeam,
          }}
        />
        <LegendButton items={HOME_LEGEND} title={t("ui.color.legend")} foot={t("ui.home.legend.strip.hover")} />
        <SegGroup
          label={t("ui.view.2")}
          value={props.view}
          onChange={props.pickView}
          items={[
            { k: "grid", icon: <DsIcon name="grid" size={16} />, aria: t("ui.show.as.a.grid") },
            { k: "list", icon: <DsIcon name="list" size={16} />, aria: t("ui.show.as.a.list") },
          ]}
        />
      </div>
    </Sheet>
  );
}

function MobileProjectPanel(props: HomeMobileLayoutProps, situation: HomeSituationFilter) {
  const list = situationProjects(props, situation);
  if (list.length === 0) {
    return (
      <EmptyState
        icon="search"
        title={t("ui.no.project.in.this.state")}
        text={t("ui.adjust.filters.or.clear.the.search")}
      >
        <Button
          variant="ghost"
          size={36}
          className="mobile-touch"
          onClick={() => {
            props.setSituation("all");
            props.setQuery("");
            props.setTeam([]);
          }}
        >
          {t("ui.clear.filters")}
        </Button>
      </EmptyState>
    );
  }
  if (props.view === "list") {
    return <div className="flex flex-col gap-2">{list.map((p) => props.renderProjectCard(p))}</div>;
  }
  return (
    <div className="home-mobile-project-grid" data-testid="home-mobile-project-grid">
      {list.map((p) => props.renderProjectCard(p))}
    </div>
  );
}

const SWIPE_SITUATIONS: HomeSituationFilter[] = ["all", "you", "bad", "agent", "ok", "idle"];

const SITUATION_LABEL: Record<HomeSituationFilter, I18nKey> = {
  all: "ui.all",
  you: "ui.needs.you",
  bad: "ui.with.errors",
  agent: "ui.agents.2",
  ok: "ui.up.to.date",
  idle: "ui.home.legend.neutral.title",
};

const SITUATION_TONE: Record<HomeSituationFilter, "you" | "bad" | "agent" | "ok" | "idle" | undefined> = {
  all: undefined,
  you: "you",
  bad: "bad",
  agent: "agent",
  ok: "ok",
  idle: "idle",
};

export function HomeMobileLayout(props: HomeMobileLayoutProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters =
    (props.query.trim() ? 1 : 0) + (props.team.length ? 1 : 0) + (props.order !== "priority" ? 1 : 0);

  return (
    <div className="home-mobile flex flex-col gap-4" data-testid="home-mobile">
      <header>
        <h1 className="m-0 text-[22px] font-semibold tracking-tight text-text md:text-[24px]">{props.greeting}</h1>
        <p className="mt-1.5 mb-0 text-[13px] leading-snug text-muted">{props.subtitle}</p>
      </header>

      <HomeKpiStrip layout="grid" {...props} />

      {props.decisions.length > 0 && (
        <HomeAttentionQueue
          compact
          items={props.decisions}
          openId={props.openDecisionId}
          onToggle={props.onToggleDecision}
          onReviewSequence={props.onReviewSequence}
        />
      )}

      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[15px] font-semibold text-text">{t("ui.projects")}</h2>
        <Button
          variant="neutral"
          size={36}
          className="mobile-touch w-full min-h-11 border-line-2"
          icon="search"
          onClick={() => setFiltersOpen(true)}
        >
          {activeFilters > 0 ? t("ui.filters.active", { n: activeFilters }) : t("ui.filters")}
        </Button>
        <SwipeTabs
          label={t("ui.status")}
          value={props.situation}
          onChange={(k) => props.setSituation(k as HomeSituationFilter)}
          stretch
          mobileShell
          items={SWIPE_SITUATIONS.map((key) => ({
            key,
            label: t(SITUATION_LABEL[key]),
            count: props.counts[key],
            tone: SITUATION_TONE[key],
            panel: MobileProjectPanel(props, key),
          }))}
        />
      </div>

      <MobileFiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} props={props} />
    </div>
  );
}
