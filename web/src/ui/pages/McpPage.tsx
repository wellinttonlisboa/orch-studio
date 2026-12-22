// MCP servers of Orch Studio: the developer's own (every project) and those of a project, whether each one answers,
// and which tools a project's agents may call. The agents use a server on their own when they need it; here the
// developer connects it and, per project, turns it on and chooses its tools.
import { useMemo, useState } from "react";
import {
  MCP_NAME,
  MCP_SCOPES,
  MCP_STATUS_LABEL,
  MCP_STATUS_TONE,
  groupByScope,
  matchesFilter,
  matchesQuery,
  needs,
  suggestVar,
  toolSummary,
  type McpAddInput,
  type McpCatalogItem,
  type McpFilter,
  type McpScope,
  type McpServer,
  type McpTransport,
} from "../../domain/mcp.ts";
import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { Count } from "../../shared/ui/ds/count.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../shared/ui/ds/data-table.tsx";
import { Dialog, DialogField } from "../../shared/ui/ds/dialog.tsx";
import { EmptyState } from "../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../shared/ui/ds/filter-field.tsx";
import { IconButton } from "../../shared/ui/ds/icon-button.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { ListToolbar } from "../../shared/ui/ds/list-toolbar.tsx";
import { PageHead } from "../../shared/ui/ds/page-head.tsx";
import { SegGroup } from "../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../shared/ui/ds/status-chip.tsx";
import { StatusFilter } from "../../shared/ui/ds/status-filter.tsx";
import { Toggle } from "../../shared/ui/ds/toggle.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { FieldSelect } from "../../shared/ui/ds/form-controls.tsx";
import { useMcp, useMcpCatalog, useProjects, useStudio, useStudioState } from "../context.tsx";
import { href, navigate } from "../router/index.ts";
import { t } from "../i18n/index.ts";

const ROW = "grid-cols-[minmax(0,2.2fr)_150px_150px_110px_minmax(150px,auto)]";
const ROW_MACHINE = "grid-cols-[minmax(0,2.2fr)_150px_150px_minmax(150px,auto)]";

function StatusOf({ server }: { server: McpServer }) {
  return <StatusChip tone={MCP_STATUS_TONE[server.status]}>{t(MCP_STATUS_LABEL[server.status])}</StatusChip>;
}

function TransportBadge({ transport }: { transport: McpTransport }) {
  return (
    <span className="inline-flex h-5 items-center rounded-md border border-line-2 px-[7px] font-mono text-xs text-muted">
      {transport === "stdio" ? t("ui.mcp.transport.stdio") : t("ui.mcp.transport.http")}
    </span>
  );
}

function ToolsCell({ server }: { server: McpServer }) {
  const why = needs(server);
  if (why) return <span className="line-clamp-2 text-[12.5px] text-bad-ink">{why}</span>;
  const { total, writes } = toolSummary(server);
  if (!total) return <span className="text-[12.5px] text-faint">{t("ui.mcp.tools.unknown")}</span>;
  return <span className="text-[12.5px] text-muted">{t("ui.mcp.tools.count", { n: total, w: writes })}</span>;
}

/** The action a server needs from the developer, if any; otherwise nothing (the row opens the details). */
function RowAction({ server, onOpen, onTest }: { server: McpServer; onOpen: () => void; onTest: () => void }) {
  if (server.status === "missing_key" || server.status === "needs_login")
    return (
      <Button variant="you" size={32} onClick={onOpen}>
        {t(server.status === "missing_key" ? "ui.mcp.fix" : "ui.mcp.sign.in")}
      </Button>
    );
  if (server.status === "untested" || server.status === "error")
    return (
      <Button variant="neutral" size={32} icon="refresh" onClick={onTest}>
        {t("ui.mcp.test")}
      </Button>
    );
  return null;
}

export function McpPage({ project }: { project: string | null }) {
  const studio = useStudio();
  const projects = useProjects().filter((p) => p.initialized);
  const pid = projects.some((p) => p.id === project) ? project : null;
  const list = useMcp(pid);
  const busy = useStudioState((s) => s.busy);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<McpFilter>("all");
  const [scope, setScope] = useState<McpScope | "all">("all");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const shown = useMemo(
    () =>
      list.servers.filter(
        (s) => matchesFilter(s, filter) && matchesQuery(s, query) && (scope === "all" || s.scope === scope),
      ),
    [list.servers, filter, query, scope],
  );
  const attention = list.servers.filter((s) => MCP_STATUS_TONE[s.status] === "you" || s.status === "error");
  const opened = list.servers.find((s) => s.name === open) ?? null;
  const test = (name: string) => void studio.mcpAct(pid, name, "test");
  const testAll = () => {
    for (const s of list.servers) if (s.enabled) test(s.name);
  };
  const enable = (s: McpServer, on: boolean) => void studio.mcpAct(pid, s.name, "enable", { enabled: on });

  const picker = (
    <FieldSelect
      aria-label={t("ui.mcp.project")}
      className="w-auto min-w-[240px]"
      value={pid ?? ""}
      onChange={(e) => navigate(href.mcp(e.target.value || null), true)}
    >
      <option value="">{t("ui.mcp.project.none")}</option>
      {projects.map((p) => (
        <option key={p.id} value={p.id}>
          {t("ui.mcp.project.one", { name: p.name })}
        </option>
      ))}
    </FieldSelect>
  );
  const machineNote = pid ? null : (
    <Banner tone="neutral" icon="info" title={t("ui.mcp.machine.title")} sub={t("ui.mcp.machine.sub")} />
  );
  const actions = (
    <>
      <Button
        variant="neutral"
        size={36}
        className="mobile-touch"
        icon="refresh"
        disabled={!list.servers.length || !!busy?.startsWith("mcp:test")}
        onClick={testAll}
      >
        {t("ui.mcp.test.all")}
      </Button>
      <Button variant="primary" size={36} className="mobile-touch" icon="plus" onClick={() => setAdding(true)}>
        {t("ui.mcp.add")}
      </Button>
    </>
  );
  const banner = attention.length ? (
    <Banner
      tone={attention.some((s) => s.status === "error") && attention.length === list.counts.bad ? "bad" : "you"}
      icon="pulse"
      title={t("ui.mcp.need.you", { n: attention.length })}
      sub={t("ui.mcp.need.you.sub")}
    />
  ) : null;
  const toolbar = (
    <ListToolbar
      label={t("ui.mcp.servers")}
      filters={
        <>
          {picker}
          <FilterField
            value={query}
            onValue={setQuery}
            placeholder={t("ui.mcp.search")}
            label={t("ui.mcp.search")}
            sections={[
              {
                id: "mcp-scope",
                title: t("ui.mcp.origin"),
                value: scope,
                onChange: (k) => setScope(k as McpScope | "all"),
                options: [
                  { k: "all", label: t("ui.all") },
                  ...MCP_SCOPES.map((s) => ({ k: s.key, label: t(s.label) })),
                ],
              },
            ]}
            tokens={
              scope === "all"
                ? []
                : [
                    {
                      id: "scope",
                      label: t(MCP_SCOPES.find((s) => s.key === scope)?.label ?? ""),
                      onRemove: () => setScope("all"),
                    },
                  ]
            }
            onClear={() => {
              setScope("all");
              setQuery("");
            }}
          />
          <StatusFilter
            label={t("ui.status")}
            value={filter}
            onChange={(k) => setFilter(k as McpFilter)}
            items={[
              { k: "all", label: t("ui.all"), count: list.counts.all },
              { k: "you", label: t("ui.needs.you"), count: list.counts.you },
              { k: "bad", label: t("ui.with.errors"), count: list.counts.bad },
              { k: "ok", label: t("ui.mcp.filter.ok"), count: list.counts.ok },
              { k: "idle", label: t("ui.mcp.filter.off"), count: list.counts.off },
            ]}
          />
        </>
      }
    />
  );
  const empty = (
    <EmptyState icon="plug" title={t("ui.mcp.empty.title")} text={t("ui.mcp.empty.text")}>
      <Button variant="primary" size={36} icon="plus" onClick={() => setAdding(true)}>
        {t("ui.mcp.add")}
      </Button>
    </EmptyState>
  );

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="mcp-mobile">
        <h2 className="m-0 text-[18px] font-bold text-text">{t("ui.mcp.title")}</h2>
        {picker}
        <div className="flex flex-wrap gap-2">{actions}</div>
        {machineNote}
        {banner}
        {list.servers.length ? (
          <div className="flex flex-col gap-2">
            {shown.map((s) => (
              <button
                type="button"
                key={s.name}
                className="flex w-full items-center gap-3 rounded-[10px] border border-line bg-panel p-3 text-left"
                onClick={() => setOpen(s.name)}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <b className="truncate font-mono text-[13.5px] text-text">{s.name}</b>
                    <TransportBadge transport={s.transport} />
                  </div>
                  <ToolsCell server={s} />
                </div>
                <StatusOf server={s} />
              </button>
            ))}
          </div>
        ) : (
          empty
        )}
      </div>
      <div className="hidden min-w-0 flex-col gap-4 px-6 pb-[26px] pt-[22px] lg:flex" data-testid="mcp-desktop">
        <PageHead title={t("ui.mcp.title")} sub={t("ui.mcp.page.sub")}>
          {actions}
        </PageHead>
        {machineNote}
        {banner}
        {list.servers.length ? (
          <>
            {toolbar}
            {groupByScope(shown).map((g) => {
              const meta = MCP_SCOPES.find((s) => s.key === g.scope)!;
              return (
                <section key={g.scope} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <b className="text-[14px] text-text">{t(meta.label)}</b>
                    <Count n={g.servers.length} />
                    <span className="text-[12.5px] text-faint">{t(meta.sub)}</span>
                  </div>
                  <DataTable>
                    <DataTableHead
                      className={pid ? ROW : ROW_MACHINE}
                      columns={
                        pid
                          ? [t("ui.mcp.server"), t("ui.status"), t("ui.mcp.tools"), t("ui.mcp.on"), ""]
                          : [t("ui.mcp.server"), t("ui.status"), t("ui.mcp.tools"), ""]
                      }
                    />
                    {g.servers.map((s) => (
                      <DataTableRow key={s.name} className={pid ? ROW : ROW_MACHINE} onClick={() => setOpen(s.name)}>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <b className="truncate font-mono text-[13.5px] text-text">{s.name}</b>
                            <TransportBadge transport={s.transport} />
                          </div>
                          <div className="truncate font-mono text-xs text-faint">{s.address}</div>
                        </div>
                        <StatusOf server={s} />
                        <ToolsCell server={s} />
                        {pid && (
                          <span
                            role="presentation"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <Toggle
                              checked={s.enabled}
                              label={t("ui.mcp.on.for", { name: s.name })}
                              disabled={!!busy}
                              onCheckedChange={(on) => enable(s, on)}
                            />
                          </span>
                        )}
                        <span
                          role="presentation"
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          <RowAction server={s} onOpen={() => setOpen(s.name)} onTest={() => test(s.name)} />
                          <IconButton
                            icon="more"
                            label={t("ui.mcp.details")}
                            size={32}
                            onClick={() => setOpen(s.name)}
                          />
                        </span>
                      </DataTableRow>
                    ))}
                  </DataTable>
                </section>
              );
            })}
            {!shown.length && (
              <EmptyState icon="filter" title={t("ui.mcp.none.match")} text={t("ui.mcp.none.match.text")} />
            )}
          </>
        ) : (
          <>
            <ListToolbar label={t("ui.mcp.servers")} filters={picker} />
            {empty}
          </>
        )}
      </div>
      {adding && <AddMcpDialog pid={pid} onClose={() => setAdding(false)} onAdded={(name) => setOpen(name)} />}
      {opened && <McpServerDialog pid={pid} server={opened} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- one server
export function McpServerDialog({
  pid,
  server,
  onClose,
}: {
  pid: string | null;
  server: McpServer;
  onClose: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [kind, setKind] = useState<"all" | "read" | "write">("all");
  const [confirm, setConfirm] = useState(false);
  const { total, writes, allowed } = toolSummary(server);
  const tools = server.tools.filter((tool) => kind === "all" || tool.kind === kind);
  const testing = busy === `mcp:test:${server.name}`;
  const why =
    server.status === "missing_key"
      ? t("ui.mcp.why.missing.key", { vars: needs(server) })
      : server.status === "needs_login"
        ? t("ui.mcp.why.needs.login")
        : server.status === "error"
          ? server.error
          : server.status === "untested"
            ? t("ui.mcp.why.untested")
            : "";
  return (
    <Dialog
      title={server.name}
      subtitle={server.address}
      icon={<DsIcon name="plug" size={20} />}
      size={640}
      drawer
      scrollFade
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-[12.5px] text-muted">
            {total ? t("ui.mcp.allowed.of", { a: allowed, n: total }) : t("ui.mcp.tools.unknown")}
          </span>
          {server.editable &&
            (confirm ? (
              <Button
                variant="danger"
                size={36}
                disabled={!!busy}
                onClick={() =>
                  void studio.mcpAct(pid, server.name, "remove", {}, "ui.mcp.removed").then((ok) => ok && onClose())
                }
              >
                {t("ui.mcp.remove.confirm")}
              </Button>
            ) : (
              <Button variant="ghost" size={36} onClick={() => setConfirm(true)}>
                {t("ui.remove.2")}
              </Button>
            ))}
          <Button
            variant="primary"
            size={36}
            icon="refresh"
            disabled={testing}
            onClick={() => void studio.mcpAct(pid, server.name, "test")}
          >
            {testing ? t("ui.mcp.testing") : t("ui.mcp.test")}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusOf server={server} />
        <TransportBadge transport={server.transport} />
        <span className="font-mono text-xs text-faint">{server.source}</span>
        {server.checkedAt && (
          <span className="text-xs text-faint">
            {t("ui.mcp.checked.at", { when: server.checkedAt.slice(0, 16).replace("T", " ") })}
          </span>
        )}
      </div>
      {why && (
        <Banner
          tone={server.status === "error" ? "bad" : "you"}
          icon="alert"
          title={t(MCP_STATUS_LABEL[server.status])}
          sub={why}
        />
      )}
      {server.keys.length > 0 && (
        <DialogField label={t("ui.mcp.keys")} hint={t("ui.mcp.keys.hint")}>
          <DataTable>
            {server.keys.map((k) => (
              <DataTableRow key={k.var} className="grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <span className="truncate font-mono text-[12.5px] text-muted">{k.name || "—"}</span>
                <span className="truncate font-mono text-[12.5px] text-text">${k.var}</span>
                <StatusChip tone={k.set ? "ok" : "bad"}>{t(k.set ? "ui.mcp.key.set" : "ui.mcp.key.unset")}</StatusChip>
              </DataTableRow>
            ))}
          </DataTable>
        </DialogField>
      )}
      <DialogField label={t("ui.mcp.tools")} hint={t(pid ? "ui.mcp.tools.hint" : "ui.mcp.tools.machine.hint")}>
        <SegGroup<"all" | "read" | "write">
          label={t("ui.mcp.tools")}
          value={kind}
          onChange={setKind}
          items={[
            { k: "all", label: t("ui.all"), count: total },
            { k: "read", label: t("ui.mcp.kind.read"), count: total - writes },
            { k: "write", label: t("ui.mcp.kind.write"), count: writes },
          ]}
        />
      </DialogField>
      {tools.length ? (
        <DataTable>
          <DataTableHead
            className="grid-cols-[minmax(0,1fr)_100px_56px]"
            columns={[t("ui.mcp.tool"), t("ui.type"), t("ui.mcp.allowed")]}
          />
          {tools.map((tool) => (
            <DataTableRow key={tool.name} className="grid-cols-[minmax(0,1fr)_100px_56px]">
              <div className="min-w-0">
                <div className="truncate font-mono text-[12.5px] text-text">{tool.name}</div>
                {tool.description && <div className="truncate text-xs text-muted">{tool.description}</div>}
              </div>
              <StatusChip tone={tool.kind === "read" ? "ok" : "you"}>
                {t(tool.kind === "read" ? "ui.mcp.kind.read" : "ui.mcp.kind.write")}
              </StatusChip>
              <Toggle
                checked={tool.allowed}
                label={t("ui.mcp.allow.tool", { name: tool.name })}
                disabled={!!busy || !pid}
                onCheckedChange={(on) => void studio.mcpAct(pid, server.name, "tool", { tool: tool.name, allowed: on })}
              />
            </DataTableRow>
          ))}
        </DataTable>
      ) : (
        <EmptyState compact icon="plug" title={t("ui.mcp.no.tools")} text={t("ui.mcp.no.tools.text")} />
      )}
    </Dialog>
  );
}

// ------------------------------------------------------------------------------------------- add
type Mode = "catalog" | "manual" | "json";
type KeyRow = { name: string; var: string };

/** Reads what a README gives: {"mcpServers": {"name": {...}}} or one server object. */
export function parseMcpJson(text: string): Partial<McpAddInput> | null {
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    const servers = (data.mcpServers ?? data.servers) as Record<string, Record<string, unknown>> | undefined;
    const [name, entry] = servers ? (Object.entries(servers)[0] ?? ["", {}]) : ["", data];
    const e = entry as Record<string, unknown>;
    const env = { ...((e.env as Record<string, string>) ?? {}), ...((e.headers as Record<string, string>) ?? {}) };
    const url = typeof e.url === "string" ? e.url : "";
    return {
      name: name || "",
      transport: url ? (e.type === "sse" ? "sse" : "http") : "stdio",
      command: typeof e.command === "string" ? e.command : "",
      args: Array.isArray(e.args) ? e.args.map(String) : [],
      url,
      keys: Object.keys(env).map((k) => ({ name: k, var: "" })),
    };
  } catch {
    return null;
  }
}

export function AddMcpDialog({
  pid,
  onClose,
  onAdded,
}: {
  pid: string | null;
  onClose: () => void;
  onAdded: (name: string) => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const catalog = useMcpCatalog(pid, true);
  const [mode, setMode] = useState<Mode>("catalog");
  const [name, setName] = useState("");
  const [scope, setScope] = useState<McpAddInput["scope"]>(pid ? "project" : "user");
  const [transport, setTransport] = useState<McpTransport>("stdio");
  const [command, setCommand] = useState("");
  const [url, setUrl] = useState("");
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [json, setJson] = useState("");
  const [jsonError, setJsonError] = useState(false);

  const add = async (input: McpAddInput) => {
    const added = await studio.mcpAdd(pid, input);
    if (added) {
      onClose();
      onAdded(added);
    }
  };
  const fromCatalog = (item: McpCatalogItem) =>
    void add({
      name: item.id,
      scope,
      catalog: item.id,
      transport: item.transport,
      command: "",
      args: [],
      url: "",
      keys: [],
      test: true,
    });
  const remote = transport !== "stdio";
  const validName = MCP_NAME.test(name.trim());
  const ready = validName && (remote ? /^https?:\/\//.test(url.trim()) : !!command.trim());
  const submit = () =>
    void add({
      name: name.trim(),
      scope,
      transport,
      command: remote ? "" : command.trim(),
      args: [],
      url: remote ? url.trim() : "",
      keys: keys.filter((k) => k.name.trim() && k.var.trim()),
      test: true,
    });
  const useJson = () => {
    const parsed = parseMcpJson(json);
    if (!parsed) {
      setJsonError(true);
      return;
    }
    setJsonError(false);
    setName(parsed.name ?? "");
    setTransport(parsed.transport ?? "stdio");
    setCommand([parsed.command ?? "", ...(parsed.args ?? [])].join(" ").trim());
    setUrl(parsed.url ?? "");
    setKeys((parsed.keys ?? []).map((k) => ({ name: k.name, var: suggestVar(parsed.name ?? "", k.name) })));
    setMode("manual");
  };

  return (
    <Dialog
      title={t("ui.mcp.add")}
      subtitle={t("ui.mcp.add.sub")}
      icon={<DsIcon name="plug" size={20} />}
      size={640}
      drawer
      scrollFade
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-[12.5px] text-muted">{t("ui.mcp.add.foot")}</span>
          <Button variant="ghost" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          {mode === "manual" && (
            <Button variant="primary" size={36} icon="plus" disabled={!ready || busy === "mcp:add"} onClick={submit}>
              {t("ui.mcp.add.and.test")}
            </Button>
          )}
          {mode === "json" && (
            <Button variant="primary" size={36} disabled={!json.trim()} onClick={useJson}>
              {t("ui.mcp.json.use")}
            </Button>
          )}
        </>
      }
    >
      <SegGroup<Mode>
        fill
        label={t("ui.mcp.how.to.add")}
        value={mode}
        onChange={setMode}
        items={[
          { k: "catalog", label: t("ui.mcp.mode.catalog") },
          { k: "manual", label: t("ui.mcp.mode.manual") },
          { k: "json", label: t("ui.mcp.mode.json") },
        ]}
      />
      {pid ? (
        <DialogField label={t("ui.mcp.where")} hint={t(`ui.mcp.where.${scope}.hint`)}>
          <SegGroup<McpAddInput["scope"]>
            fill
            label={t("ui.mcp.where")}
            value={scope}
            onChange={setScope}
            items={[
              { k: "project", label: t("ui.mcp.scope.project"), icon: <DsIcon name="folder" size={16} /> },
              { k: "local", label: t("ui.mcp.scope.local"), icon: <DsIcon name="lock" size={16} /> },
              { k: "user", label: t("ui.mcp.scope.user"), icon: <DsIcon name="user" size={16} /> },
            ]}
          />
        </DialogField>
      ) : null}
      {mode === "catalog" &&
        (catalog === undefined ? (
          <span className="text-[12.5px] text-faint">{t("ui.loading")}</span>
        ) : (
          <DataTable>
            {catalog.map((item) => (
              <DataTableRow key={item.id} className="grid-cols-[minmax(0,1fr)_140px_auto]">
                <div className="min-w-0">
                  <b className="text-[13.5px] text-text">{item.name}</b>
                  <div className="truncate text-[12.5px] text-muted">{t(`ui.mcp.catalog.${item.id}`)}</div>
                  {item.vars.length > 0 && (
                    <div className="truncate font-mono text-xs text-faint">
                      {item.vars.map((v) => `$${v}`).join(" ")}
                    </div>
                  )}
                </div>
                <span className="font-mono text-xs text-faint">
                  {item.transport === "stdio" ? t("ui.mcp.transport.stdio") : t("ui.mcp.transport.http")} ·{" "}
                  {t(`ui.mcp.auth.${item.auth}`)}
                </span>
                <span className="flex justify-end">
                  {item.added ? (
                    <StatusChip tone={MCP_STATUS_TONE[(item.status || "untested") as McpServer["status"]] ?? "neutral"}>
                      {t("ui.mcp.added.chip")}
                    </StatusChip>
                  ) : (
                    <Button
                      variant="neutral"
                      size={32}
                      icon="plus"
                      disabled={busy === "mcp:add"}
                      onClick={() => fromCatalog(item)}
                    >
                      {t("ui.mcp.add.one")}
                    </Button>
                  )}
                </span>
              </DataTableRow>
            ))}
          </DataTable>
        ))}
      {mode === "manual" && (
        <>
          <DialogField
            label={t("ui.mcp.name")}
            hint={name && !validName ? t("ui.mcp.name.rule") : t("ui.mcp.name.hint")}
          >
            <input className={inputClassName("font-mono")} value={name} onChange={(e) => setName(e.target.value)} />
          </DialogField>
          <DialogField label={t("ui.mcp.connects")}>
            <SegGroup<McpTransport>
              fill
              label={t("ui.mcp.connects")}
              value={remote ? "http" : "stdio"}
              onChange={setTransport}
              items={[
                { k: "stdio", label: t("ui.mcp.local.program"), icon: <DsIcon name="term" size={16} /> },
                { k: "http", label: t("ui.mcp.remote.server"), icon: <DsIcon name="globe" size={16} /> },
              ]}
            />
          </DialogField>
          {remote ? (
            <DialogField label={t("ui.mcp.url")} hint={t("ui.mcp.url.hint")}>
              <input className={inputClassName("font-mono")} value={url} onChange={(e) => setUrl(e.target.value)} />
            </DialogField>
          ) : (
            <DialogField label={t("ui.mcp.command")} hint={t("ui.mcp.command.hint")}>
              <input
                className={inputClassName("font-mono")}
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </DialogField>
          )}
          <DialogField label={t("ui.mcp.keys")} hint={t("ui.mcp.keys.add.hint")}>
            <div className="flex flex-col gap-2">
              {keys.map((k, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                  <input
                    className={inputClassName("font-mono")}
                    aria-label={t("ui.mcp.key.reads")}
                    value={k.name}
                    onChange={(e) =>
                      setKeys(
                        keys.map((row, j) =>
                          j === i ? { name: e.target.value, var: row.var || suggestVar(name, e.target.value) } : row,
                        ),
                      )
                    }
                  />
                  <input
                    className={inputClassName("font-mono")}
                    aria-label={t("ui.mcp.key.from")}
                    value={k.var}
                    onChange={(e) => setKeys(keys.map((row, j) => (j === i ? { ...row, var: e.target.value } : row)))}
                  />
                  <IconButton
                    icon="x"
                    label={t("ui.remove.2")}
                    size={32}
                    onClick={() => setKeys(keys.filter((_, j) => j !== i))}
                  />
                </div>
              ))}
              <Button
                variant="neutral"
                size={32}
                icon="plus"
                className="self-start"
                onClick={() =>
                  setKeys([
                    ...keys,
                    { name: remote ? "Authorization" : "", var: remote ? suggestVar(name, "Authorization") : "" },
                  ])
                }
              >
                {t("ui.mcp.key.add")}
              </Button>
            </div>
          </DialogField>
          <Banner tone="ok" icon="eye" title={t("ui.mcp.read.only")} sub={t("ui.mcp.read.only.sub")} />
        </>
      )}
      {mode === "json" && (
        <DialogField label={t("ui.mcp.json")} hint={jsonError ? t("ui.mcp.json.invalid") : t("ui.mcp.json.hint")}>
          <textarea
            className={inputClassName("font-mono", { textarea: true })}
            rows={8}
            value={json}
            onChange={(e) => setJson(e.target.value)}
          />
        </DialogField>
      )}
    </Dialog>
  );
}
