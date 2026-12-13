import { useState, type ReactNode, type RefObject } from "react";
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
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { Spark } from "../../components/spark.tsx";
import { money, t, type I18nKey } from "../../i18n/index.ts";
import { href, Link, navigate } from "../../router/index.ts";
import { WORD } from "../../words.ts";
import { HOME_LEGEND } from "./constants.ts";

type HomeView = "grid" | "list";
type HomeOrder = "priority" | "recent" | "name";

export type HomeMobileLayoutProps = {
  greeting: string;
  subtitle: string;
  waiting: number;
  attentionTotal: number;
  youProjects: number;
  agents: number;
  openCards: number;
  readyCount: number;
  costTotal: number;
  costDelta: number | null;
  costDays: number[];
  liveFeed: { pid: string; card: string; text: string }[];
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

function KpiStrip({
  waiting,
  youProjects,
  agents,
  openCards,
  readyCount,
  costTotal,
  costDelta,
  costDays,
  onFilterYou,
  onFilterAgent,
}: Pick<
  HomeMobileLayoutProps,
  | "waiting"
  | "youProjects"
  | "agents"
  | "openCards"
  | "readyCount"
  | "costTotal"
  | "costDelta"
  | "costDays"
  | "onFilterYou"
  | "onFilterAgent"
>) {
  const costSub =
    costDelta === null
      ? costTotal
        ? t("ui.cost.no_comparison_baseline")
        : t("ui.cost.no_ai_usage")
      : t("ui.cost.change.vs_previous_week", { delta: `${costDelta > 0 ? "+" : ""}${costDelta}` });

  return (
    <div className="home-mobile-kpis grid grid-cols-2 gap-3">
      <button
        type="button"
        className="mobile-touch min-h-11 cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterYou}
      >
        <KpiCard
          className="h-[104px]"
          label={t(WORD.you)}
          value={String(waiting)}
          sub={waiting ? t("ui.in.n.projects", { n: youProjects }) : t("ui.nothing.pending")}
          tone="you"
          icon="hand"
        />
      </button>
      <button
        type="button"
        className="mobile-touch min-h-11 cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterAgent}
      >
        <KpiCard
          className="h-[104px]"
          label={t(WORD.agents)}
          value={String(agents)}
          sub={agents ? t("ui.agents.live_now") : t("ui.agents.none_running")}
          tone="agent"
          icon="bot"
        />
      </button>
      <KpiCard
        className="h-[104px]"
        label={t(WORD.inProgress)}
        value={String(openCards)}
        sub={t("ui.in.n.projects", { n: readyCount })}
        tone="neutral"
        icon="card"
      />
      <div className="relative min-w-0">
        <KpiCard
          className="h-[104px]"
          label={t("ui.7.days", { what: t(WORD.cost) })}
          value={money(costTotal)}
          sub={costSub}
          tone="neutral"
          icon="coin"
        />
        <div className="pointer-events-none absolute top-10 right-3 w-[64px]">
          <Spark values={costDays} color="var(--faint)" height={26} />
        </div>
      </div>
    </div>
  );
}

function NeedsYouCard({
  waiting,
  attentionTotal,
  youProjects,
}: {
  waiting: number;
  attentionTotal: number;
  youProjects: number;
}) {
  const lead =
    waiting > 0
      ? t("ui.home.subtitle.decisions_in_projects", { waiting, projects: youProjects })
      : t("ui.home.subtitle.all_clear");

  return (
    <Link
      to={href.attention()}
      className="home-mobile-needs-you mobile-touch flex min-h-11 flex-col gap-2 rounded-2xl border border-[#3a2f18] bg-panel p-4 text-left no-underline transition-[border-color,transform] active:scale-[0.99]"
      style={{ background: "linear-gradient(180deg,#f5a52414,var(--panel))", boxShadow: "inset 3px 0 0 var(--you)" }}
      data-testid="home-mobile-needs-you"
    >
      <div className="flex items-center gap-2">
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-you" aria-hidden />
        <span className="text-[15px] font-semibold text-text">{t("ui.needs.you")}</span>
        {attentionTotal > 0 && (
          <span className="ml-1 inline-grid min-h-[22px] min-w-[22px] place-items-center rounded-md border border-you/40 px-1.5 text-[12px] font-bold text-you-ink tabular-nums">
            {attentionTotal}
          </span>
        )}
        <span className="ml-auto text-muted" aria-hidden>
          <DsIcon name="arrow" size={18} />
        </span>
      </div>
      <p className="m-0 text-[13px] leading-snug text-muted">{lead}</p>
    </Link>
  );
}

function NowPanel({ liveFeed }: { liveFeed: HomeMobileLayoutProps["liveFeed"] }) {
  return (
    <Panel title={t("ui.now.3")} className="home-mobile-now">
      {liveFeed.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-0 p-0">
          {liveFeed.map((l) => (
            <li
              key={`${l.pid}-${l.card}`}
              className="flex gap-2.5 border-t border-line py-2.5 first:border-t-0 first:pt-0"
            >
              <span className="mt-2 size-2 shrink-0 animate-pulse rounded-full bg-agent" aria-hidden />
              <button
                type="button"
                className="mobile-touch min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-[13px] text-text"
                onClick={() => navigate(href.live(l.pid, l.card))}
              >
                <span className="font-mono text-agent-ink">{l.card}</span> · {l.pid}
                <div className="text-[12px] leading-snug text-muted">{l.text}</div>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13px] leading-relaxed text-muted">{t("ui.no.agents.running.when.a.card")}</p>
      )}
    </Panel>
  );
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
            title: "ui.team",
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

      <NeedsYouCard waiting={props.waiting} attentionTotal={props.attentionTotal} youProjects={props.youProjects} />
      <KpiStrip {...props} />
      <NowPanel liveFeed={props.liveFeed} />

      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full min-h-11 border-[#6b77a3]"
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

      <MobileFiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} props={props} />
    </div>
  );
}
