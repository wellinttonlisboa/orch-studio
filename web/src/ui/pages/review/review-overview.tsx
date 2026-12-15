import type { CardReview, Section } from "../../../domain/review.ts";
import { attention, proven, type AttentionKind } from "../../../domain/review.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { RefChip, RichText } from "../../components/blocks.tsx";
import { money, t } from "../../i18n/index.ts";
import { duration } from "../../../domain/review.ts";
import { ALL } from "./review-shared.tsx";
import { criterionMark, TestRefChip } from "./review-shared.tsx";

const ATTENTION: Record<AttentionKind, { text: string; tone: StatusTone; icon: DsIconName }> = {
  gate: { text: "ui.document.awaiting.your.decision", tone: "you", icon: "user" },
  finding: { text: "ui.open.finding", tone: "you", icon: "alert" },
  failing: { text: "ui.failing.test", tone: "bad", icon: "x" },
  untested: { text: "ui.criterion.without.a.test", tone: "bad", icon: "target" },
  accepted: { text: "ui.finding.accepted.without.a.fix", tone: "neutral", icon: "check" },
  uncommitted: { text: "ui.uncommitted.file", tone: "you", icon: "branch" },
  outside: { text: "ui.file.outside.the.plan", tone: "neutral", icon: "file" },
  reservations: { text: "ui.signoff.approved.with.caveats", tone: "you", icon: "alert" },
};

const artifactLabel = (a: string) => {
  const ARTIFACT_LABEL: Record<string, string> = {
    feature: "ui.refined.card",
    analysis: "ui.technical.analysis",
    test_design: "ui.test.plan",
    tasks: "ui.development.plan",
    prompts: "ui.prompts",
    review: "ui.code.review",
    test_report: "ui.test.report",
    signoff: "ui.signoff",
  };
  return t(ARTIFACT_LABEL[a.replace(/-/g, "_")] ?? a);
};

export function Overview({
  review,
  go,
  mobile,
}: {
  review: CardReview;
  go: (s: Section, more?: { layer?: string; file?: string }) => void;
  mobile?: boolean;
}) {
  const items = attention(review);
  const p = proven(review);
  const s = review.costs.summary;
  const added = review.files.reduce((n, f) => n + f.added, 0);
  const removed = review.files.reduce((n, f) => n + f.removed, 0);
  const open = review.findings.filter((f) => f.status === "open").length;
  const passed = review.tests.filter((t) => t.status === "passed").length;
  const testStatus = new Map(review.tests.map((t) => [t.id, t.status]));

  return (
    <div className="flex flex-col gap-4">
      <div className={mobile ? "review-kpi-grid review-kpi-grid--mobile" : "review-kpi-grid"}>
        <button type="button" className="review-kpi-hit" onClick={() => go("guided")}>
          <KpiCard
            label={t("ui.files")}
            value={String(review.files.length)}
            sub={`+${added} −${removed}`}
            tone="neutral"
            icon="file"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("tests")}>
          <KpiCard
            label={t("ui.criteria.proven")}
            value={t("ui.of.criteria", { done: p.proven, total: p.total })}
            sub={p.total > p.proven ? t("ui.without.proof", { n: p.total - p.proven }) : t("ui.all.with.test")}
            tone={(p.proven === p.total ? "ok" : "you") as StatusTone}
            icon="target"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("tests")}>
          <KpiCard
            label={t("ui.tests")}
            value={t("ui.of.done", { done: passed, total: review.tests.length })}
            sub={
              review.tests.some((t) => t.status === "failed")
                ? t("ui.failed.5")
                : review.tests.length
                  ? t("ui.passing")
                  : " "
            }
            tone={
              (review.tests.some((t) => t.status === "failed")
                ? "bad"
                : passed === review.tests.length && review.tests.length
                  ? "ok"
                  : "neutral") as StatusTone
            }
            icon="testtube"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("guided")}>
          <KpiCard
            label={t("ui.open.findings.2")}
            value={String(open)}
            sub={open ? t("ui.see.in.guided.review") : t("ui.resolved.in.code.review")}
            tone="bad"
            icon="bug"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("costs")}>
          <KpiCard
            label={t("ui.lead.time")}
            value={s.leadSeconds ? duration(s.leadSeconds) : "—"}
            sub={s.waitingSeconds ? t("ui.waiting.on.you.3", { t: duration(s.waitingSeconds) }) : " "}
            tone="neutral"
            icon="clock"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("costs")}>
          <KpiCard
            label={t("ui.ai.cost")}
            value={money(s.cost)}
            sub={s.cost ? t("ui.rework.4", { p: Math.round(s.reworkShare * 100) }) : " "}
            tone="neutral"
            icon="coin"
          />
        </button>
      </div>

      {(review.summary.delivers || review.summary.problem) && (
        <Panel title={t("ui.card.context")} icon="card">
          {review.summary.problem && (
            <div className="mb-4">
              <div className="mb-1 text-xs font-semibold tracking-wide text-faint uppercase">{t("ui.before")}</div>
              <RichText text={review.summary.problem} />
            </div>
          )}
          {review.summary.delivers && (
            <div>
              <div className="mb-1 text-xs font-semibold tracking-wide text-faint uppercase">
                {t("ui.what.the.card.delivers")}
              </div>
              <RichText text={review.summary.delivers} />
            </div>
          )}
        </Panel>
      )}

      <Panel title={t("ui.needs.your.attention")} icon="hand" className="border-you/30 [&>div:last-child]:p-0">
        {!items.length ? (
          <div className="flex items-center gap-2.5 px-4 py-3 text-[13px] text-muted">
            <DsIcon name="check" size={16} className="text-ok" />
            {t("ui.nothing.pending.code.tests.and.findings")}
          </div>
        ) : (
          items.map((a) => {
            const meta = ATTENTION[a.kind];
            const files = a.kind === "uncommitted" || a.kind === "outside";
            return (
              <div
                key={a.kind}
                className="grid min-h-[52px] grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-line px-4 py-3 first:border-t-0"
              >
                <span className="size-2 rounded-full" style={{ background: STATUS_TONE[meta.tone].dot }} />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-text">
                    {t(meta.text)}
                    {a.ids.length > 0 && <span className="ml-1.5 font-normal text-faint">({a.ids.length})</span>}
                  </div>
                  {a.ids.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {a.ids.slice(0, 12).map((id) =>
                        files || a.kind === "gate" ? (
                          <span
                            key={id}
                            className="rounded-md border border-line-2 bg-raised px-2 py-0.5 font-mono text-xs"
                          >
                            {a.kind === "gate" ? artifactLabel(id) : id}
                          </span>
                        ) : (
                          <RefChip key={id} id={id} />
                        ),
                      )}
                    </div>
                  )}
                </div>
                <Button
                  variant="neutral"
                  size={32}
                  iconRight="arrow"
                  onClick={() => go(a.section, files ? { layer: ALL } : {})}
                >
                  {t("ui.view")}
                </Button>
              </div>
            );
          })
        )}
      </Panel>

      {review.criteria.length > 0 && (
        <Panel title={t("ui.criteria.and.the.tests.that.prove")} icon="target" className="[&>div:last-child]:p-0">
          {review.criteria.map((c) => {
            const m = criterionMark(
              c.id,
              c.tests.map((t) => testStatus.get(t) ?? ""),
            );
            return (
              <div key={c.id} className="border-t border-line px-4 py-3 first:border-t-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <RefChip id={c.id} />
                  <span className="text-xs font-semibold" style={{ color: STATUS_TONE[m.tone].ink }}>
                    {t(m.label)}
                  </span>
                </div>
                <RichText text={c.text} />
                {c.tests.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {c.tests.map((t) => (
                      <TestRefChip key={t} id={t} status={testStatus.get(t) ?? ""} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </Panel>
      )}
    </div>
  );
}
