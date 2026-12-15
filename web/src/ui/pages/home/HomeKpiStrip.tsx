import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Spark } from "../../components/spark.tsx";
import { money, t } from "../../i18n/index.ts";
import { WORD } from "../../words.ts";

export type HomeKpiStripProps = {
  layout?: "row" | "grid";
  waiting: number;
  youProjects: number;
  agents: number;
  openCards: number;
  readyCount: number;
  costTotal: number;
  costDelta: number | null;
  costDays: number[];
  onFilterYou: () => void;
  onFilterAgent: () => void;
};

export function HomeKpiStrip({
  layout = "row",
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
}: HomeKpiStripProps) {
  const costSub =
    costDelta === null
      ? costTotal
        ? t("ui.cost.no_comparison_baseline")
        : t("ui.cost.no_ai_usage")
      : t("ui.cost.change.vs_previous_week", { delta: `${costDelta > 0 ? "+" : ""}${costDelta}` });

  const youKpi = (
    <KpiCard
      className={layout === "grid" ? "h-[104px]" : undefined}
      label={t(WORD.you)}
      value={String(waiting)}
      sub={waiting ? t("ui.in.n.projects", { n: youProjects }) : t("ui.nothing.pending")}
      tone="you"
      icon="hand"
    />
  );

  const agentKpi = (
    <KpiCard
      className={layout === "grid" ? "h-[104px]" : undefined}
      label={t(WORD.agents)}
      value={String(agents)}
      sub={agents ? t("ui.agents.live_now") : t("ui.agents.none_working")}
      tone="agent"
      icon="bot"
    />
  );

  const progressKpi = (
    <KpiCard
      className={layout === "grid" ? "h-[104px]" : "min-w-0 flex-[1_1_180px]"}
      label={t(WORD.inProgress)}
      value={String(openCards)}
      sub={t("ui.in.n.projects", { n: readyCount })}
      tone="neutral"
      icon="card"
    />
  );

  const costKpi = (
    <div className={layout === "grid" ? "relative min-w-0" : "relative min-w-0 flex-[1_1_180px]"}>
      <KpiCard
        className={layout === "grid" ? "h-[104px]" : undefined}
        label={t("ui.7.days", { what: t(WORD.cost) })}
        value={money(costTotal)}
        sub={costSub}
        tone="neutral"
        icon="coin"
      />
      <div
        className={
          layout === "grid"
            ? "pointer-events-none absolute top-10 right-3 w-[64px]"
            : "pointer-events-none absolute top-11 right-4 w-[70px]"
        }
      >
        <Spark fluid values={costDays} color="var(--faint)" height={layout === "grid" ? 26 : 30} />
      </div>
    </div>
  );

  if (layout === "grid") {
    return (
      <div className="home-mobile-kpis grid grid-cols-2 gap-3" data-testid="home-kpi-strip">
        <button
          type="button"
          className="mobile-touch min-h-11 cursor-pointer border-0 bg-transparent p-0 text-left"
          onClick={onFilterYou}
        >
          {youKpi}
        </button>
        <button
          type="button"
          className="mobile-touch min-h-11 cursor-pointer border-0 bg-transparent p-0 text-left"
          onClick={onFilterAgent}
        >
          {agentKpi}
        </button>
        {progressKpi}
        {costKpi}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-wrap gap-3" data-testid="home-kpi-strip">
      <button
        type="button"
        className="min-w-0 flex-[1_1_180px] cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterYou}
      >
        {youKpi}
      </button>
      <button
        type="button"
        className="min-w-0 flex-[1_1_180px] cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterAgent}
      >
        {agentKpi}
      </button>
      {progressKpi}
      {costKpi}
    </div>
  );
}
