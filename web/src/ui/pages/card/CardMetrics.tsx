import { money, t } from "../../i18n/index.ts";
import type { CardDetail, Screen } from "../../../domain/card.ts";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";

export function CardMetrics({ card, screen }: { card: CardDetail; screen: Screen }) {
  if (screen !== "quality" && screen !== "homolog" && screen !== "production") return null;

  const openFindings = card.findings.filter((f) => f.status === "open").length;
  const resolved = card.findings.length - openFindings;
  const passed = card.tests.filter((t) => t.result === "passed").length;
  const covered = card.criteria.filter((c) =>
    card.tests.some((t) => t.criteria.includes(c.id) && t.result === "passed"),
  ).length;

  if (screen === "quality") {
    return (
      <div className="card-metrics">
        <KpiCard
          label={t("ui.open.findings.2")}
          value={String(openFindings)}
          sub={
            card.findings.length
              ? t("ui.of.resolved.in.code.review", { done: resolved, total: card.findings.length })
              : t("ui.no.findings.recorded")
          }
          tone="bad"
          icon="bug"
        />
        <KpiCard
          label={t("ui.tests")}
          value={t("ui.of", { done: passed, total: card.tests.length })}
          sub={
            card.tests.some((t) => t.result === "failed")
              ? t("ui.there.are.failing.cases")
              : t("ui.unit.and.integration.passing")
          }
          tone={passed === card.tests.length && passed ? "ok" : "you"}
          icon="testtube"
        />
        <KpiCard
          label={t("ui.traceability")}
          value={t("ui.of", { done: covered, total: card.criteria.length })}
          sub={t("ui.criteria.with.passing.test")}
          tone={covered === card.criteria.length && covered ? "ok" : "you"}
          icon="target"
        />
        <KpiCard
          label={t("ui.ai.cost")}
          value={money(card.cost)}
          sub={t("ui.activities.2", { n: card.facts.activities })}
          tone="neutral"
          icon="coin"
        />
      </div>
    );
  }

  return (
    <div className="card-metrics card-metrics--pair">
      <KpiCard
        className="rounded-[10px]"
        label={t("ui.tests")}
        value={t("ui.of", { done: passed, total: card.tests.length })}
        sub={t("ui.passing")}
        tone={passed === card.tests.length && passed ? "ok" : "you"}
        icon="testtube"
      />
      <KpiCard
        className="rounded-[10px]"
        label={t("ui.ai.cost")}
        value={money(card.cost)}
        sub={t("ui.activities.2", { n: card.facts.activities })}
        tone="neutral"
        icon="coin"
      />
    </div>
  );
}
