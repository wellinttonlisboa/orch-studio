import type { SprintNumbers } from "../../../domain/sprint.ts";
import { sprintDateRangeShort, sprintDayLabel, waitingCardHint } from "../../../domain/sprints-page.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { grid4ClassName } from "../../../shared/ui/ds/layout.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { BurndownChart } from "./BurndownChart.tsx";

export function SprintsCurrentHero({
  pid,
  sprint,
  chartHeight,
  className,
  testId = "sprints-current-hero",
  touchOpen,
}: {
  pid: string | null;
  sprint: SprintNumbers;
  chartHeight: number;
  className?: string;
  testId?: string;
  touchOpen?: boolean;
}) {
  const waitHint = waitingCardHint(sprint);
  const title = sprint.state === "current" ? t("ui.from.today", { name: sprint.name }) : sprint.name;
  const openBtnClass = touchOpen ? "mobile-touch shrink-0" : undefined;

  return (
    <div className={cn("sprints-current-hero", className)} data-testid={testId}>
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
      <section
        className="overflow-hidden rounded-2xl border border-line bg-panel"
        style={{ boxShadow: `inset 3px 0 0 ${STATUS_TONE.agent.dot}` }}
      >
        <header className="flex min-h-[52px] items-center gap-2.5 border-b border-line px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-line-2 bg-raised text-muted">
            <DsIcon name="flag" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-text">{title}</div>
            <div className="text-xs text-faint">
              {sprintDateRangeShort(sprint)} · {sprintDayLabel(sprint)}
              {sprint.goal ? ` · ${sprint.goal}` : ""}
            </div>
          </div>
          <Button
            variant="neutral"
            size={36}
            className={openBtnClass}
            iconRight="arrow"
            onClick={() => navigate(href.sprints(pid, sprint.id))}
          >
            {t("ui.open")}
          </Button>
        </header>
        <div className="px-4 pb-4 pt-2">
          <BurndownChart sprint={sprint} height={chartHeight} />
        </div>
      </section>
    </div>
  );
}
