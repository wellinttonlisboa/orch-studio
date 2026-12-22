import { useEffect, useState } from "react";
import type {
  KnowledgePageTab,
  RagCheck,
  RagGap,
  RagSearchHit,
  RagSourceKind,
  RagSourceSummary,
  RagStatus,
} from "../../../domain/rag.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { cardClassName } from "../../../shared/ui/ds/surface.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Dialog, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { inputClassName } from "../../../shared/ui/ds/input.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { t, when } from "../../i18n/index.ts";
import { FieldSelect } from "../../../shared/ui/ds/form-controls.tsx";
import { useMcp, useStudio, useStudioState } from "../../context.tsx";

const INTERNAL_SOURCE_NAME_KEYS = {
  "internal-adrs": "rag.sources.internal.adrs",
  "internal-rules": "rag.sources.internal.rules",
  "internal-memories": "rag.sources.internal.memories",
  "internal-docs": "rag.sources.internal.docs",
  "internal-cards": "rag.sources.internal.cards",
} as const;

type InternalSourceNameKey = (typeof INTERNAL_SOURCE_NAME_KEYS)[keyof typeof INTERNAL_SOURCE_NAME_KEYS];

const RAG_SOURCE_KIND_KEYS = {
  internal: "rag.sources.kind.internal",
  folder: "rag.sources.kind.folder",
  upload: "rag.sources.kind.upload",
  git: "rag.sources.kind.git",
  web: "rag.sources.kind.web",
  sql: "rag.sources.kind.sql",
  webhook: "rag.sources.kind.webhook",
  mcp: "rag.sources.kind.mcp",
} as const;

function ragSourceDisplayName(source: Pick<RagSourceSummary, "id" | "name">): string {
  const key = INTERNAL_SOURCE_NAME_KEYS[source.id as keyof typeof INTERNAL_SOURCE_NAME_KEYS] as
    | InternalSourceNameKey
    | undefined;
  return key ? t(key) : source.name;
}

function ragSourceKindLabel(kind: string): string {
  const key = RAG_SOURCE_KIND_KEYS[kind as keyof typeof RAG_SOURCE_KIND_KEYS];
  return key ? t(key) : kind;
}

function ragCheckName(check: RagCheck): string {
  return check.nameKey ? t(check.nameKey as "rag.doctor.check.rag-sources.name") : check.name;
}

function ragCheckDetail(check: RagCheck): string {
  return check.detailKey ? t(check.detailKey as "rag.doctor.detail.rag-sources.ok", check.detailParams) : check.detail;
}

function bytesLabel(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function HitCard({ h }: { h: RagSearchHit }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs text-faint">
        <span className="font-mono">
          {h.path}:{h.line_start}-{h.line_end}
        </span>
        <span>{h.score.toFixed(3)}</span>
      </div>
      <p className="mt-1 text-[13.5px] text-text">{h.text}</p>
    </>
  );
}

function Metrics({ rag, mode }: { rag: RagStatus; mode: string }) {
  return (
    <dl className="m-0 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <dt className="text-xs text-faint">{t("rag.metrics.files")}</dt>
        <dd className="text-lg font-bold text-text">{rag.files}</dd>
      </div>
      <div>
        <dt className="text-xs text-faint">{t("rag.metrics.chunks")}</dt>
        <dd className="text-lg font-bold text-text">{rag.chunks}</dd>
      </div>
      <div>
        <dt className="text-xs text-faint">{t("rag.metrics.updated")}</dt>
        <dd className="text-sm text-text">{rag.updatedAt ? when(rag.updatedAt) : "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-faint">{t("rag.metrics.index")}</dt>
        <dd className="text-sm text-text">
          {bytesLabel(rag.indexBytes)} · {mode}
        </dd>
      </div>
    </dl>
  );
}

function RagMain({ pid, rag, busy }: { pid: string; rag: RagStatus; busy: string | null }) {
  const studio = useStudio();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<RagSearchHit[]>([]);
  const mode = rag.searchMode === "hybrid" ? t("rag.mode.hybrid") : t("rag.mode.local");

  const search = async () => {
    const found = await studio.ragSearch(pid, q);
    if (found) setHits(found);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="ghost"
          size={32}
          disabled={!!busy}
          data-testid="rag-disable"
          onClick={() => void studio.ragDisable(pid)}
        >
          {t("rag.disable.action")}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[min(100%,320px)] flex-1 flex-col gap-1">
          <span className="text-xs font-semibold text-muted">{t("rag.search.label")}</span>
          <input
            className={inputClassName()}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("rag.search.placeholder")}
            onKeyDown={(e) => e.key === "Enter" && void search()}
          />
        </label>
        <Button variant="primary" size={36} icon="search" disabled={!!busy || !q.trim()} onClick={() => void search()}>
          {t("rag.search.action")}
        </Button>
        <Button variant="neutral" size={36} icon="refresh" disabled={!!busy} onClick={() => void studio.ragSync(pid)}>
          {t("rag.sync")}
        </Button>
        <Button variant="neutral" size={36} icon="list" disabled={!!busy} onClick={() => void studio.ragIndex(pid)}>
          {t("rag.reindex")}
        </Button>
      </div>
      <section className={cardClassName({ pad: true })} data-testid="rag-metrics">
        <Metrics rag={rag} mode={mode} />
      </section>
      {rag.doctor ? (
        <section className={cardClassName({ pad: true })} data-testid="rag-doctor">
          <h3 className="m-0 text-sm font-bold text-text">{t("rag.doctor.title")}</h3>
          <ul className="mt-2 space-y-1 text-[13px] text-muted">
            {rag.doctor.checks.map((c) => (
              <li key={c.key} className="flex flex-wrap items-center gap-2">
                <StatusChip tone={c.ok ? "ok" : "bad"}>{c.ok ? t("rag.doctor.ok") : t("rag.doctor.issue")}</StatusChip>
                <span className="font-medium text-text">{ragCheckName(c)}</span>
                <span>{ragCheckDetail(c)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {hits.length ? (
        <section className="flex flex-col gap-2" data-testid="rag-hits">
          {hits.map((h) => (
            <article key={h.chunk_id || `${h.path}-${h.line_start}`} className={cardClassName({ pad: true })}>
              <HitCard h={h} />
            </article>
          ))}
        </section>
      ) : (
        <EmptyState icon="search" title={t("rag.hits.empty.title")} text={t("rag.hits.empty.text")} />
      )}
      {rag.indexedPaths.length ? (
        <p className="font-mono text-xs text-faint">{t("rag.indexed.sample", { count: rag.indexedPaths.length })}</p>
      ) : null}
    </div>
  );
}

const SOURCE_KINDS: RagSourceKind[] = ["folder", "upload", "git", "web", "sql", "webhook", "mcp"];
const SCHEDULES = ["manual", "every_15m", "hourly", "daily", "on_commit"] as const;

function RagSources({ pid, rag, busy }: { pid: string; rag: RagStatus; busy: string | null }) {
  const studio = useStudio();
  const mcp = useMcp(pid);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<RagSourceKind>("folder");
  const [schedule, setSchedule] = useState<(typeof SCHEDULES)[number]>("manual");
  const [path, setPath] = useState("docs");
  const [url, setUrl] = useState("https://");
  const [dsnEnv, setDsnEnv] = useState("");
  const [sqlQuery, setSqlQuery] = useState("SELECT 1");
  const [branch, setBranch] = useState("");
  const [name, setName] = useState("");
  const [mcpServer, setMcpServer] = useState("");
  const [toolPick, setToolPick] = useState<Record<string, boolean>>({});
  const [accessTags, setAccessTags] = useState("");
  const [uploadName, setUploadName] = useState("note.md");
  const [uploadText, setUploadText] = useState("");

  const okServers = mcp.servers.filter((s) => s.status === "ok" && s.tools.some((tl) => tl.kind === "read"));
  const readTools = okServers.find((s) => s.name === mcpServer)?.tools.filter((tl) => tl.kind === "read") ?? [];

  const accessList = accessTags
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  const add = () => {
    const base = {
      kind,
      name: name || path || url || mcpServer || kind,
      schedule,
      accessList,
    };
    const body =
      kind === "mcp"
        ? {
            ...base,
            mcpServer,
            tools: Object.entries(toolPick)
              .filter(([, on]) => on)
              .map(([n]) => n),
          }
        : kind === "web"
          ? { ...base, url }
          : kind === "sql"
            ? { ...base, dsnEnv, query: sqlQuery }
            : kind === "git"
              ? { ...base, path, branch: branch.trim() || undefined }
              : kind === "webhook"
                ? { ...base, id: name || "webhook" }
                : kind === "upload"
                  ? { ...base, id: name || "uploads" }
                  : { ...base, path };
    void studio.ragAddSource(pid, body).then((ok) => {
      if (ok) setOpen(false);
    });
  };

  const uploadDoc = () => {
    void studio.ragUploadDocument(pid, {
      filename: uploadName,
      text: uploadText,
      accessList,
    });
  };

  const canAdd =
    kind === "folder"
      ? path.trim().length > 0
      : kind === "web"
        ? url.trim().length > 8
        : kind === "sql"
          ? dsnEnv.trim().length > 0 && sqlQuery.trim().length > 0
          : kind === "mcp"
            ? mcpServer.length > 0 && Object.values(toolPick).some(Boolean)
            : kind === "webhook" || kind === "upload" || kind === "git";

  const openDialog = (next: RagSourceKind) => {
    setKind(next);
    if (next === "mcp" && okServers[0]) setMcpServer(okServers[0].name);
    setOpen(true);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="rag-sources">
      <section className={cardClassName({ pad: true })} data-testid="rag-source-catalog">
        <h3 className="m-0 text-sm font-bold text-text">{t("rag.sources.catalog.title")}</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {SOURCE_KINDS.map((k) => (
            <Button
              key={k}
              variant="neutral"
              size={32}
              disabled={!!busy || (k === "mcp" && !okServers.length)}
              data-testid={`rag-source-kind-${k}`}
              onClick={() => openDialog(k)}
            >
              {t(`rag.sources.kind.${k}`)}
            </Button>
          ))}
        </div>
      </section>
      <section className={cardClassName({ pad: true })} data-testid="rag-upload-form">
        <h3 className="m-0 text-sm font-bold text-text">{t("rag.sources.upload.title")}</h3>
        <label className="mt-2 flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted">{t("rag.sources.upload.filename")}</span>
          <input className={inputClassName()} value={uploadName} onChange={(e) => setUploadName(e.target.value)} />
        </label>
        <label className="mt-2 flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted">{t("rag.sources.upload.content")}</span>
          <textarea
            className={inputClassName()}
            rows={4}
            value={uploadText}
            onChange={(e) => setUploadText(e.target.value)}
          />
        </label>
        <Button
          className="mt-3"
          variant="primary"
          size={36}
          disabled={!!busy || !uploadText.trim()}
          onClick={uploadDoc}
        >
          {t("rag.sources.upload.action")}
        </Button>
      </section>
      <DataTable>
        <DataTableHead
          className="grid-cols-[minmax(0,1fr)_88px_100px_88px_64px_64px_100px]"
          columns={[
            t("rag.sources.name"),
            t("rag.sources.kind"),
            t("rag.sources.schedule"),
            t("rag.sources.lastRun"),
            t("rag.sources.files"),
            t("rag.sources.chunks"),
            t("rag.sources.status"),
          ]}
        />
        {rag.sources.map((s) => (
          <DataTableRow key={s.id} className="grid-cols-[minmax(0,1fr)_88px_100px_88px_64px_64px_100px]">
            <span className="truncate font-semibold">{ragSourceDisplayName(s)}</span>
            <span className="text-xs text-muted">{ragSourceKindLabel(s.kind)}</span>
            <span className="text-xs text-muted">
              {t(`rag.sources.schedule.${s.schedule || "manual"}` as "rag.sources.schedule.manual")}
            </span>
            <span className="truncate text-xs text-faint">{s.lastRunAt ? when(s.lastRunAt) : "—"}</span>
            <span>{s.files}</span>
            <span>{s.chunks}</span>
            <StatusChip tone={s.lastError ? "bad" : s.enabled ? "ok" : "neutral"}>
              {s.lastError
                ? t("rag.sources.status.error")
                : s.enabled
                  ? t("rag.sources.enabled")
                  : t("rag.sources.disabled")}
            </StatusChip>
          </DataTableRow>
        ))}
      </DataTable>
      {open ? (
        <Dialog title={t("rag.sources.add")} onClose={() => setOpen(false)}>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.sources.kind")}</span>
            <FieldSelect value={kind} onChange={(e) => setKind(e.target.value as RagSourceKind)}>
              {SOURCE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`rag.sources.kind.${k}`)}
                </option>
              ))}
            </FieldSelect>
          </label>
          <label className="mt-3 flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.sources.schedule")}</span>
            <FieldSelect value={schedule} onChange={(e) => setSchedule(e.target.value as (typeof SCHEDULES)[number])}>
              {SCHEDULES.map((s) => (
                <option key={s} value={s}>
                  {t(`rag.sources.schedule.${s}`)}
                </option>
              ))}
            </FieldSelect>
          </label>
          <label className="mt-3 flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.sources.name")}</span>
            <input className={inputClassName()} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {kind === "folder" || kind === "git" ? (
            <label className="mt-3 flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted">{t("rag.sources.path")}</span>
              <input className={inputClassName()} value={path} onChange={(e) => setPath(e.target.value)} />
            </label>
          ) : null}
          {kind === "git" ? (
            <label className="mt-3 flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted">{t("rag.sources.branch")}</span>
              <input className={inputClassName()} value={branch} onChange={(e) => setBranch(e.target.value)} />
            </label>
          ) : null}
          {kind === "web" ? (
            <label className="mt-3 flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted">{t("rag.sources.url")}</span>
              <input className={inputClassName()} value={url} onChange={(e) => setUrl(e.target.value)} />
            </label>
          ) : null}
          {kind === "sql" ? (
            <>
              <label className="mt-3 flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">{t("rag.sources.dsnEnv")}</span>
                <input
                  className={inputClassName()}
                  value={dsnEnv}
                  placeholder={t("rag.sources.dsnEnv.placeholder")}
                  onChange={(e) => setDsnEnv(e.target.value)}
                />
              </label>
              <label className="mt-3 flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">{t("rag.sources.query")}</span>
                <textarea
                  className={inputClassName()}
                  rows={3}
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                />
              </label>
            </>
          ) : null}
          {kind === "mcp" ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">{t("rag.sources.mcp.server")}</span>
                <FieldSelect
                  value={mcpServer}
                  onChange={(e) => {
                    setMcpServer(e.target.value);
                    setToolPick({});
                  }}
                >
                  {okServers.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </FieldSelect>
              </label>
              <fieldset className="mt-3 border-0 p-0">
                <legend className="text-xs font-semibold text-muted">{t("rag.sources.mcp.tools")}</legend>
                <ul className="mt-2 space-y-1" data-testid="rag-mcp-tools">
                  {readTools.map((tl) => (
                    <li key={tl.name}>
                      <label className="flex items-center gap-2 text-[13px] text-text">
                        <input
                          type="checkbox"
                          checked={!!toolPick[tl.name]}
                          onChange={(e) => setToolPick((p) => ({ ...p, [tl.name]: e.target.checked }))}
                        />
                        <span className="font-mono text-xs">{tl.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            </>
          ) : null}
          <label className="mt-3 flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t("rag.sources.mcp.access")}</span>
            <input
              className={inputClassName()}
              value={accessTags}
              placeholder={t("rag.sources.mcp.access.placeholder")}
              onChange={(e) => setAccessTags(e.target.value)}
            />
          </label>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("ui.cancel")}
            </Button>
            <Button variant="primary" disabled={!!busy || !canAdd} onClick={add}>
              {t("ui.new")}
            </Button>
          </DialogFooter>
        </Dialog>
      ) : null}
    </div>
  );
}

function RagGaps({ pid, busy }: { pid: string; busy: string | null }) {
  const studio = useStudio();
  const [gaps, setGaps] = useState<RagGap[]>([]);

  useEffect(() => {
    void studio.api
      .ragGaps(pid)
      .then(setGaps)
      .catch(() => setGaps([]));
  }, [pid, studio]);

  const resolve = (id: string) => {
    void studio.ragResolveGap(pid, id).then((ok) => {
      if (ok) void studio.api.ragGaps(pid).then(setGaps);
    });
  };

  const open = gaps.filter((g) => g.status === "open");
  if (!open.length) {
    return <EmptyState icon="chat" title={t("rag.gaps.empty.title")} text={t("rag.gaps.empty.text")} />;
  }

  return (
    <DataTable data-testid="rag-gaps">
      <DataTableHead
        className="grid-cols-[minmax(0,1fr)_120px_100px]"
        columns={[t("rag.gaps.query"), t("rag.gaps.reason"), ""]}
      />
      {open.map((g) => (
        <DataTableRow key={g.id} className="grid-cols-[minmax(0,1fr)_120px_100px]">
          <span className="text-text">{g.query}</span>
          <span className="text-xs text-muted">{g.reason}</span>
          <Button variant="ghost" size={32} disabled={!!busy} onClick={() => resolve(g.id)}>
            {t("rag.gaps.resolve")}
          </Button>
        </DataTableRow>
      ))}
    </DataTable>
  );
}

function RagOptIn({ pid }: { pid: string }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  return (
    <div data-testid="rag-optin">
      <EmptyState icon="layers" title={t("rag.optin.title")} text={t("rag.optin.text")}>
        <Button variant="primary" size={36} icon="sparkle" disabled={!!busy} onClick={() => void studio.ragEnable(pid)}>
          {t("rag.optin.enable")}
        </Button>
      </EmptyState>
    </div>
  );
}

export function RagKnowledgePanel({
  pid,
  tab,
  rag,
}: {
  pid: string;
  tab: Extract<KnowledgePageTab, "rag" | "sources" | "gaps">;
  rag: RagStatus;
}) {
  const busy = useStudioState((s) => s.busy);
  if (!rag.enabled) return <RagOptIn pid={pid} />;
  if (tab === "sources") return <RagSources pid={pid} rag={rag} busy={busy} />;
  if (tab === "gaps") return <RagGaps pid={pid} busy={busy} />;
  return <RagMain pid={pid} rag={rag} busy={busy} />;
}
