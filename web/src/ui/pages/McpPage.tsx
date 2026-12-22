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
  toolSummary,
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
import { BrandIcon } from "../../shared/ui/icons/index.ts";
import { useMcp, useMcpCatalog, useProjects, useStudio, useStudioState } from "../context.tsx";
import { AddMcpDialog, PLAIN } from "./mcp/AddMcpDialog.tsx";
import { McpExposePanel } from "./mcp/McpExposePanel.tsx";
import { McpSignInDialog } from "./mcp/McpSignInDialog.tsx";

export { parseMcpJson } from "./mcp/AddMcpDialog.tsx";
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
function RowAction({
  server,
  onOpen,
  onTest,
  onSignIn,
}: {
  server: McpServer;
  onOpen: () => void;
  onTest: () => void;
  onSignIn: () => void;
}) {
  if (server.status === "needs_login")
    return (
      <Button variant="you" size={32} onClick={onSignIn}>
        {t("ui.mcp.sign.in")}
      </Button>
    );
  if (server.status === "missing_key")
    return (
      <Button variant="you" size={32} onClick={onOpen}>
        {t("ui.mcp.fix")}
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
  const [signing, setSigning] = useState<string | null>(null);
  const [section, setSection] = useState<"connect" | "expose">("connect");
  const catalog = useMcpCatalog(pid, true);
  const byId = useMemo(() => new Map((catalog ?? []).map((c) => [c.id, c])), [catalog]);
  // A plugin's server is named plugin:<plugin>:<server>; its logo is the server's own.
  const logos = useMemo(() => ({ get: (name: string) => byId.get(name) ?? byId.get(shortName(name)) }), [byId]);

  const shown = useMemo(
    () =>
      list.servers.filter(
        (s) => matchesFilter(s, filter) && matchesQuery(s, query) && (scope === "all" || s.scope === scope),
      ),
    [list.servers, filter, query, scope],
  );
  const attention = list.servers.filter((s) => MCP_STATUS_TONE[s.status] === "you" || s.status === "error");
  const opened = list.servers.find((s) => s.name === open) ?? null;
  const signingIn = list.servers.find((s) => s.name === signing) ?? null;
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

  const sectionPicker = pid ? (
    <SegGroup<"connect" | "expose">
      label={t("ui.section")}
      value={section}
      onChange={(k) => setSection(k)}
      items={[
        { k: "connect", label: t("mcp.section.connect") },
        { k: "expose", label: t("mcp.section.expose") },
      ]}
    />
  ) : null;

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-3 px-4 pb-24 pt-3 lg:hidden" data-testid="mcp-mobile">
        <h2 className="m-0 text-[18px] font-bold text-text">{t("ui.mcp.title")}</h2>
        {sectionPicker}
        {pid && section === "expose" ? (
          <McpExposePanel pid={pid} />
        ) : (
          <>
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
                    <BrandIcon
                      name={shortName(s.name)}
                      slug={logos.get(s.name)?.icon}
                      image={logos.get(s.name)?.iconData}
                      size={32}
                    />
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
          </>
        )}
      </div>
      <div className="hidden min-w-0 flex-col gap-4 px-6 pb-[26px] pt-[22px] lg:flex" data-testid="mcp-desktop">
        <PageHead title={t("ui.mcp.title")} sub={t("ui.mcp.page.sub")}>
          {section === "connect" ? actions : null}
        </PageHead>
        {sectionPicker}
        {pid && section === "expose" ? (
          <McpExposePanel pid={pid} />
        ) : (
          <>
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
                          <DataTableRow
                            key={s.name}
                            className={pid ? ROW : ROW_MACHINE}
                            onClick={() => setOpen(s.name)}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <BrandIcon
                                name={shortName(s.name)}
                                slug={logos.get(s.name)?.icon}
                                image={logos.get(s.name)?.iconData}
                                size={32}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <b className="truncate font-mono text-[13.5px] text-text">{s.name}</b>
                                  <TransportBadge transport={s.transport} />
                                </div>
                                <div className="truncate font-mono text-xs text-faint">{s.address}</div>
                              </div>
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
                              <RowAction
                                server={s}
                                onOpen={() => setOpen(s.name)}
                                onTest={() => test(s.name)}
                                onSignIn={() => setSigning(s.name)}
                              />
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
          </>
        )}
      </div>
      {adding && (
        <AddMcpDialog
          pid={pid}
          onClose={() => setAdding(false)}
          onAdded={(name, next) => (next === "login" ? setSigning(name) : setOpen(name))}
        />
      )}
      {opened && (
        <McpServerDialog
          pid={pid}
          server={opened}
          logo={logos.get(opened.name)}
          onClose={() => setOpen(null)}
          onSignIn={() => {
            setOpen(null);
            setSigning(opened.name);
          }}
        />
      )}
      {signingIn && (
        <McpSignInDialog
          pid={pid}
          server={signingIn}
          logo={logos.get(signingIn.name)}
          onClose={() => setSigning(null)}
        />
      )}
    </div>
  );
}

/** The name a server goes by without the plugin prefix: plugin:<plugin>:<server> → <server>. */
function shortName(name: string): string {
  return name.split(":").at(-1) || name;
}

// ------------------------------------------------------------------------------------------- one server
/** One key a server reads: set, or a field to keep its value in the system keychain. A key kept there can be replaced
 * (a wrong or renewed one); one that comes from the environment is changed where it is defined. */
function KeyRow({ pid, server, k }: { pid: string | null; server: McpServer; k: McpServer["keys"][number] }) {
  const studio = useStudio();
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const typing = !k.set || editing;
  const save = () =>
    void studio
      .mcpAct(pid, server.name, "secret", { var: k.var, value: value.trim() }, "ui.mcp.key.saved")
      .then((ok) => {
        if (!ok) return;
        setValue("");
        setEditing(false);
      });
  return (
    <DataTableRow className="grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
      <div className="min-w-0">
        <div className="truncate font-mono text-[12.5px] text-muted">{k.name || "—"}</div>
        <div className="truncate font-mono text-xs text-faint">${k.var}</div>
      </div>
      {typing ? (
        <input
          type="password"
          {...PLAIN}
          className={inputClassName("px-3 font-mono text-xs")}
          aria-label={t("ui.mcp.key.value", { var: k.var })}
          placeholder={t("ui.mcp.key.value.placeholder")}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && value.trim() && save()}
        />
      ) : (
        <span className="text-xs text-faint">{t(k.stored ? "ui.mcp.key.in.keychain" : "ui.mcp.key.in.env")}</span>
      )}
      {typing ? (
        <div className="flex items-center gap-1.5">
          {editing && (
            <Button size={32} onClick={() => (setEditing(false), setValue(""))}>
              {t("ui.mcp.key.cancel")}
            </Button>
          )}
          <Button variant="primary" size={32} disabled={!value.trim()} onClick={save}>
            {t("ui.mcp.key.save")}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <StatusChip tone="ok">{t("ui.mcp.key.set")}</StatusChip>
          {k.stored && (
            <Button size={32} onClick={() => setEditing(true)}>
              {t("ui.mcp.key.replace")}
            </Button>
          )}
        </div>
      )}
    </DataTableRow>
  );
}

/** Who signed in to a remote server, until when, and how the agent gets the token; sign in again or out. */
function SignInBlock({
  pid,
  server,
  auth,
  onSignIn,
}: {
  pid: string | null;
  server: McpServer;
  auth: NonNullable<McpServer["auth"]>;
  onSignIn?: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const orch = auth.by === "orch";
  const until = auth.expiresAt ? new Date(auth.expiresAt * 1000).toLocaleTimeString([], { timeStyle: "short" }) : "";
  const rows: [string, string][] = orch
    ? [
        [t("ui.mcp.auth.by"), t("ui.mcp.auth.by.orch", { issuer: auth.issuer.replace(/^https?:\/\//, "") })],
        [t("ui.mcp.auth.access"), auth.renews ? t("ui.mcp.auth.renews", { until }) : t("ui.mcp.auth.until", { until })],
        [t("ui.mcp.auth.kept"), t("ui.mcp.auth.kept.keychain")],
        [t("ui.mcp.auth.agent"), t("ui.mcp.auth.agent.helper")],
      ]
    : [
        [t("ui.mcp.auth.by"), t("ui.mcp.auth.by.claude")],
        [t("ui.mcp.auth.kept"), t("ui.mcp.auth.kept.claude")],
      ];
  return (
    <DialogField group label={t("ui.mcp.auth")} hint={orch ? t("ui.mcp.auth.signout.hint") : undefined}>
      <div className="flex flex-col gap-2 rounded-[10px] border border-line bg-panel-2 p-3" data-testid="mcp-auth">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2.5 text-[12.5px]">
            <span className="w-32 flex-none text-faint">{k}</span>
            <span className="min-w-0 flex-1 text-text">{v}</span>
          </div>
        ))}
        <div className="flex flex-wrap gap-2 pt-1">
          {onSignIn && (
            <Button size={32} icon="refresh" onClick={onSignIn}>
              {t("ui.mcp.auth.again")}
            </Button>
          )}
          {orch && (
            <Button
              variant="ghost"
              size={32}
              disabled={!!busy}
              onClick={() => void studio.mcpAct(pid, server.name, "signout", {}, "ui.mcp.auth.signed.out")}
            >
              {t("ui.mcp.auth.signout")}
            </Button>
          )}
        </div>
      </div>
    </DialogField>
  );
}

export function McpServerDialog({
  pid,
  server,
  logo,
  onClose,
  onSignIn,
}: {
  pid: string | null;
  server: McpServer;
  logo?: { icon?: string; iconData?: string };
  onClose: () => void;
  onSignIn?: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [kind, setKind] = useState<"all" | "read" | "write">("all");
  const [confirm, setConfirm] = useState(false);
  const [forget, setForget] = useState(true);
  const stored = server.keys.filter((k) => k.stored).map((k) => k.var);
  const plugin = server.scope === "plugin" ? (server.name.split(":")[1] ?? "") : "";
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
      icon={<BrandIcon name={shortName(server.name)} slug={logo?.icon} image={logo?.iconData} size={32} />}
      size={640}
      drawer
      scrollFade
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-[12.5px] text-muted">
            {total ? t("ui.mcp.allowed.of", { a: allowed, n: total }) : t("ui.mcp.tools.unknown")}
          </span>
          {confirm && stored.length > 0 && (
            <label className="flex items-center gap-2 text-[12.5px] text-muted">
              <input type="checkbox" checked={forget} onChange={(e) => setForget(e.target.checked)} />
              {t("ui.mcp.remove.forget")}
            </label>
          )}
          {plugin &&
            (confirm ? (
              <Button
                variant="danger"
                size={36}
                disabled={!!busy}
                onClick={() => void studio.mcpPlugin(pid, "uninstall", { plugin }).then((done) => done && onClose())}
              >
                {t("ui.mcp.plugin.uninstall.confirm", { plugin })}
              </Button>
            ) : (
              <Button variant="ghost" size={36} onClick={() => setConfirm(true)}>
                {t("ui.mcp.plugin.uninstall")}
              </Button>
            ))}
          {server.editable &&
            (confirm ? (
              <Button
                variant="danger"
                size={36}
                disabled={!!busy}
                onClick={() =>
                  void studio
                    .mcpAct(pid, server.name, "remove", { forget_secrets: forget }, "ui.mcp.removed")
                    .then((ok) => ok && onClose())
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
          actions={
            server.status === "needs_login" && onSignIn ? (
              <Button variant="you" size={32} onClick={onSignIn}>
                {t("ui.mcp.sign.in")}
              </Button>
            ) : undefined
          }
        />
      )}
      {server.keys.length > 0 && (
        <DialogField group label={t("ui.mcp.keys")} hint={t("ui.mcp.keys.hint")}>
          <DataTable>
            {server.keys.map((k) => (
              <KeyRow key={k.var} pid={pid} server={server} k={k} />
            ))}
          </DataTable>
        </DialogField>
      )}
      {server.auth && <SignInBlock pid={pid} server={server} auth={server.auth} onSignIn={onSignIn} />}
      <DialogField group label={t("ui.mcp.tools")} hint={t(pid ? "ui.mcp.tools.hint" : "ui.mcp.tools.machine.hint")}>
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
