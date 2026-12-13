import { decisionLabel, pendingDecision, PHASE_LABEL, type CardSummary } from "../../../domain/card.ts";
import { reviewQueueCards } from "../../../domain/review.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, navigate } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";
import { when } from "../../i18n/index.ts";

export function ReviewQueue({
  pid,
  cards,
  currentCardId,
}: {
  pid: string;
  cards: CardSummary[];
  currentCardId: string;
}) {
  const queue = reviewQueueCards(cards).sort(
    (a, b) => Date.parse(a.updatedAt ?? "") - Date.parse(b.updatedAt ?? ""),
  );
  if (!queue.length) return null;

  const openNext = () => {
    const idx = queue.findIndex((c) => c.id === currentCardId);
    const next = queue[idx + 1] ?? queue[0];
    if (next) navigate(href.review(pid, next.id));
  };

  return (
    <section
      aria-label={tr("Fila de revisão")}
      className="review-queue overflow-hidden rounded-2xl border border-line bg-panel"
    >
      <div className="review-queue-head">
        <span className="review-queue-dot" aria-hidden />
        <b className="text-[15px] font-semibold text-text">{tr("Precisa de você")}</b>
        <span className="text-xs font-medium text-muted tabular-nums">{queue.length}</span>
        <span className="text-[12.5px] text-faint">{tr("uma decisão por linha, a mais antiga primeiro")}</span>
        <Button variant="you" size={36} className="ml-auto" iconRight="arrow" onClick={openNext}>
          {tr("Revisar em sequência")}
        </Button>
      </div>
      {queue.map((c) => {
        const d = pendingDecision(c)!;
        const on = c.id === currentCardId;
        const strip = STATUS_TONE.you.dot;
        return (
          <div
            key={c.id}
            className={`review-queue-row ${on ? "review-queue-row--on" : ""}`}
            style={{ boxShadow: `inset 3px 0 0 ${strip}` }}
          >
            <span className="font-mono text-xs text-you-ink">{c.id}</span>
            <span className="flex min-w-0 items-center gap-2 font-semibold">
              <TypeChip type={c.type} />
              <span className="truncate">{c.title}</span>
            </span>
            <span className="truncate text-xs text-muted">{tr(PHASE_LABEL[c.phase])}</span>
            <span className="truncate text-[13px] font-medium text-you-ink">
              {d.reason ? tr(d.reason, d.vars) : tr(decisionLabel(d))}
            </span>
            <span className="text-right text-xs text-faint tabular-nums whitespace-nowrap">
              {when(c.updatedAt)}
            </span>
            <Button
              variant={on ? "you" : "neutral"}
              size={32}
              onClick={() => navigate(href.review(pid, c.id))}
            >
              {on ? tr("Revisão aberta") : tr("Abrir revisão")}
            </Button>
          </div>
        );
      })}
    </section>
  );
}