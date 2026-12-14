import type { AttentionItem } from "../../../domain/attention.ts";
import { formatAttentionAge } from "../../../domain/attention.ts";
import { PHASE_LABEL, type PhaseKey } from "../../../domain/card.ts";
import { TypeChip, type CardType } from "../../../shared/ui/ds/type-chip.tsx";
import { locale, t } from "../../i18n/index.ts";
import { itemKey } from "./attention-filters.ts";

const AMBER_STRIPE = "shadow-[inset_3px_0_0_0_var(--you)]";

export function AttentionQueueList({
  items,
  selectedKey,
  onSelect,
}: {
  items: AttentionItem[];
  selectedKey: string | null;
  onSelect: (item: AttentionItem) => void;
}) {
  if (!items.length) {
    return (
      <div
        className="rounded-[14px] border border-line bg-panel p-6 text-center text-[13px] leading-relaxed text-muted"
        role="status"
      >
        {t("ui.nothing.needs.your.decision.when.an")}
      </div>
    );
  }

  const sorted = [...items].sort((a, b) => (b.ageSeconds ?? 0) - (a.ageSeconds ?? 0));

  return (
    <div className="flex flex-col gap-3" data-attention-queue="">
      {sorted.map((it) => {
        const key = itemKey(it);
        const on = selectedKey === key;
        const phaseKey = it.phase as PhaseKey;
        const phaseLabel = phaseKey in PHASE_LABEL ? t(PHASE_LABEL[phaseKey]) : it.phase;
        return (
          <button
            key={key}
            type="button"
            data-attention-card=""
            aria-current={on ? "true" : undefined}
            className={[
              "orch-card-container flex min-h-[112px] w-full flex-col gap-2 rounded-[14px] border bg-panel p-3 pl-4 text-left",
              AMBER_STRIPE,
              on ? "border-you/50 ring-1 ring-you/25" : "border-line",
            ].join(" ")}
            onClick={() => onSelect(it)}
          >
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-faint">
              <TypeChip type={it.type as CardType} />
              {it.card ? <span className="font-mono">{it.card}</span> : null}
              <span>{it.projectName}</span>
              <span className="tabular-nums">{formatAttentionAge(it.ageSeconds, locale())}</span>
            </div>
            <span className="text-left text-[15px] font-semibold leading-snug text-text">{it.title}</span>
            {phaseLabel && it.card ? <span className="text-left text-[12px] text-muted">{phaseLabel}</span> : null}
            <span className="text-left text-[13.5px] font-medium leading-snug text-you-ink">{it.ask}</span>
          </button>
        );
      })}
    </div>
  );
}
