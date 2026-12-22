// Adding an MCP server, the way the server asks for it: one click when it needs nothing, a short form when it needs
// values (secrets go to the system keychain), a sign-in through Claude Code when it uses OAuth. The servers come from
// Orch Studio's catalog (with the service's logo) or from the official MCP registry; manual and pasted JSON stay.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  MCP_CATEGORIES,
  MCP_NAME,
  MCP_STATUS_TONE,
  addNeeds,
  matchesCatalog,
  onlyOptional,
  suggestVar,
  type McpAddInput,
  type McpCatalogItem,
  type McpCategory,
  type McpServer,
  type McpTransport,
} from "../../../domain/mcp.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { BrandIcon, DsIcon } from "../../../shared/ui/icons/index.ts";
import { useMcpCatalog, useStudio, useStudioState } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { PluginInstallDialog, PluginsTab } from "./PluginsTab.tsx";
import type { McpPlugin } from "../../../domain/mcp.ts";

/** Typed values stay as typed: no autocorrect, capitals or curly quotes (a Mac adds them). */
export const PLAIN = { autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: false } as const;

type Mode = "catalog" | "plugins" | "registry" | "manual" | "json";
type KeyRow = { name: string; var: string };
export type AddedNext = "login" | "ready";

/** Reads what a README gives: {"mcpServers": {"name": {...}}} or one server object. */
export function parseMcpJson(text: string): Partial<McpAddInput> | null {
  try {
    // A Mac turns typed quotes into curly ones; a README pasted through a chat may bring them too.
    const straight = text.replace(/[\u201c\u201d\u201e\u2033]/g, '"').replace(/[\u2018\u2019]/g, "'");
    const data = JSON.parse(straight) as Record<string, unknown>;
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

function itemDescription(item: McpCatalogItem): string {
  return item.source === "catalog" ? t(`ui.mcp.catalog.${item.id}`) : item.description;
}

function AccessChip({ item }: { item: McpCatalogItem }) {
  const need = addNeeds(item);
  const values = onlyOptional(item) ? "ui.mcp.access.optional.key" : "ui.mcp.access.key";
  // The registry does not say whether a remote server signs in: a remote with nothing to fill in only may ask.
  const login = item.source === "registry" ? "ui.mcp.access.maybe.login" : "ui.mcp.access.login";
  const label = need === "login" ? login : need === "values" ? values : "ui.mcp.access.none";
  return <StatusChip tone={need === "login" ? "violet" : need === "values" ? "agent" : "ok"}>{t(label)}</StatusChip>;
}

function AddButton({ item, busy, onAdd }: { item: McpCatalogItem; busy: boolean; onAdd: () => void }) {
  if (item.added)
    return (
      <StatusChip tone={MCP_STATUS_TONE[(item.status || "untested") as McpServer["status"]] ?? "neutral"}>
        {t("ui.mcp.added.chip")}
      </StatusChip>
    );
  return (
    <Button variant="neutral" size={32} icon="plus" disabled={busy} onClick={onAdd}>
      {t("ui.mcp.add.one")}
    </Button>
  );
}

function CatalogCard({ item, busy, onAdd }: { item: McpCatalogItem; busy: boolean; onAdd: () => void }) {
  return (
    <div
      className="flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-line bg-panel-2 p-3.5"
      data-testid="mcp-card"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <BrandIcon name={item.name} slug={item.icon} image={item.iconData} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <b className="truncate text-sm text-text">{item.name}</b>
            {item.official && <DsIcon name="check" size={16} className="text-[#93c5fd]" />}
          </div>
          <div className="truncate text-xs text-faint">
            {item.official ? t("ui.mcp.official.by", { who: item.publisher }) : item.publisher}
          </div>
        </div>
      </div>
      <p className="m-0 line-clamp-2 min-h-[36px] text-[12.5px] leading-[1.45] text-muted">{itemDescription(item)}</p>
      <div className="flex items-center gap-2">
        <AccessChip item={item} />
        <span className="flex-1" />
        <AddButton item={item} busy={busy} onAdd={onAdd} />
      </div>
    </div>
  );
}

/** The values a server asks for, in a short form; a secret is typed once and kept in the system keychain. */
function ValuesForm({
  item,
  values,
  onValues,
}: {
  item: McpCatalogItem;
  values: Record<string, string>;
  onValues: (v: Record<string, string>) => void;
}) {
  const [shown, setShown] = useState<Record<string, boolean>>({});
  return (
    <>
      <div className="flex items-center gap-3">
        <BrandIcon name={item.name} slug={item.icon} image={item.iconData} size={40} />
        <div className="min-w-0">
          <b className="text-[15px] text-text">{t("ui.mcp.add.named", { name: item.name })}</b>
          <div className="text-[12.5px] text-muted">{itemDescription(item)}</div>
        </div>
      </div>
      {item.oauthClient && (
        <Banner
          tone="agent"
          icon="key"
          title={t("ui.mcp.app.title", { name: item.name })}
          sub={t("ui.mcp.app.sub", { name: item.name })}
          actions={
            item.setupUrl ? (
              <a
                href={item.setupUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-line-2 px-3 text-[13px] font-semibold text-text no-underline"
              >
                {t("ui.mcp.app.open")}
                <DsIcon name="ext" size={16} />
              </a>
            ) : undefined
          }
        />
      )}
      {item.oauthClient && item.redirect && (
        <DialogField group label={t("ui.mcp.app.redirect", { name: item.name })} hint={t("ui.mcp.app.redirect.hint")}>
          <div className="flex items-center gap-2">
            <input
              readOnly
              className={inputClassName("font-mono text-xs")}
              aria-label={t("ui.mcp.app.redirect", { name: item.name })}
              value={item.redirect}
            />
            <IconButton
              icon="copy"
              size={32}
              label={t("ui.mcp.app.redirect.copy")}
              onClick={() => void navigator.clipboard?.writeText(item.redirect)}
            />
          </div>
        </DialogField>
      )}
      {item.inputs.map((input) => (
        <DialogField
          key={input.id}
          label={input.required ? input.prompt : t("ui.mcp.optional", { what: input.prompt })}
          hint={
            input.type !== "secret"
              ? undefined
              : item.oauthClient
                ? t("ui.mcp.app.secret.hint")
                : t("ui.mcp.secret.hint")
          }
        >
          <div className="flex items-center gap-2">
            <input
              className={inputClassName("font-mono")}
              type={input.type === "secret" && !shown[input.id] ? "password" : "text"}
              {...PLAIN}
              aria-label={input.prompt}
              value={values[input.id] ?? ""}
              onChange={(e) => onValues({ ...values, [input.id]: e.target.value })}
            />
            {input.type === "secret" && (
              <IconButton
                icon="eye"
                size={32}
                label={t(shown[input.id] ? "ui.mcp.secret.hide" : "ui.mcp.secret.show")}
                onClick={() => setShown({ ...shown, [input.id]: !shown[input.id] })}
              />
            )}
          </div>
        </DialogField>
      ))}
    </>
  );
}

function RegistryResults({
  pid,
  query,
  busy,
  onAdd,
}: {
  pid: string | null;
  query: string;
  busy: boolean;
  onAdd: (item: McpCatalogItem) => void;
}) {
  const studio = useStudio();
  const [more, setMore] = useState<{ items: McpCatalogItem[]; next: string } | null>(null);
  const page = useQuery({
    queryKey: [...queryKeys.mcpCatalog(pid), "registry", query],
    queryFn: () => studio.api.mcpRegistry(pid, query),
    enabled: !!query,
    staleTime: 5 * 60_000,
    retry: false,
  });
  if (!query)
    return (
      <EmptyState compact icon="search" title={t("ui.mcp.registry.start")} text={t("ui.mcp.registry.start.text")} />
    );
  if (page.isPending) return <span className="text-[12.5px] text-faint">{t("ui.loading")}</span>;
  if (page.isError)
    return <Banner tone="bad" icon="alert" title={t("ui.mcp.registry.down")} sub={String(page.error?.message ?? "")} />;
  const items = [...(page.data?.items ?? []), ...(more?.items ?? [])];
  const next = more ? more.next : (page.data?.next ?? "");
  if (!items.length)
    return (
      <EmptyState
        compact
        icon="search"
        title={t("ui.mcp.registry.none", { q: query })}
        text={t("ui.mcp.registry.start.text")}
      />
    );
  return (
    <>
      <DataTable>
        {items.map((item) => (
          <DataTableRow key={item.id} className="grid-cols-[minmax(0,1fr)_150px_auto]">
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandIcon name={item.name} image={item.iconData} size={32} />
              <div className="min-w-0">
                <b className="truncate text-[13.5px] text-text">{item.name}</b>
                <div className="truncate font-mono text-xs text-faint">
                  {item.id.replace(/^registry:/, "")}
                  {item.version ? ` · v${item.version}` : ""}
                </div>
                <div className="truncate text-[12.5px] text-muted">{item.description}</div>
              </div>
            </div>
            <AccessChip item={item} />
            <span className="flex justify-end">
              <AddButton item={item} busy={busy} onAdd={() => onAdd(item)} />
            </span>
          </DataTableRow>
        ))}
      </DataTable>
      {next && (
        <Button
          variant="ghost"
          size={32}
          icon="chevdown"
          className="self-center"
          onClick={() =>
            void studio.api
              .mcpRegistry(pid, query, next)
              .then((p) => setMore({ items: [...(more?.items ?? []), ...p.items], next: p.next }))
          }
        >
          {t("ui.mcp.registry.more")}
        </Button>
      )}
    </>
  );
}

export function AddMcpDialog({
  pid,
  onClose,
  onAdded,
}: {
  pid: string | null;
  onClose: () => void;
  onAdded: (name: string, next: AddedNext) => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy) === "mcp:add";
  const catalog = useMcpCatalog(pid, true);
  const [mode, setMode] = useState<Mode>("catalog");
  const [search, setSearch] = useState("");
  const [registryQuery, setRegistryQuery] = useState("");
  const [category, setCategory] = useState<McpCategory | "all">("all");
  const [asking, setAsking] = useState<McpCatalogItem | null>(null);
  const [plugin, setPlugin] = useState<McpPlugin | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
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
      onAdded(added.name, added.next);
    }
  };
  const addItem = (item: McpCatalogItem, given: Record<string, string> = {}) =>
    void add({
      name: "",
      scope,
      ...(item.source === "registry" ? { registry: item.id.replace(/^registry:/, "") } : { catalog: item.id }),
      values: given,
      transport: item.transport,
      command: "",
      args: [],
      url: "",
      keys: [],
      test: true,
    });
  const pick = (item: McpCatalogItem) => {
    if (addNeeds(item) === "values") {
      setValues({});
      setAsking(item);
    } else addItem(item);
  };
  const valuesReady = !!asking && asking.inputs.every((i) => !i.required || (values[i.id] ?? "").trim());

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
  const shown = (catalog ?? []).filter((item) => matchesCatalog(item, search, category));
  // The official server of a service is in the catalog; the registry search ranks it among many others.
  const recommendedMatches = registryQuery
    ? (catalog ?? []).filter((item) => matchesCatalog(item, registryQuery, "all"))
    : [];

  if (plugin)
    return (
      <PluginInstallDialog
        pid={pid}
        plugin={plugin}
        onBack={() => setPlugin(null)}
        onInstalled={(name, next) => {
          onClose();
          if (name) onAdded(name, next);
        }}
      />
    );

  if (asking)
    return (
      <Dialog
        title={t("ui.mcp.add")}
        subtitle={t(pid ? `ui.mcp.where.${scope}.hint` : "ui.mcp.add.sub")}
        icon={<DsIcon name="plug" size={20} />}
        size={480}
        onClose={onClose}
        footer={
          <>
            <Button variant="ghost" size={36} onClick={() => setAsking(null)}>
              {t("ui.back")}
            </Button>
            <span className="flex-1" />
            <Button variant="primary" size={36} disabled={!valuesReady || busy} onClick={() => addItem(asking, values)}>
              {t("ui.mcp.add.and.test")}
            </Button>
          </>
        }
      >
        <ValuesForm item={asking} values={values} onValues={setValues} />
      </Dialog>
    );

  return (
    <Dialog
      title={t("ui.mcp.add")}
      subtitle={t("ui.mcp.add.sub")}
      icon={<DsIcon name="plug" size={20} />}
      size={920}
      scrollFade
      // One height for every tab: switching tabs or typing never moves the fields under the pointer.
      className="h-[min(90vh,720px)]"
      onClose={onClose}
      footer={
        <>
          <span className="flex-1 text-[12.5px] text-muted">{t("ui.mcp.add.foot")}</span>
          <Button variant="ghost" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          {mode === "manual" && (
            <Button variant="primary" size={36} icon="plus" disabled={!ready || busy} onClick={submit}>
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
          { k: "catalog", label: t("ui.mcp.mode.catalog"), count: catalog?.length },
          { k: "plugins", label: t("ui.mcp.mode.plugins") },
          { k: "registry", label: t("ui.mcp.mode.registry") },
          { k: "manual", label: t("ui.mcp.mode.manual") },
          { k: "json", label: t("ui.mcp.mode.json") },
        ]}
      />
      {pid && mode !== "plugins" ? (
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
      {mode === "catalog" && (
        <>
          <input
            type="search"
            {...PLAIN}
            className={inputClassName("px-3 text-[13px]")}
            aria-label={t("ui.mcp.catalog.search")}
            placeholder={t("ui.mcp.catalog.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <SegGroup<McpCategory | "all">
            scroll
            label={t("ui.mcp.category")}
            value={category}
            onChange={setCategory}
            items={[
              { k: "all", label: t("ui.all") },
              ...MCP_CATEGORIES.map((c) => ({ k: c, label: t(`ui.mcp.category.${c}`) })),
            ]}
          />
          {catalog === undefined ? (
            <span className="text-[12.5px] text-faint">{t("ui.loading")}</span>
          ) : shown.length ? (
            <div className="grid grid-cols-3 gap-2.5 max-lg:grid-cols-2 max-md:grid-cols-1">
              {shown.map((item) => (
                <CatalogCard key={item.id} item={item} busy={busy} onAdd={() => pick(item)} />
              ))}
            </div>
          ) : (
            <EmptyState compact icon="search" title={t("ui.mcp.catalog.none")} text={t("ui.mcp.registry.hint")} />
          )}
          <div className="flex items-center gap-2.5 rounded-[10px] border border-dashed border-line-2 px-3 py-2.5 text-[12.5px] text-muted">
            <DsIcon name="search" size={16} />
            <span className="flex-1">{t("ui.mcp.registry.hint")}</span>
            <Button
              variant="neutral"
              size={32}
              onClick={() => {
                setRegistryQuery(search.trim());
                setMode("registry");
              }}
            >
              {t("ui.mcp.registry.go")}
            </Button>
          </div>
        </>
      )}
      {mode === "plugins" && <PluginsTab pid={pid} onPick={setPlugin} />}
      {mode === "registry" && (
        <>
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setRegistryQuery(search.trim());
            }}
          >
            <input
              type="search"
              {...PLAIN}
              className={inputClassName("px-3 text-[13px]")}
              aria-label={t("ui.mcp.registry.search")}
              placeholder={t("ui.mcp.registry.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button type="submit" variant="neutral" size={36} icon="search" disabled={!search.trim()}>
              {t("ui.mcp.registry.find")}
            </Button>
          </form>
          <span className="text-xs text-faint">{t("ui.mcp.registry.source")}</span>
          {registryQuery && recommendedMatches.length > 0 && (
            <>
              <span className="text-xs font-semibold uppercase tracking-[.04em] text-faint">
                {t("ui.mcp.registry.recommended")}
              </span>
              <div className="grid grid-cols-3 gap-2.5 max-lg:grid-cols-2 max-md:grid-cols-1">
                {recommendedMatches.map((item) => (
                  <CatalogCard key={item.id} item={item} busy={busy} onAdd={() => pick(item)} />
                ))}
              </div>
              <span className="text-xs font-semibold uppercase tracking-[.04em] text-faint">
                {t("ui.mcp.registry.results")}
              </span>
            </>
          )}
          <RegistryResults pid={pid} query={registryQuery} busy={busy} onAdd={pick} />
        </>
      )}
      {mode === "manual" && (
        <>
          <DialogField
            label={t("ui.mcp.name")}
            hint={name && !validName ? t("ui.mcp.name.rule") : t("ui.mcp.name.hint")}
          >
            <input
              {...PLAIN}
              className={inputClassName("font-mono")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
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
              <input
                {...PLAIN}
                className={inputClassName("font-mono")}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </DialogField>
          ) : (
            <DialogField label={t("ui.mcp.command")} hint={t("ui.mcp.command.hint")}>
              <input
                {...PLAIN}
                className={inputClassName("font-mono")}
                value={command}
                onChange={(e) => setCommand(e.target.value)}
              />
            </DialogField>
          )}
          <DialogField group label={t("ui.mcp.keys")} hint={t("ui.mcp.keys.add.hint")}>
            <div className="flex flex-col gap-2">
              {keys.map((k, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                  <input
                    {...PLAIN}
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
                    {...PLAIN}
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
            {...PLAIN}
            rows={8}
            value={json}
            onChange={(e) => setJson(e.target.value)}
          />
        </DialogField>
      )}
    </Dialog>
  );
}
