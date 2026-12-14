import type { AttentionItem } from "../../../domain/attention.ts";
import { formatAttentionAge } from "../../../domain/attention.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { TypeChip, type CardType } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { locale, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";

function asCardType(type: string): CardType | null {
  return type === "feature" || type === "bug" || type === "hotfix" ? type : null;
}

export type HomeAttentionQueueProps = {
  items: AttentionItem[];
  openId: string | null;
  onToggle: (cardId: string) => void;
  onReviewSequence: () => void;
  /** Mobile home: hide the project column on each line. */
  compact?: boolean;
};

export function HomeAttentionQueue({
  items,
  openId,
  onToggle,
  onReviewSequence,
  compact = false,
}: HomeAttentionQueueProps) {
  const sorted = [...items].sort((a, b) => (b.ageSeconds ?? 0) - (a.ageSeconds ?? 0));
  const loc = locale();

  return (
    <section
      aria-label={t("ui.decisions.queue")}
      className="home-attention overflow-hidden rounded-2xl border border-you/35 bg-panel"
      style={{
        background: "linear-gradient(180deg, color-mix(in srgb, var(--you) 8%, transparent), var(--panel))",
      }}
      data-testid={compact ? "home-mobile-attention-queue" : "home-attention-queue"}
    >
      <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-3.5">
        <span className="size-2 animate-pulse rounded-full bg-you" aria-hidden />
        <b className="text-[15px] font-semibold text-text">{t("ui.waiting.on.you")}</b>
        <span className="text-xs font-medium text-muted">
          {t("ui.decisions.waiting.for.you", { n: items.length })}
          {" · "}
          {t("ui.one.decision.per.line.oldest.first")}
        </span>
        <Button variant="you" size={36} className="ml-auto shrink-0" iconRight="arrow" onClick={onReviewSequence}>
          {t("ui.review.in.sequence")}
        </Button>
      </div>
      {sorted.map((d) => {
        const open = openId === d.card;
        const cardType = asCardType(d.type);
        return (
          <div
            key={`${d.pid}-${d.card}`}
            className={`home-dec ${open ? "home-dec--open" : ""}`}
            style={{ boxShadow: `inset 3px 0 0 ${STATUS_TONE.you.dot}` }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              className={compact ? "home-dec-top home-dec-top--compact" : "home-dec-top"}
              onClick={() => onToggle(d.card)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggle(d.card);
                }
              }}
            >
              <span className="font-mono text-xs text-you-ink">{d.card}</span>
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                {cardType ? <TypeChip type={cardType} /> : null}
                <span className="truncate">{d.title}</span>
              </span>
              {!compact && (
                <span className="truncate rounded-md border border-line-2 bg-raised px-2 py-0.5 text-xs text-text-2">
                  {d.projectName}
                </span>
              )}
              <span className="truncate text-[12.5px] text-muted">
                {d.phase} · {d.ask}
              </span>
              <span className="text-right text-xs text-faint tabular-nums whitespace-nowrap">
                {formatAttentionAge(d.ageSeconds, loc)}
              </span>
              <span className="grid place-items-center text-muted" aria-hidden>
                <DsIcon
                  name="chev"
                  size={16}
                  className={open ? "rotate-90 transition-transform" : "transition-transform"}
                />
              </span>
            </div>
            {open && (
              <div className="home-dec-detail flex flex-wrap items-center gap-2 px-[18px] py-2">
                <span className="min-w-0 flex-[1_1_260px] text-[13px] leading-5 text-text-2">{d.ask}</span>
                <Button variant="you" size={32} onClick={() => d.href.startsWith("/") && navigate(d.href)}>
                  {t("ui.open.review")}
                </Button>
                <Button variant="ghost" size={32} onClick={() => navigate(href.card(d.pid, d.card))}>
                  {t("ui.open.card")}
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
