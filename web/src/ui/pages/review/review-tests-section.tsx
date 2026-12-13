import type { CardReview, ReviewTest } from "../../../domain/review.ts";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { RefChip, RichText } from "../../components/blocks.tsx";
import { LEVEL_LABEL } from "../../components/blocks.tsx";
import { t, when } from "../../i18n/index.ts";
import { criterionMark, TestList, testStatusTone, statusLabel } from "./review-shared.tsx";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";

export function Tests({ review }: { review: CardReview }) {
  if (!review.tests.length && !review.criteria.length) {
    return (
      <EmptyState
        icon="check"
        title={t("ui.no.tests.yet")}
        text={t("ui.tests.show.up.once.the.test")}
      />
    );
  }

  const byId = new Map(review.tests.map((t) => [t.id, t]));
  const linked = new Set(review.criteria.flatMap((c) => c.tests));
  const loose = review.tests.filter((t) => !linked.has(t.id));
  const levels = new Map<string, { total: number; passed: number; failed: number }>();
  for (const t of review.tests) {
    const l = levels.get(t.level || "other") ?? { total: 0, passed: 0, failed: 0 };
    l.total++;
    if (t.status === "passed") l.passed++;
    if (t.status === "failed") l.failed++;
    levels.set(t.level || "other", l);
  }

  const lastRun = review.tests
    .map((t) => t.ranAt)
    .filter(Boolean)
    .sort()
    .reverse()[0];

  return (
    <div className="flex flex-col gap-4">
      {levels.size > 0 && (
        <div className="review-kpi-grid">
          {[...levels].map(([level, l]) => (
            <KpiCard
              key={level}
              label={t(LEVEL_LABEL[level] ?? level.toUpperCase())}
              value={`${l.passed}/${l.total}`}
              sub={l.failed ? t("ui.failing", { n: l.failed }) : " "}
              tone={(l.failed ? "bad" : l.passed === l.total ? "ok" : "neutral") as StatusTone}
              icon="testtube"
            />
          ))}
        </div>
      )}

      <Panel
        title={t("ui.tests.by.criterion")}
        icon="testtube"
        sub={
          review.tests.length
            ? t("ui.tests.last.run", {
                n: review.tests.length,
                t: lastRun ? when(lastRun) : "—",
              })
            : undefined
        }
        className="[&>div:last-child]:p-0"
      >
        <DataTable className="border-0">
          <DataTableHead
            className="grid-cols-[120px_90px_110px_minmax(0,1fr)_120px] normal-case"
            columns={[t("ui.test"), t("ui.level"), t("ui.criterion"), t("ui.scenario"), t("ui.result")]}
          />
          {review.criteria.flatMap((c) => {
            const tests = c.tests.map((id) => byId.get(id)).filter((t): t is ReviewTest => !!t);
            if (tests.length) {
              return tests.map((test) => (
                <DataTableRow key={`${c.id}-${test.id}`} className="grid-cols-[120px_90px_110px_minmax(0,1fr)_120px]">
                  <span className="font-mono text-xs">{test.id}</span>
                  <span className="text-xs text-muted">
                    {test.level ? t(LEVEL_LABEL[test.level] ?? test.level) : "—"}
                  </span>
                  <span className="font-mono text-xs">{c.id}</span>
                  <span className="truncate text-[13px]">{test.scenario}</span>
                  <StatusChip tone={testStatusTone(test.status)}>{statusLabel(test.status)}</StatusChip>
                </DataTableRow>
              ));
            }
            const m = criterionMark(c.id, []);
            return (
              <DataTableRow key={c.id} className="grid-cols-[120px_90px_110px_minmax(0,1fr)_120px]">
                <span>—</span>
                <span>—</span>
                <span className="font-mono text-xs">{c.id}</span>
                <span className="truncate text-[13px] text-you-ink">
                  <RichText inline text={c.text.split("\n")[0] ?? c.id} />
                </span>
                <StatusChip tone={m.tone}>{t(m.label)}</StatusChip>
              </DataTableRow>
            );
          })}
        </DataTable>
      </Panel>

      {loose.length > 0 && (
        <Panel title={t("ui.tests.without.a.criterion")} icon="testtube">
          <TestList tests={loose} />
        </Panel>
      )}
    </div>
  );
}
