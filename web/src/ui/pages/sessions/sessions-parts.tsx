import { useEffect, useMemo, useState } from "react";
import { money, t, when } from "../../i18n/index.ts";
import { SearchInput } from "../../components/search-input.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuTrigger } from "../../../shared/ui/ds/menu.tsx";
import { buildTree, type FileContent, type FileTree } from "../../../domain/project.ts";
import type { ChangedFile } from "../../../domain/change.ts";
import type { SessionSummary } from "../../../domain/session.ts";
import type { ChatRef } from "../../components/chat.tsx";
import { Empty } from "../../components/common.tsx";
import { FileDiff } from "../../components/diff.tsx";
import { useStudio } from "../../context.tsx";
import { useWorkBlock } from "../../components/new-menu.tsx";
import { Icon } from "../../icons.tsx";
import { usePrefs } from "../../prefs.ts";
import { highlightLines, languageFor } from "../../code.ts";
import { href, Link, navigate } from "../../router/index.ts";
import { ancestors, Node } from "../files/files-tree.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { actionButtonClassName } from "../../../shared/ui/ds/action-button.tsx";
import {
  codeLineClassName,
  codeLineGutterClassName,
  codeViewerSelectableClassName,
} from "../../../shared/ui/ds/code-viewer.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { cn } from "../../../shared/lib/cn.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";

export const NEW = "new";

export function SessionStatusDot({ state }: { state: string }) {
  return (
    <span
      className={cn(
        "size-2 shrink-0 rounded-full",
        state === "running" && "animate-pulse bg-agent",
        state === "open" && "bg-agent",
        state === "committed" && "bg-ok",
        state === "closed" && "bg-[#3a4468]",
        state === "new" && "border border-dashed border-[#6b7394] bg-transparent",
      )}
      aria-hidden
    />
  );
}

export function ReadOnlyCommitBanner() {
  return (
    <div
      className="flex gap-3 rounded-xl border border-line border-l-[3px] border-l-faint bg-panel px-3.5 py-3"
      role="status"
      data-testid="sessions-mobile-readonly-banner"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
        <DsIcon name="monitor" size={18} />
      </span>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-text">{t("ui.files.mobile.commit_on_desktop.title")}</div>
        <div className="mt-0.5 text-xs leading-snug text-muted">{t("ui.files.mobile.commit_on_desktop.text")}</div>
      </div>
    </div>
  );
}

function sessionState(s: SessionSummary) {
  return s.running ? "running" : s.status === "closed" ? "closed" : s.commits.length ? "committed" : "open";
}

const stateLabel: Record<string, string> = {
  running: "ui.working",
  open: "ui.open.6",
  committed: "ui.committed.2",
  closed: "ui.ended",
};

export function SessionSwitcher({
  pid,
  current,
  list,
}: {
  pid: string;
  current: SessionSummary | null;
  list: SessionSummary[];
}) {
  const blocked = useWorkBlock(pid);
  const [open, setOpen] = useState(false);
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  return (
    <MenuRoot open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 max-w-full items-center gap-2 rounded-lg border border-line-2 bg-panel-2 px-3 text-sm text-text"
        >
          <SessionStatusDot state={current ? sessionState(current) : "new"} />
          {current && <span className="font-mono text-xs text-sky-300">{current.id}</span>}
          <b className="min-w-0 truncate font-semibold">
            {current ? current.title || current.id : t("ui.new.session")}
          </b>
          <Icon name="down" size={12} />
        </button>
      </MenuTrigger>
      <MenuContent align="start" className="min-w-[320px]">
        <MenuItem disabled={!!blocked} title={blocked ?? undefined} onSelect={() => go(href.sessions(pid, NEW))}>
          <Icon name={blocked ? "lock" : "plus"} size={13} />
          <b>{t("ui.new.session")}</b>
        </MenuItem>
        {list.length > 0 && <MenuLabel>{t("ui.recent")}</MenuLabel>}
        {list.map((s) => (
          <MenuItem
            key={s.id}
            className={s.id === current?.id ? selectedWithChildrenClassName : ""}
            onSelect={() => go(href.sessions(pid, s.id))}
          >
            <SessionStatusDot state={sessionState(s)} />
            <span className="font-mono text-xs text-faint">{s.id}</span>
            <span className="min-w-0 flex-1 truncate">{s.title || s.id}</span>
            <span className="text-xs text-faint">{t(stateLabel[sessionState(s)]!)}</span>
          </MenuItem>
        ))}
      </MenuContent>
    </MenuRoot>
  );
}

export function SessionRail({
  pid,
  current,
  list,
}: {
  pid: string;
  current: SessionSummary | null;
  list: SessionSummary[];
}) {
  const blocked = useWorkBlock(pid);
  return (
    <aside
      className="flex w-[260px] shrink-0 flex-col overflow-auto border-r border-line bg-rail/50 min-h-0"
      aria-label={t("ui.session")}
    >
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <b className="flex-1 text-sm">{t("ui.session")}</b>
        <Button
          variant="primary"
          size={32}
          icon={blocked ? "lock" : "plus"}
          disabled={!!blocked}
          title={blocked ?? undefined}
          onClick={() => navigate(href.sessions(pid, NEW))}
        >
          {t("ui.new.session")}
        </Button>
      </div>
      {list.length > 0 && <div className="px-2.5 pb-1 pt-2 text-xs font-semibold text-faint">{t("ui.recent")}</div>}
      <div className="flex flex-col gap-0.5 p-1.5 pb-6">
        {list.map((s) => {
          const on = s.id === current?.id;
          return (
            <button
              key={s.id}
              type="button"
              className={cn(
                "flex min-h-[60px] items-center gap-2 rounded-[10px] px-2.5 text-left",
                on && selectedWithChildrenClassName,
              )}
              onClick={() => navigate(href.sessions(pid, s.id))}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-mono text-xs text-faint">{s.id}</span>
                <span className="block truncate text-sm font-semibold">{s.title || s.id}</span>
                <span className="block text-xs text-faint">
                  {[s.createdBy && t("ui.opened.by", { who: s.createdBy }), when(s.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <SessionStatusDot state={sessionState(s)} />
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export function SessionMeta({
  pid,
  summary,
  forCard,
  session,
  onClose,
}: {
  pid: string;
  summary: SessionSummary | null;
  forCard: boolean;
  session: string | null;
  onClose: () => void;
}) {
  return (
    <>
      <span className="hidden text-xs text-muted sm:inline">
        {summary
          ? [
              summary.createdBy && t("ui.opened.by", { who: summary.createdBy }),
              when(summary.createdAt),
              summary.cost > 0 ? money(summary.cost) : "",
              summary.commits.length
                ? t(summary.commits.length === 1 ? "ui.1.commit" : "ui.commits.2", { n: summary.commits.length })
                : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : t("ui.starts.with.the.first.message")}
      </span>
      {forCard && summary && (
        <span className="hidden text-xs text-muted lg:inline">
          · {t("ui.adjusts.card.the.commit.happens.at", { card: summary.card })}{" "}
          <Link to={href.card(pid, summary.card, "implement")}>{t("ui.go.to.the.commit")}</Link>
        </span>
      )}
      <span className="ml-auto" />
      {session && summary?.status === "open" && (
        <button
          className={actionButtonClassName({ size: "sm" })}
          onClick={onClose}
          title={t("ui.the.conversation.is.kept.you.can")}
        >
          {t("ui.end.session")}
        </button>
      )}
    </>
  );
}

export function ProjectFiles({
  tree,
  selected,
  onPick,
}: {
  tree: FileTree | null;
  selected: string | null;
  onPick: (p: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (selected) setOpen((o) => new Set([...o, ...ancestors(selected)]));
  }, [selected]);
  const root = useMemo(() => {
    const files = tree?.files ?? [];
    const q = filter.trim().toLowerCase();
    return buildTree(q ? files.filter((f) => f.toLowerCase().includes(q)) : files, tree?.status ?? {});
  }, [tree, filter]);
  const toggle = (p: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });
  return (
    <div className="flex flex-col">
      <SearchInput className="mb-2" value={filter} onChange={setFilter} placeholder={t("ui.filter.files.2")} />
      {!tree && <span className="p-1.5 text-xs text-muted">{t("ui.loading")}</span>}
      {root.children.map((n) => (
        <Node
          key={n.path}
          node={n}
          depth={0}
          open={open}
          filter={!!filter}
          toggle={toggle}
          selected={selected}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

export function CodeArea({
  pid,
  tabs,
  active,
  setActive,
  closeTab,
  changes,
  status,
  cite,
  readOnly,
}: {
  pid: string;
  tabs: string[];
  active: string | null;
  setActive: (p: string) => void;
  closeTab: (path: string) => void;
  changes: ChangedFile[];
  status: Record<string, string>;
  cite: (ref: ChatRef, ask?: boolean) => void;
  readOnly?: boolean;
}) {
  const studio = useStudio();
  const { codeTheme } = usePrefs();
  const change = changes.find((c) => c.path === active) ?? null;
  const [mode, setMode] = useState<"diff" | "file">("diff");
  const [file, setFile] = useState<FileContent | null>(null);
  const [sel, setSel] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    setSel(null);
    setMode("diff");
  }, [active]);
  const showDiff = !!change && mode === "diff";
  useEffect(() => {
    if (!active || showDiff) return;
    setFile(null);
    studio.api
      .file(pid, active)
      .then(setFile)
      .catch(() => setFile(null));
  }, [pid, active, showDiff, studio, changes]);
  const lines = useMemo(
    () => (file && !file.binary && !file.tooLarge ? highlightLines(file.text, languageFor(file.path)) : []),
    [file],
  );
  const pick = (n: number, extend: boolean) =>
    setSel((s) => (extend && s ? { from: Math.min(s.from, n), to: Math.max(s.to, n) } : { from: n, to: n }));

  if (!active) {
    return <Empty fill icon="files" title={t("ui.pick.a.file")} text={t("ui.open.any.file.on.the.left")} />;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-[42px] shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-2">
        {tabs.map((tabPath) => (
          <div
            key={tabPath}
            className={cn(
              "flex h-[30px] shrink-0 items-center rounded-md text-faint",
              tabPath === active && "bg-[#131a33] text-text",
            )}
            title={tabPath}
          >
            <button
              type="button"
              className="flex h-[30px] items-center gap-1.5 border-0 bg-transparent px-3 text-xs text-inherit"
              onClick={() => setActive(tabPath)}
            >
              {tabPath.split("/").pop()}
              {(status[tabPath] || changes.some((c) => c.path === tabPath)) && (
                <span className="size-1.5 rounded-full bg-you" aria-label={t("ui.modified")} />
              )}
            </button>
            {!readOnly && (
              <button
                type="button"
                className="mr-1 grid size-[22px] place-items-center rounded text-faint hover:bg-line-2 hover:text-text"
                aria-label={t("ui.close.4", { name: tabPath })}
                onClick={() => closeTab(tabPath)}
              >
                <Icon name="close" size={10} />
              </button>
            )}
          </div>
        ))}
        <span className="min-w-2 flex-1" />
        {change ? (
          <SegGroup
            tabRole
            label={t("ui.how.to.show")}
            value={mode}
            onChange={setMode}
            items={[
              { k: "diff", icon: <Icon name="code" size={13} />, label: t("ui.diff") },
              { k: "file", icon: <Icon name="files" size={13} />, label: t("ui.file") },
            ]}
          />
        ) : (
          <span className="text-xs text-muted">{t("ui.no.changes")}</span>
        )}
        <button className={actionButtonClassName({ size: "sm" })} onClick={() => cite({ path: active })}>
          @ {t("ui.cite.in.chat")}
        </button>
        {!readOnly && (
          <button
            className={actionButtonClassName({ variant: "ghost", size: "sm" })}
            onClick={() => studio.openInEditor(pid, active)}
          >
            <Icon name="editor" size={13} />
            {t("ui.open.in.editor")}
          </button>
        )}
      </div>
      {showDiff ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <FileDiff key={change!.path} pid={pid} file={change!} theme={codeTheme} findings={[]} plan={false} />
        </div>
      ) : !file ? (
        <div className="p-4 text-[13px] text-muted">{t("ui.loading")}</div>
      ) : file.binary || file.tooLarge ? (
        <Empty fill icon="files" title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")} />
      ) : (
        <div
          className={codeViewerSelectableClassName()}
          role="region"
          aria-label={t("ui.contents.of", { path: file.path })}
        >
          {sel && !readOnly && (
            <div className="sticky top-2 z-[2] mb-2 ml-16 flex w-max gap-1.5 rounded-[10px] border border-[#2c3e5c] bg-[#131a33] p-1.5 shadow-[0_10px_30px_#00000080]">
              <button
                className={actionButtonClassName({ variant: "primary", size: "sm" })}
                onClick={() => {
                  cite({ path: file.path, ...sel }, true);
                  setSel(null);
                }}
              >
                {t(sel.from === sel.to ? "ui.ask.for.a.change.in.line" : "ui.ask.for.a.change.in.lines", sel)}
              </button>
              <button
                className={actionButtonClassName({ size: "sm" })}
                onClick={() => {
                  cite({ path: file.path, ...sel });
                  setSel(null);
                }}
              >
                {t("ui.cite.in.chat")}
              </button>
              <button
                className={actionButtonClassName({ variant: "ghost", size: "sm" })}
                aria-label={t("ui.clear.the.selection")}
                onClick={() => setSel(null)}
              >
                <Icon name="close" size={11} />
              </button>
            </div>
          )}
          {lines.map((html, i) => {
            const n = i + 1;
            const on = !!sel && n >= sel.from && n <= sel.to;
            return (
              <div className={codeLineClassName(on ? "sel" : "")} key={i}>
                {readOnly ? (
                  <span className={codeLineGutterClassName()}>{n}</span>
                ) : (
                  <button
                    className={codeLineGutterClassName()}
                    onClick={(e) => pick(n, e.shiftKey)}
                    aria-label={t("ui.select.line", { n })}
                  >
                    {n}
                  </button>
                )}
                <span dangerouslySetInnerHTML={{ __html: html || " " }} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const HOW_STEPS = [
  "ui.browse.the.files.on.the.left",
  "ui.ask.for.the.change.here.the",
  "ui.adjust.by.talking.until.it.s",
] as const;

export function HowItWorks({ onPick }: { onPick: (text: string) => void }) {
  const examples = [t("ui.rename.the.saldo.class.to.balance"), t("ui.extract.the.statement.validation.into.its")];
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 py-2">
      <b className="text-[15px] font-semibold">{t("ui.how.a.session.works")}</b>
      <div className="grid gap-3 sm:grid-cols-3">
        {HOW_STEPS.map((key, i) => (
          <div
            key={key}
            className="flex min-h-[120px] flex-col gap-2 rounded-2xl border border-line bg-panel p-3 text-left"
          >
            <span className="grid size-7 place-items-center rounded-lg border border-line-2 bg-raised text-xs font-semibold text-faint">
              {i + 1}
            </span>
            <span className="text-xs leading-snug text-text-2">{t(key)}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted">{t("ui.examples")}</span>
        {examples.map((e) => (
          <button
            key={e}
            type="button"
            className="rounded-xl border border-line-2 bg-panel-2 px-3 py-2.5 text-left text-xs text-text-2 hover:border-[#3a4468] hover:text-text"
            onClick={() => onPick(e)}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
