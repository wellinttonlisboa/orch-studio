import { useState } from "react";
import { actionButtonClassName } from "../../../shared/ui/ds/action-button.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { Empty } from "../../components/common.tsx";
import { useAttentionQuery } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, Link } from "../../router/index.ts";
import { AttentionDecisionSheet } from "./AttentionDecisionSheet.tsx";
import { attentionTabItems, itemKey, type AttentionTabKey } from "./attention-filters.ts";
import { AttentionQueueList } from "./AttentionQueueList.tsx";
import type { AttentionItem } from "../../../domain/attention.ts";
import { useAttentionPushPrompt } from "../../push/useAttentionPushPrompt.tsx";

export function AttentionPage() {
  const pushPrompt = useAttentionPushPrompt();
  const attentionQ = useAttentionQuery();
  const [tab, setTab] = useState<AttentionTabKey>("all");
  const [selected, setSelected] = useState<AttentionItem | null>(null);

  if (attentionQ.isLoading && !attentionQ.data) {
    return (
      <div className="attention-page mx-auto flex w-full max-w-lg flex-col gap-4 p-4 lg:max-w-4xl lg:p-6">
        <Skeleton h={28} className="w-48" />
        <Skeleton h={44} r={10} />
        <Skeleton h={120} r={14} />
        <Skeleton h={120} r={14} />
      </div>
    );
  }

  if (attentionQ.isError) {
    return (
      <div className="attention-page p-4 lg:p-6">
        <Empty
          fill
          icon="alert"
          tone="bad"
          title={t("ui.attention.page.error")}
          text={t("ui.attention.page.error.detail")}
          action={
            <Button variant="primary" onClick={() => void attentionQ.refetch()}>
              {t("ui.try.again")}
            </Button>
          }
        />
      </div>
    );
  }

  const attention = attentionQ.data ?? { projects: [], items: [], total: 0 };
  const items = attention.items;
  const approve = items.filter((it) => it.kind === "decision");
  const questions = items.filter((it) => it.kind === "wait" || it.kind === "workflow");
  const selectedKey = selected ? itemKey(selected) : null;

  const panel = (key: AttentionTabKey) => (
    <AttentionQueueList
      items={attentionTabItems(items, key)}
      selectedKey={selectedKey}
      onSelect={(it) => setSelected(it)}
    />
  );

  return (
    <>
      {pushPrompt.sheet}
      <div className="attention-page mx-auto flex w-full max-w-lg flex-col gap-4 p-4 text-text lg:max-w-4xl lg:gap-5 lg:p-6">
        <header className="flex flex-wrap items-center gap-2 max-md:sr-only lg:flex">
          <h1 className="text-[22px] font-semibold lg:text-[24px]">{t("ui.needs.you")}</h1>
          {attention.total > 0 && <StatusChip tone="you">{attention.total}</StatusChip>}
        </header>
        <p className="hidden text-[13px] leading-relaxed text-muted lg:block">{t("ui.attention.page.lead")}</p>

        {items.length === 0 ? (
          <Empty
            icon="hand"
            title={t("ui.all.caught.up")}
            text={t("ui.nothing.needs.your.decision.when.an")}
            action={
              <Link to={href.projects()} className={actionButtonClassName({ variant: "primary" })}>
                {t("ui.projects")}
              </Link>
            }
            fill
          />
        ) : (
          <SwipeTabs
            label={t("ui.needs.you")}
            value={tab}
            onChange={(k) => setTab(k as AttentionTabKey)}
            stretch
            mobileShell
            items={[
              { key: "all", label: t("ui.all"), count: items.length, tone: "you", panel: panel("all") },
              {
                key: "approve",
                label: t("ui.approve"),
                count: approve.length,
                tone: "you",
                panel: panel("approve"),
              },
              {
                key: "questions",
                label: t("ui.questions"),
                count: questions.length,
                tone: "you",
                panel: panel("questions"),
              },
            ]}
          />
        )}

        <AttentionDecisionSheet item={selected} open={!!selected} onClose={() => setSelected(null)} />
      </div>
    </>
  );
}
