// Claude Code plugins as a source of MCP servers: the plugins of the marketplaces the developer's Claude Code knows,
// what each one brings, and its install, which Claude Code does. A plugin with hooks says so before it is installed.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { McpPlugin } from "../../../domain/mcp.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { BrandIcon, DsIcon, hasBrand } from "../../../shared/ui/icons/index.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { PLAIN } from "./AddMcpDialog.tsx";

function PluginLogo({ plugin, size = 36 }: { plugin: McpPlugin; size?: 36 | 40 }) {
  return (
    <BrandIcon name={plugin.name} slug={hasBrand(plugin.name) ? plugin.name : ""} image={plugin.iconData} size={size} />
  );
}

function Parts({ plugin }: { plugin: McpPlugin }) {
  if (!plugin.known) return <StatusChip tone="neutral">{t("ui.mcp.plugin.unknown")}</StatusChip>;
  return (
    <>
      <StatusChip tone="ok">{t("ui.mcp.plugin.mcp", { n: plugin.mcp.length })}</StatusChip>
      {plugin.skills.length > 0 && (
        <StatusChip tone="violet">{t("ui.mcp.plugin.skills", { n: plugin.skills.length })}</StatusChip>
      )}
      {plugin.commands.length > 0 && (
        <StatusChip tone="violet">{t("ui.mcp.plugin.commands", { n: plugin.commands.length })}</StatusChip>
      )}
      {plugin.agents.length > 0 && (
        <StatusChip tone="violet">{t("ui.mcp.plugin.agents", { n: plugin.agents.length })}</StatusChip>
      )}
      {plugin.hooks.length > 0 && <StatusChip tone="you">{t("ui.mcp.plugin.hooks")}</StatusChip>}
    </>
  );
}

function PluginCard({ plugin, onInstall }: { plugin: McpPlugin; onInstall: () => void }) {
  return (
    <div
      className="flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-line bg-panel-2 p-3.5"
      data-testid="mcp-plugin"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <PluginLogo plugin={plugin} />
        <div className="min-w-0 flex-1">
          <b className="truncate text-sm text-text">{plugin.name}</b>
          <div className="truncate font-mono text-xs text-faint">{plugin.marketplace}</div>
        </div>
      </div>
      <p className="m-0 line-clamp-2 min-h-[36px] text-[12.5px] leading-[1.45] text-muted">{plugin.description}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Parts plugin={plugin} />
        <span className="flex-1" />
        {plugin.installed ? (
          <StatusChip tone="ok">{t("ui.mcp.plugin.is.installed")}</StatusChip>
        ) : (
          <Button variant="neutral" size={32} icon="plus" onClick={onInstall}>
            {t("ui.mcp.plugin.install")}
          </Button>
        )}
      </div>
    </div>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <DialogField label={title}>
      <div className="flex flex-wrap gap-1.5">
        {items.map((name) => (
          <span key={name} className="rounded-md border border-line-2 px-2 py-0.5 font-mono text-xs text-muted">
            {name}
          </span>
        ))}
      </div>
    </DialogField>
  );
}

/** What the plugin brings and where it goes; Claude Code installs it. */
export function PluginInstallDialog({
  pid,
  plugin,
  onBack,
  onInstalled,
}: {
  pid: string | null;
  plugin: McpPlugin;
  onBack: () => void;
  onInstalled: (name: string | null, next: "login" | "ready") => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy) === "mcp:plugin:install";
  const [scope, setScope] = useState<"user" | "project">("user");
  const install = async () => {
    const done = await studio.mcpPlugin(pid, "install", { plugin: plugin.id, scope });
    if (done) onInstalled(done.name, done.next);
  };
  return (
    <Dialog
      title={t("ui.mcp.plugin.install.title")}
      subtitle={t("ui.mcp.plugin.install.sub")}
      icon={<DsIcon name="plug" size={20} />}
      size={640}
      scrollFade
      onClose={onBack}
      footer={
        <>
          <Button variant="ghost" size={36} onClick={onBack}>
            {t("ui.back")}
          </Button>
          <span className="flex-1" />
          <Button variant="primary" size={36} icon="plus" disabled={busy} onClick={() => void install()}>
            {busy ? t("ui.mcp.plugin.installing") : t("ui.mcp.plugin.install.do")}
          </Button>
        </>
      }
    >
      <div className="flex items-center gap-3">
        <PluginLogo plugin={plugin} size={40} />
        <div className="min-w-0">
          <b className="text-base text-text">{plugin.name}</b>
          <div className="text-[12.5px] text-muted">{plugin.description}</div>
          <div className="font-mono text-xs text-faint">
            {[plugin.marketplace, plugin.version && `v${plugin.version}`, plugin.author].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>
      {plugin.known ? (
        <>
          <DialogField label={t("ui.mcp.plugin.mcp", { n: plugin.mcp.length })}>
            <DataTable>
              {plugin.mcp.map((server) => (
                <DataTableRow key={server.name} className="grid-cols-[minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12.5px] text-text">{server.name}</div>
                    <div className="truncate font-mono text-xs text-faint">{server.address}</div>
                  </div>
                  <StatusChip tone={server.remote ? "violet" : "neutral"}>
                    {t(server.remote ? "ui.mcp.access.maybe.login" : "ui.mcp.local.program")}
                  </StatusChip>
                </DataTableRow>
              ))}
            </DataTable>
          </DialogField>
          <Section title={t("ui.mcp.plugin.skills", { n: plugin.skills.length })} items={plugin.skills} />
          <Section title={t("ui.mcp.plugin.commands", { n: plugin.commands.length })} items={plugin.commands} />
          <Section title={t("ui.mcp.plugin.agents", { n: plugin.agents.length })} items={plugin.agents} />
          {plugin.hooks.length ? (
            <Banner
              tone="you"
              icon="alert"
              title={t("ui.mcp.plugin.hooks.title")}
              sub={t("ui.mcp.plugin.hooks.sub", { events: plugin.hooks.join(", ") })}
            />
          ) : (
            <Banner tone="ok" icon="check" title={t("ui.mcp.plugin.no.hooks")} sub={t("ui.mcp.plugin.no.hooks.sub")} />
          )}
        </>
      ) : (
        <Banner tone="you" icon="alert" title={t("ui.mcp.plugin.unknown")} sub={t("ui.mcp.plugin.unknown.sub")} />
      )}
      <DialogField label={t("ui.mcp.plugin.where")}>
        <SegGroup<"user" | "project">
          fill
          label={t("ui.mcp.plugin.where")}
          value={scope}
          onChange={setScope}
          items={[
            { k: "user", label: t("ui.mcp.plugin.for.you"), icon: <DsIcon name="user" size={16} /> },
            ...(pid
              ? [
                  {
                    k: "project" as const,
                    label: t("ui.mcp.plugin.for.project"),
                    icon: <DsIcon name="folder" size={16} />,
                  },
                ]
              : []),
          ]}
        />
      </DialogField>
    </Dialog>
  );
}

export function PluginsTab({ pid, onPick }: { pid: string | null; onPick: (plugin: McpPlugin) => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy) === "mcp:plugin:marketplace";
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<"mcp" | "all">("mcp");
  const [source, setSource] = useState("");
  const [adding, setAdding] = useState(false);
  const page = useQuery({
    queryKey: [...queryKeys.mcpCatalog(pid), "plugins", shown],
    queryFn: () => studio.api.mcpPlugins(pid, "", shown === "all"),
    staleTime: 60_000,
    retry: false,
  });
  const text = q.trim().toLowerCase();
  const items = (page.data?.items ?? []).filter(
    (p) => !text || [p.name, p.description, p.category, p.author].some((v) => v.toLowerCase().includes(text)),
  );
  const addMarket = async () => {
    const done = await studio.mcpPlugin(pid, "marketplace", { source: source.trim() });
    if (done) {
      setSource("");
      setAdding(false);
      void page.refetch();
    }
  };
  return (
    <>
      <div className="flex items-center gap-2">
        <input
          type="search"
          {...PLAIN}
          className={inputClassName("px-3 text-[13px]")}
          aria-label={t("ui.mcp.plugin.search")}
          placeholder={t("ui.mcp.plugin.search")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <SegGroup<"mcp" | "all">
          label={t("ui.mcp.plugin.shown")}
          value={shown}
          onChange={setShown}
          items={[
            { k: "mcp", label: t("ui.mcp.plugin.only.mcp") },
            { k: "all", label: t("ui.all") },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
        <span>{t("ui.mcp.market.label")}</span>
        {(page.data?.marketplaces ?? []).map((m) => (
          <span
            key={m.name}
            className="rounded-md border border-line-2 px-2 py-0.5 font-mono text-xs text-muted"
            title={m.source}
          >
            {m.name}
          </span>
        ))}
        {adding ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void addMarket();
            }}
          >
            <input
              className={inputClassName("w-[240px] px-3 font-mono text-xs")}
              aria-label={t("ui.mcp.market.source")}
              {...PLAIN}
              placeholder="owner/repo"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            />
            <Button type="submit" variant="neutral" size={32} disabled={!source.trim() || busy}>
              {t("ui.mcp.market.add.do")}
            </Button>
          </form>
        ) : (
          <Button variant="ghost" size={32} icon="plus" onClick={() => setAdding(true)}>
            {t("ui.mcp.market.add")}
          </Button>
        )}
      </div>
      {page.isPending ? (
        <span className="text-[12.5px] text-faint">{t("ui.loading")}</span>
      ) : page.isError ? (
        <Banner tone="bad" icon="alert" title={t("ui.mcp.plugin.down")} sub={String(page.error?.message ?? "")} />
      ) : !page.data?.marketplaces.length ? (
        <EmptyState compact icon="plug" title={t("ui.mcp.market.none")} text={t("ui.mcp.market.none.text")} />
      ) : items.length ? (
        <div className="grid grid-cols-3 gap-2.5 max-lg:grid-cols-2 max-md:grid-cols-1">
          {items.map((plugin) => (
            <PluginCard key={plugin.id} plugin={plugin} onInstall={() => onPick(plugin)} />
          ))}
        </div>
      ) : (
        <EmptyState compact icon="search" title={t("ui.mcp.plugin.none")} text={t("ui.mcp.plugin.none.text")} />
      )}
      <span className="flex items-center gap-2 text-[12.5px] text-muted">
        <DsIcon name="info" size={16} />
        {t("ui.mcp.plugin.note")}
      </span>
    </>
  );
}
