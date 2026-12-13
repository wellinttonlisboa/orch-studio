import { modelLabel } from "../../../domain/models.ts";
import { duration, ranking, type CardReview } from "../../../domain/review.ts";
import { CostShareBar } from "../../../shared/ui/ds/cost-share-bar.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { RefChip } from "../../components/blocks.tsx";
import { money, t, when } from "../../i18n/index.ts";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";

const PHASE_NAME: Record<string, string> = {
  planning: "Planejamento",
  implementation: "Implementação",
  quality: "Qualidade",
  release: "Release",
  other: "Outros",
};
const CAUSE_LABEL: Record<string, string> = {
  review: "correções do review",
  defects: "correções de testes",
  retry: "nova tentativa",
  failure: "execução que falhou",
  rejected: "documento devolvido",
  answers: "dúvidas respondidas",
  rerun: "rodou de novo",
};

export function Costs({ review }: { review: CardReview }) {
  const s = review.costs.summary;
  const term = review.costs.terminal;
  if (!s.runs && !term.turns) {
    return (
      <EmptyState
        icon="scale"
        title={t("ui.no.runs.yet")}
        text={t("ui.cost.shows.up.once.agents.start")}
      />
    );
  }
  const causes = Object.fromEntries(Object.entries(s.causes).map(([k, v]) => [k, { ...v, rework: v.cost }]));
  const recent = [...review.costs.activities].reverse().slice(0, 30);
  const num = (v: number) =>
    new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(v);
  const phaseRows = ranking(s.phases);
  const modelRows = ranking(s.models);
  const maxPhase = Math.max(...phaseRows.map((r) => r.cost), 0.0001);

  return (
    <div className="flex flex-col gap-4">
      <div className="review-kpi-grid">
        <KpiCard
          label={t("ui.ai.cost")}
          value={money(s.cost)}
          sub={t("ui.run.runs", { n: s.runs })}
          tone="neutral"
          icon="coin"
        />
        <KpiCard
          label={t("ui.rework")}
          value={money(s.reworkCost)}
          tone={(s.reworkShare > 0.25 ? "you" : "neutral") as StatusTone}
          sub={`${t("ui.of.cost", { p: Math.round(s.reworkShare * 100) })} · ${t("ui.run.runs", { n: s.reworkRuns })}`}
          icon="alert"
        />
        <KpiCard
          label={t("ui.right.the.first.time")}
          value={`${Math.round(s.firstPassYield * 100)}%`}
          sub={t("ui.activities.without.rework")}
          tone="ok"
          icon="check"
        />
        <KpiCard
          label={t("ui.tokens.2")}
          value={num(s.tokensIn + s.tokensOut)}
          sub={t("ui.in.out", { i: num(s.tokensIn), o: num(s.tokensOut) })}
          tone="neutral"
          icon="key"
        />
        <KpiCard
          label={t("ui.lead.time")}
          value={s.leadSeconds ? duration(s.leadSeconds) : "—"}
          sub={t("ui.agents", { t: duration(s.agentSeconds) })}
          tone="neutral"
          icon="clock"
        />
        <KpiCard
          label={t("ui.waiting.for.the.developer")}
          value={duration(s.waitingSeconds)}
          tone={(s.blockedSeconds ? "bad" : "neutral") as StatusTone}
          sub={s.blockedSeconds ? t("ui.blocked.4", { t: duration(s.blockedSeconds) }) : " "}
          icon="hand"
        />
      </div>

      <p className="m-0 text-xs text-faint">{t("ui.on.pro.and.max.plans.the")}</p>

      {term.turns > 0 && (
        <Panel title={t("ui.claude.code.in.the.terminal")} icon="term">
          <div className="review-kpi-grid">
            <KpiCard
              label={t("ui.turns.2")}
              value={String(term.turns)}
              sub={term.seconds ? duration(term.seconds) : " "}
              tone="neutral"
              icon="chat"
            />
            <KpiCard
              label={t("ui.tokens.2")}
              value={num(term.tokensIn + term.tokensOut + term.cacheRead + term.cacheWrite)}
              sub={t("ui.in.out", { i: num(term.tokensIn), o: num(term.tokensOut) })}
              tone="neutral"
              icon="key"
            />
            <KpiCard label={t("ui.cache.read")} value={num(term.cacheRead)} sub=" " tone="neutral" icon="eye" />
            <KpiCard label={t("ui.cache.written")} value={num(term.cacheWrite)} sub=" " tone="neutral" icon="edit" />
          </div>
          <p className="mt-3 text-xs text-faint">
            {t(
              "ui.your.claude.code.conversations.on.this",
            )}
          </p>
        </Panel>
      )}

      <div className="review-cost-grid">
        {phaseRows.length > 0 && (
          <Panel title={t("ui.by.phase")} icon="coin" sub={t("ui.first.pass.and.rework")}>
            {phaseRows.map((r) => (
              <CostShareBar
                key={r.key}
                label={t(PHASE_NAME[r.key] ?? r.key)}
                cost={r.cost}
                share={r.cost / maxPhase}
                rework={r.rework}
                costLabel={money(r.cost)}
                title={`${t(PHASE_NAME[r.key] ?? r.key)} · ${money(r.cost)}`}
              />
            ))}
            <div className="mt-3 flex flex-wrap gap-3.5 text-xs text-faint">
              <span>
                <span className="mr-1.5 inline-block size-2 rounded-sm bg-violet" />
                {t("ui.first.pass")}
              </span>
              <span>
                <span className="mr-1.5 inline-block size-2 rounded-sm bg-you" />
                {t("ui.rework.2")}
              </span>
            </div>
          </Panel>
        )}
        {modelRows.length > 0 && (
          <Panel title={t("ui.by.model")} icon="sparkle" sub={t("ui.on.pro.and.max.plans.this")}>
            {modelRows.map((r) => (
              <div
                key={r.key}
                className="mb-2 grid h-7 grid-cols-[90px_minmax(0,1fr)_70px] items-center gap-2.5 last:mb-0"
              >
                <span className="text-[13px]">{modelLabel(r.key)}</span>
                <span className="h-2.5 overflow-hidden rounded-md bg-rail">
                  <span className="block h-full rounded-md bg-violet" style={{ width: `${r.share * 100}%` }} />
                </span>
                <span className="text-right font-mono text-xs tabular-nums">{money(r.cost)}</span>
              </div>
            ))}
          </Panel>
        )}
      </div>

      {[s.skills, causes].map((bucket, idx) => {
        const rows = ranking(bucket);
        if (!rows.length) return null;
        const title = idx === 0 ? t("ui.by.skill") : t("ui.rework.by.cause");
        return (
          <Panel key={title} title={title} icon="route">
            {rows.map((r) => (
              <CostShareBar
                key={r.key}
                label={idx === 0 ? r.key : t(CAUSE_LABEL[r.key] ?? r.key)}
                cost={r.cost}
                share={r.share}
                rework={r.rework}
                costLabel={money(r.cost)}
              />
            ))}
          </Panel>
        );
      })}

      {recent.length > 0 && (
        <Panel title={t("ui.runs")} icon="history" className="[&>div:last-child]:p-0">
          <DataTable className="border-0">
            <DataTableHead
              className="grid-cols-[12px_100px_auto_minmax(0,1fr)_90px] normal-case"
              columns={["", t("ui.activity.2"), t("ui.refs"), t("ui.when"), t("ui.cost.2")]}
            />
            {recent.map((a, i) => (
              <DataTableRow key={`${a.key}${a.end}${i}`} className="grid-cols-[12px_100px_auto_minmax(0,1fr)_90px]">
                <span className="size-2 rounded-full" style={{ background: a.ok ? "var(--ok)" : "var(--bad)" }} />
                <span className="font-mono text-xs">{a.key}</span>
                <span className="flex flex-wrap gap-1">
                  {a.step && <RefChip id={a.step} />}
                  {a.rework && (
                    <StatusChip tone="you" noBar>
                      {t(CAUSE_LABEL[a.cause] ?? a.cause)}
                    </StatusChip>
                  )}
                </span>
                <span className="text-[11.5px] text-faint">
                  {[a.model, duration(a.seconds), when(a.end)].filter(Boolean).join(" · ")}
                </span>
                <span className="text-right font-mono text-xs">{money(a.cost)}</span>
              </DataTableRow>
            ))}
          </DataTable>
        </Panel>
      )}
    </div>
  );
}
