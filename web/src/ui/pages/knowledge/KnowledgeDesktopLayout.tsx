import type { Knowledge, KnowledgeEntry, KnowledgeKind } from "../../../domain/knowledge.ts";
import { RichText } from "../../components/blocks.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Count } from "../../../shared/ui/ds/count.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t } from "../../i18n/index.ts";
import {
  type KnowledgeTab,
  ADR_STATUS_LABEL,
  ADR_STATUS_TONE,
  KNOWLEDGE_TABS,
  kindShort,
  listForKind,
  scopeLabel,
  tabMeta,
} from "./knowledge-shared.ts";

export type KnowledgeDesktopLayoutProps = {
  tab: KnowledgeKind;
  onTab: (k: KnowledgeTab) => void;
  mcpCount: number;
  k: Knowledge;
  busy: string | null;
  onStop: () => void;
  onGenerate: () => void;
  onNew: () => void;
  onOpenEditor: (path: string) => void;
  onAccept: (id: string) => void;
  onDiscard: (id: string) => void;
  onRemove: (kind: KnowledgeKind, id: string) => void;
  onStatus: (id: string, status: string) => void;
};

/** The Knowledge tabs on desktop: ADRs, rules, memories and MCP servers. */
export function KnowledgeTabs({
  tab,
  onTab,
  k,
  mcpCount,
}: {
  tab: KnowledgeTab;
  onTab: (k: KnowledgeTab) => void;
  k: Knowledge;
  mcpCount: number;
}) {
  return (
    <SegGroup<KnowledgeTab>
      label={t("ui.type")}
      className="self-start"
      value={tab}
      onChange={onTab}
      items={[
        ...KNOWLEDGE_TABS.map((x) => ({
          k: x.key as KnowledgeTab,
          label: t(x.label),
          icon: tabIcon(x.key),
          count: listForKind(k, x.key).length,
        })),
        { k: "mcp" as const, label: t("ui.mcp.tab"), icon: <DsIcon name="plug" size={16} />, count: mcpCount },
      ]}
    />
  );
}

function tabIcon(kind: KnowledgeKind) {
  if (kind === "rule") return <DsIcon name="checks" size={16} />;
  if (kind === "memory") return <DsIcon name="bulb" size={16} />;
  return <DsIcon name="scale" size={16} />;
}

function Suggestions({
  proposals,
  busy,
  onAccept,
  onDiscard,
}: {
  proposals: KnowledgeEntry[];
  busy: string | null;
  onAccept: (id: string) => void;
  onDiscard: (id: string) => void;
}) {
  if (!proposals.length) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-you/40 bg-panel">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <DsIcon name="sparkle" size={16} className="text-you-ink" />
        <span className="flex-1 font-semibold text-text">{t("ui.agent.suggestions")}</span>
        <span className="text-xs text-faint">{t("ui.accept.what.makes.sense.the.rest")}</span>
        <Count n={proposals.length} tone="you" />
      </header>
      {proposals.map((p) => (
        <div
          key={p.id}
          className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line px-4 py-3"
        >
          <span className="text-[12px] font-semibold uppercase text-muted">{kindShort(p.kind)}</span>
          <div className="min-w-0">
            <div className="truncate font-semibold text-text">{p.title}</div>
            {p.reason ? (
              <div className="text-[12.5px] text-muted">
                <RichText inline text={p.reason} />
              </div>
            ) : null}
            {p.path ? <div className="truncate font-mono text-xs text-faint">{p.path}</div> : null}
          </div>
          <span className="flex gap-1.5">
            <Button variant="ghost" size={32} disabled={!!busy} onClick={() => onDiscard(p.id)}>
              {t("ui.discard")}
            </Button>
            <Button variant="you" size={32} icon="check" disabled={!!busy} onClick={() => onAccept(p.id)}>
              {t("ui.accept")}
            </Button>
          </span>
        </div>
      ))}
    </section>
  );
}

function EntryTable(props: KnowledgeDesktopLayoutProps) {
  const list = listForKind(props.k, props.tab);
  if (!list.length) {
    return (
      <EmptyState
        icon={props.tab === "rule" ? "checks" : props.tab === "memory" ? "bulb" : "scale"}
        title={t("ui.nothing.here.yet")}
        text={t("ui.write.the.first.one.in.new")}
      />
    );
  }
  if (props.tab === "adr") {
    return (
      <DataTable>
        <DataTableHead
          className="grid-cols-[90px_minmax(0,1.6fr)_minmax(0,1fr)_130px_120px_76px]"
          columns={["ADR", t("ui.decision"), t("ui.origin"), t("ui.scope"), t("ui.status"), ""]}
        />
        {list.map((e) => (
          <DataTableRow key={e.id} className="grid-cols-[90px_minmax(0,1.6fr)_minmax(0,1fr)_130px_120px_76px]">
            <span className="font-mono text-[12.5px] text-faint">{e.id}</span>
            <b
              className={`truncate font-semibold ${e.status === "superseded" ? "text-muted line-through" : "text-text"}`}
            >
              {e.title}
            </b>
            <span className="truncate text-[12.5px] text-muted">
              {e.source ? t("ui.from", { source: e.source }) : "—"}
            </span>
            <span className="truncate text-[12.5px] font-mono">{scopeLabel(e)}</span>
            <StatusChip tone={ADR_STATUS_TONE[e.status] ?? "neutral"}>
              {t(ADR_STATUS_LABEL[e.status] ?? e.status)}
            </StatusChip>
            <span className="flex justify-end gap-1">
              <IconButton icon="edit" label={t("ui.edit")} size={32} onClick={() => props.onOpenEditor(e.path)} />
              <select
                className={inputClassName("max-w-[130px]", { sm: true })}
                value={e.status}
                aria-label={t("ui.adr.status")}
                disabled={!!props.busy}
                onChange={(ev) => props.onStatus(e.id, ev.target.value)}
              >
                {Object.keys(ADR_STATUS_LABEL).map((s) => (
                  <option key={s} value={s}>
                    {t(ADR_STATUS_LABEL[s]!)}
                  </option>
                ))}
              </select>
            </span>
          </DataTableRow>
        ))}
      </DataTable>
    );
  }
  if (props.tab === "rule") {
    return (
      <DataTable>
        <DataTableHead
          className="grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_150px_76px]"
          columns={[t("ui.title"), t("ui.rule"), t("ui.scope"), ""]}
        />
        {list.map((e) => (
          <DataTableRow key={e.id} className="grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_150px_76px]">
            <b className="truncate font-semibold">{e.title}</b>
            <span className="truncate text-[12.5px] text-muted">{e.body}</span>
            <span className="truncate text-[12.5px]">{scopeLabel(e)}</span>
            <span className="flex justify-end gap-0.5">
              <IconButton icon="edit" label={t("ui.edit")} size={32} onClick={() => props.onOpenEditor(e.path)} />
              <IconButton
                icon="trash"
                label={t("ui.remove.2")}
                size={32}
                disabled={!!props.busy}
                onClick={() => props.onRemove("rule", e.id)}
              />
            </span>
          </DataTableRow>
        ))}
      </DataTable>
    );
  }
  return (
    <DataTable>
      <DataTableHead className="grid-cols-[minmax(0,1.6fr)_76px]" columns={[t("ui.memory"), ""]} />
      {list.map((e) => (
        <DataTableRow key={e.id} className="grid-cols-[minmax(0,1.6fr)_76px]">
          <RichText inline text={e.body || e.title} />
          <span className="flex justify-end">
            <IconButton icon="edit" label={t("ui.edit")} size={32} onClick={() => props.onOpenEditor(e.path)} />
            <IconButton
              icon="trash"
              label={t("ui.remove.2")}
              size={32}
              disabled={!!props.busy}
              onClick={() => props.onRemove("memory", e.id)}
            />
          </span>
        </DataTableRow>
      ))}
    </DataTable>
  );
}

export function KnowledgeDesktopLayout(props: KnowledgeDesktopLayoutProps) {
  const proposals = props.k.proposals.filter((p) => p.kind === props.tab);
  return (
    <div className="hidden min-w-0 flex-col gap-4 px-6 pb-[26px] pt-[22px] lg:flex" data-testid="knowledge-desktop">
      <PageHead title={t("ui.project.knowledge")} sub={t("ui.what.holds.for.every.card.in")}>
        {props.k.running ? (
          <Button
            variant="danger"
            size={36}
            icon="stop"
            disabled={props.busy === "knowledge:stop"}
            onClick={props.onStop}
          >
            {t("ui.stop.the.agent")}
          </Button>
        ) : (
          <Button variant="neutral" size={36} icon="sparkle" onClick={props.onGenerate}>
            {t("ui.generate.with.the.agent")}
          </Button>
        )}
        <Button variant="primary" size={36} icon="plus" onClick={props.onNew}>
          {t("ui.new")}
        </Button>
      </PageHead>
      {props.k.running && (
        <Banner
          tone="agent"
          leading={<span className="size-2.5 shrink-0 animate-pulse rounded-full bg-agent" aria-hidden />}
          title={t("ui.agent.working.2")}
          sub={t("ui.suggestions.show.up.here.as.it")}
        />
      )}
      <KnowledgeTabs tab={props.tab} onTab={props.onTab} k={props.k} mcpCount={props.mcpCount} />
      <Suggestions proposals={proposals} busy={props.busy} onAccept={props.onAccept} onDiscard={props.onDiscard} />
      <EntryTable {...props} />
      <p className="font-mono text-xs text-faint">{tabMeta(props.tab).where}</p>
    </div>
  );
}
