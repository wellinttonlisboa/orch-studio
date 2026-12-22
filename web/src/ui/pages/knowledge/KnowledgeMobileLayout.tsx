import type { Knowledge, KnowledgeEntry, KnowledgeKind } from "../../../domain/knowledge.ts";
import type { KnowledgePageTab } from "../../../domain/rag.ts";
import { RichText } from "../../components/blocks.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Count } from "../../../shared/ui/ds/count.tsx";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t } from "../../i18n/index.ts";
import {
  ADR_STATUS_LABEL,
  ADR_STATUS_TONE,
  KNOWLEDGE_TABS,
  RAG_TABS,
  isKnowledgeKind,
  kindShort,
  listForKind,
  pendingForKind,
  scopeLabel,
  tabMeta,
} from "./knowledge-shared.ts";
import { RagKnowledgePanel } from "./RagKnowledgePanel.tsx";
import { useRag } from "../../context.tsx";

export type KnowledgeMobileLayoutProps = {
  pid: string;
  tab: KnowledgePageTab;
  onTab: (k: KnowledgePageTab) => void;
  k: Knowledge;
  busy: string | null;
  onStop: () => void;
  onGenerate: () => void;
  onNew: () => void;
  onAccept: (id: string) => void;
  onDiscard: (id: string) => void;
};

function ReadOnlyBanner() {
  return (
    <Banner
      icon="monitor"
      title={t("ui.knowledge.mobile.edit_on_desktop.title")}
      data-testid="knowledge-mobile-readonly-banner"
    >
      {t("ui.knowledge.mobile.edit_on_desktop.text")}
    </Banner>
  );
}

function EntryCard({ entry }: { entry: KnowledgeEntry }) {
  const superseded = entry.kind === "adr" && entry.status === "superseded";
  return (
    <div className="rounded-xl border border-line bg-raised/40 p-3">
      {entry.kind === "adr" ? (
        <>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[12px] text-faint">{entry.id}</span>
            <StatusChip tone={ADR_STATUS_TONE[entry.status] ?? "neutral"}>
              {t(ADR_STATUS_LABEL[entry.status] ?? entry.status)}
            </StatusChip>
          </div>
          <div className={`text-[14px] font-semibold ${superseded ? "line-through text-muted" : "text-text"}`}>
            {entry.title}
          </div>
          {entry.source ? (
            <div className="mt-1 text-[12px] text-muted">{t("ui.from", { source: entry.source })}</div>
          ) : null}
        </>
      ) : entry.kind === "rule" ? (
        <>
          <div className="font-semibold text-text">{entry.title}</div>
          {entry.body ? <p className="mt-1 line-clamp-3 text-[12.5px] text-muted">{entry.body}</p> : null}
        </>
      ) : (
        <RichText inline text={entry.body || entry.title} />
      )}
      <div className="mt-2 text-[12px] text-faint">{scopeLabel(entry)}</div>
    </div>
  );
}

function tabIcon(kind: KnowledgeKind) {
  if (kind === "rule") return <DsIcon name="checks" size={16} />;
  if (kind === "memory") return <DsIcon name="bulb" size={16} />;
  return <DsIcon name="scale" size={16} />;
}

export function KnowledgeMobileLayout(props: KnowledgeMobileLayoutProps) {
  const rag = useRag(props.pid);
  const proposals = isKnowledgeKind(props.tab) ? props.k.proposals.filter((p) => p.kind === props.tab) : [];
  return (
    <div className="flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="knowledge-mobile">
      <h2 className="m-0 text-[18px] font-bold text-text">{t("ui.project.knowledge")}</h2>
      <p className="m-0 text-[13px] text-muted">{t("ui.what.holds.for.every.card.in")}</p>
      <div className="flex flex-wrap gap-2">
        {props.k.running ? (
          <Button
            variant="danger"
            size={36}
            className="mobile-touch flex-1 min-h-11"
            icon="stop"
            disabled={props.busy === "knowledge:stop"}
            onClick={props.onStop}
          >
            {t("ui.stop.the.agent")}
          </Button>
        ) : (
          <Button
            variant="neutral"
            size={36}
            className="mobile-touch flex-1 min-h-11"
            icon="sparkle"
            onClick={props.onGenerate}
          >
            {t("ui.generate.with.the.agent")}
          </Button>
        )}
        <Button variant="primary" size={36} className="mobile-touch flex-1 min-h-11" icon="plus" onClick={props.onNew}>
          {t("ui.new")}
        </Button>
      </div>
      {props.k.running && (
        <Banner
          tone="agent"
          leading={<span className="size-2.5 shrink-0 animate-pulse rounded-full bg-agent" aria-hidden />}
          title={t("ui.agent.working.2")}
          sub={t("ui.reading.the.code.and.the.delivered")}
        />
      )}
      <ReadOnlyBanner />
      {proposals.length > 0 && (
        <section className="rounded-2xl border border-you/40 bg-panel">
          <header className="flex items-center gap-2 border-b border-line px-3.5 py-3">
            <DsIcon name="sparkle" size={16} className="text-you-ink" />
            <span className="flex-1 font-semibold">{t("ui.agent.suggestions")}</span>
            <Count n={proposals.length} tone="you" />
          </header>
          {proposals.map((p) => (
            <div key={p.id} className="border-t border-line px-3 py-3">
              <div className="mb-1 text-xs font-bold uppercase text-muted">{kindShort(p.kind)}</div>
              <div className="font-semibold text-text">{p.title}</div>
              {p.reason ? (
                <div className="text-[12.5px] text-muted">
                  <RichText inline text={p.reason} />
                </div>
              ) : null}
              <div className="mt-2 flex gap-2">
                <Button
                  variant="ghost"
                  size={32}
                  className="mobile-touch"
                  disabled={!!props.busy}
                  onClick={() => props.onDiscard(p.id)}
                >
                  {t("ui.discard")}
                </Button>
                <Button
                  variant="you"
                  size={32}
                  className="mobile-touch flex-1"
                  icon="check"
                  disabled={!!props.busy}
                  onClick={() => props.onAccept(p.id)}
                >
                  {t("ui.accept")}
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}
      <SwipeTabs
        label={t("ui.knowledge")}
        value={props.tab}
        onChange={(key) => props.onTab(key as KnowledgePageTab)}
        stretch
        mobileShell
        items={[
          ...KNOWLEDGE_TABS.map((tab) => ({
            key: tab.key,
            label: t(tab.label),
            count: listForKind(props.k, tab.key).length,
            tone: pendingForKind(props.k, tab.key) > 0 ? ("you" as const) : undefined,
            icon: tabIcon(tab.key),
            panel: (() => {
              const rows = listForKind(props.k, tab.key);
              const meta = tabMeta(tab.key);
              const icon = meta.icon === "check" ? "checks" : meta.icon === "brain" ? "bulb" : "scale";
              return rows.length ? (
                <div className="flex flex-col gap-2">
                  {rows.map((e) => (
                    <EntryCard key={e.id} entry={e} />
                  ))}
                </div>
              ) : (
                <EmptyState icon={icon} title={t("ui.nothing.here.yet")} text={t("ui.write.the.first.one.in.new")} />
              );
            })(),
          })),
          ...RAG_TABS.map((tab) => ({
            key: tab.key,
            label: t(tab.label),
            count: tab.key === "gaps" ? rag.openGaps : tab.key === "rag" ? rag.chunks : rag.sources.length,
            icon: <DsIcon name={tab.icon} size={16} />,
            panel: <RagKnowledgePanel pid={props.pid} tab={tab.key} rag={rag} />,
          })),
        ]}
      />
    </div>
  );
}
