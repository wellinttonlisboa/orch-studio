import type { AttentionItem } from "../../../domain/attention.ts";
import { formatAttentionAge } from "../../../domain/attention.ts";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip, type CardType } from "../../../shared/ui/ds/type-chip.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { useAttention } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, Link } from "../../router/index.ts";

function DecisionList({ items }: { items: AttentionItem[] }) {
  if (!items.length) {
    return (
      <div className="rounded-[14px] border border-line bg-panel p-6 text-center text-[13px] text-muted">
        {t("ui.nothing.needs.your.decision.when.an")}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {items.map((it) => (
        <Link
          key={`${it.pid}-${it.card}`}
          to={it.href.startsWith("/") ? it.href : href.card(it.pid, it.card)}
          className="orch-card-container flex min-h-[112px] flex-col gap-2 rounded-[14px] border border-line bg-panel p-3 pl-4 text-left shadow-[inset_3px_0_0_0_#f5a524]"
        >
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-faint">
            <TypeChip type={it.type as CardType} />
            <span className="font-mono">{it.card}</span>
            <span>{it.projectName}</span>
            <span>{formatAttentionAge(it.ageSeconds)}</span>
          </div>
          <span className="text-[15px] font-semibold text-text">{it.title}</span>
          <span className="text-[13.5px] font-medium text-you-ink">{it.ask}</span>
        </Link>
      ))}
    </div>
  );
}

export function AttentionPlaceholderPage() {
  const attention = useAttention();
  const items = attention.items;
  const approve = items.filter((it) => it.kind === "decision");
  const questions = items.filter((it) => it.kind === "workflow" || it.kind === "wait");

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 p-4 text-text">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[22px] font-semibold text-text">{t("ui.needs.you")}</h1>
        {attention.total > 0 && <StatusChip tone="you">{attention.total}</StatusChip>}
      </div>
      <p className="text-[13px] leading-relaxed text-muted">{t("ui.attention.placeholder.body")}</p>
      <SwipeTabs
        label={t("ui.needs.you")}
        value="all"
        stretch
        items={[
          { key: "all", label: t("ui.all"), count: items.length, tone: "you", panel: <DecisionList items={items} /> },
          {
            key: "approve",
            label: t("ui.approve"),
            count: approve.length,
            tone: "you",
            panel: <DecisionList items={approve} />,
          },
          {
            key: "questions",
            label: t("ui.questions"),
            count: questions.length,
            tone: "you",
            panel: <DecisionList items={questions} />,
          },
        ]}
      />
      <Link
        to={href.projects()}
        className="inline-flex h-11 items-center justify-center rounded-[10px] border border-line-2 px-4 text-[14px] font-semibold text-text"
      >
        {t("ui.projects")}
      </Link>
    </div>
  );
}
