import { money, t as tr } from "../../i18n/index.ts";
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
          label={tr("Achados abertos")}
          value={String(openFindings)}
          sub={
            card.findings.length
              ? tr("{done} de {total} resolvidos no code review", { done: resolved, total: card.findings.length })
              : tr("nenhum achado registrado")
          }
          tone="bad"
          icon="bug"
        />
        <KpiCard
          label={tr("Testes")}
          value={tr("{done} de {total}", { done: passed, total: card.tests.length })}
          sub={
            card.tests.some((t) => t.result === "failed") ? tr("há casos falhando") : tr("unit e integration passando")
          }
          tone={passed === card.tests.length && passed ? "ok" : "you"}
          icon="testtube"
        />
        <KpiCard
          label={tr("Rastreio")}
          value={tr("{done} de {total}", { done: covered, total: card.criteria.length })}
          sub={tr("critérios com teste aprovado")}
          tone={covered === card.criteria.length && covered ? "ok" : "you"}
          icon="target"
        />
        <KpiCard
          label={tr("Custo de IA")}
          value={money(card.cost)}
          sub={tr("{n} atividades", { n: card.facts.activities })}
          tone="neutral"
          icon="coin"
        />
      </div>
    );
  }

  return (
    <div className="card-metrics">
      <KpiCard
        label={tr("Testes")}
        value={tr("{done} de {total}", { done: passed, total: card.tests.length })}
        sub={tr("passando")}
        tone={passed === card.tests.length && passed ? "ok" : "you"}
        icon="testtube"
      />
      <KpiCard
        label={tr("Custo de IA")}
        value={money(card.cost)}
        sub={tr("{n} atividades", { n: card.facts.activities })}
        tone="neutral"
        icon="coin"
      />
    </div>
  );
}
