import type { CardReview, Section } from "../../../domain/review.ts";
import { attention, proven, type AttentionKind } from "../../../domain/review.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { RefChip, RichText } from "../../components/blocks.tsx";
import { money, t as tr } from "../../i18n/index.ts";
import { duration } from "../../../domain/review.ts";
import { ALL } from "./review-shared.tsx";
import { criterionMark, TestRefChip } from "./review-shared.tsx";

const ATTENTION: Record<AttentionKind, { text: string; tone: StatusTone; icon: DsIconName }> = {
  gate: { text: "Documento esperando sua decisão", tone: "you", icon: "user" },
  finding: { text: "Achado aberto", tone: "you", icon: "alert" },
  failing: { text: "Teste falhando", tone: "bad", icon: "x" },
  untested: { text: "Critério sem teste", tone: "bad", icon: "target" },
  accepted: { text: "Achado aceito sem correção", tone: "neutral", icon: "check" },
  uncommitted: { text: "Arquivo sem commit", tone: "you", icon: "branch" },
  outside: { text: "Arquivo fora do plano", tone: "neutral", icon: "file" },
  reservations: { text: "Parecer aprovado com ressalvas", tone: "you", icon: "alert" },
};

const artifactLabel = (a: string) => {
  const ARTIFACT_LABEL: Record<string, string> = {
    feature: "Card refinado",
    analysis: "Análise técnica",
    test_design: "Plano de testes",
    tasks: "Plano de desenvolvimento",
    prompts: "Prompts",
    review: "Code review",
    test_report: "Relatório de testes",
    signoff: "Parecer de finalização",
  };
  return tr(ARTIFACT_LABEL[a.replace(/-/g, "_")] ?? a);
};

export function Overview({
  review,
  go,
}: {
  review: CardReview;
  go: (s: Section, more?: { layer?: string; file?: string }) => void;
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
      <div className="review-kpi-grid">
        <button type="button" className="review-kpi-hit" onClick={() => go("guided")}>
          <KpiCard
            label={tr("Arquivos")}
            value={String(review.files.length)}
            sub={`+${added} −${removed}`}
            tone="neutral"
            icon="file"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("tests")}>
          <KpiCard
            label={tr("Critérios provados")}
            value={`${p.proven} de ${p.total}`}
            sub={p.total > p.proven ? tr("{n} sem prova", { n: p.total - p.proven }) : tr("todos com teste")}
            tone={(p.proven === p.total ? "ok" : "you") as StatusTone}
            icon="target"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("tests")}>
          <KpiCard
            label={tr("Testes")}
            value={`${passed} de ${review.tests.length || "0"}`}
            sub={
              review.tests.some((t) => t.status === "failed")
                ? tr("com falha")
                : review.tests.length
                  ? tr("passando")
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
            label={tr("Achados abertos")}
            value={String(open)}
            sub={open ? tr("veja na revisão guiada") : tr("resolvidos no code review")}
            tone="bad"
            icon="bug"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("costs")}>
          <KpiCard
            label={tr("Lead time")}
            value={s.leadSeconds ? duration(s.leadSeconds) : "—"}
            sub={s.waitingSeconds ? tr("{t} de espera por você", { t: duration(s.waitingSeconds) }) : " "}
            tone="neutral"
            icon="clock"
          />
        </button>
        <button type="button" className="review-kpi-hit" onClick={() => go("costs")}>
          <KpiCard
            label={tr("Custo de IA")}
            value={money(s.cost)}
            sub={s.cost ? tr("{p}% retrabalho", { p: Math.round(s.reworkShare * 100) }) : " "}
            tone="neutral"
            icon="coin"
          />
        </button>
      </div>

      {(review.summary.delivers || review.summary.problem) && (
        <Panel title={tr("Contexto do card")} icon="card">
          {review.summary.problem && (
            <div className="mb-4">
              <div className="mb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">{tr("Antes")}</div>
              <RichText text={review.summary.problem} />
            </div>
          )}
          {review.summary.delivers && (
            <div>
              <div className="mb-1 text-[11px] font-semibold tracking-wide text-faint uppercase">
                {tr("O que o card entrega")}
              </div>
              <RichText text={review.summary.delivers} />
            </div>
          )}
        </Panel>
      )}

      <Panel title={tr("Precisa da sua atenção")} icon="hand" className="border-you/30 [&>div:last-child]:p-0">
        {!items.length ? (
          <div className="flex items-center gap-2.5 px-4 py-3 text-[13px] text-muted">
            <DsIcon name="check" size={16} className="text-ok" />
            {tr("Nada pendente: código, testes e achados em dia.")}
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
                    {tr(meta.text)}
                    {a.ids.length > 0 && <span className="ml-1.5 font-normal text-faint">({a.ids.length})</span>}
                  </div>
                  {a.ids.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {a.ids.slice(0, 12).map((id) =>
                        files || a.kind === "gate" ? (
                          <span
                            key={id}
                            className="rounded-md border border-line-2 bg-raised px-2 py-0.5 font-mono text-[11px]"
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
                  iconRight="chev"
                  onClick={() => go(a.section, files ? { layer: ALL } : {})}
                >
                  {tr("Ver")}
                </Button>
              </div>
            );
          })
        )}
      </Panel>

      {review.criteria.length > 0 && (
        <Panel title={tr("Critérios e os testes que os provam")} icon="target" className="[&>div:last-child]:p-0">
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
                    {tr(m.label)}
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
