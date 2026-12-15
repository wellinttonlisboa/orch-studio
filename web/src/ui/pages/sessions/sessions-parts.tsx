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
import { usePrefs } from "../../prefs.ts";
import { highlightLines, languageFor } from "../../code.ts";
import { href, Link, navigate } from "../../router/index.ts";
import { ancestors, FileStatusChip, Node } from "../files/files-tree.tsx";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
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

/** Sessions-only: 36px from 1024px up; 44px touch targets from 768–1023 (and phone). */
export const sessionsFilterBoxClass = "!h-9 min-h-9 max-lg:!h-11 max-lg:min-h-11 [&_input]:!h-full [&_input]:!min-h-0";
export const sessionsSegGroupClass = "[&_button]:!h-8 max-lg:!h-11 max-lg:min-h-11 max-lg:[&_button]:!min-h-[38px]";
export function sessionsToolbarAction(variant: "default" | "ghost" = "default") {
  return cn(actionButtonClassName({ variant, size: "md" }), "h-9 min-h-9 shrink-0 max-lg:mobile-touch max-lg:min-h-11");
}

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
    <Banner
      icon="monitor"
      title={t("ui.files.mobile.commit_on_desktop.title")}
      role="status"
      data-testid="sessions-mobile-readonly-banner"
    >
      {t("ui.files.mobile.commit_on_desktop.text")}
    </Banner>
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
  className,
  fullWidth,
}: {
  pid: string;
  current: SessionSummary | null;
  list: SessionSummary[];
  className?: string;
  fullWidth?: boolean;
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
          className={cn(
            "inline-flex h-9 max-w-full min-h-9 items-center gap-2 rounded-[10px] border border-line-2 bg-panel-2 px-3 text-sm text-text max-lg:h-11 max-lg:min-h-11",
            fullWidth && "w-full",
            className,
          )}
        >
          <SessionStatusDot state={current ? sessionState(current) : "new"} />
          {current && <span className="shrink-0 whitespace-nowrap font-mono text-xs text-sky-300">{current.id}</span>}
          <b className="min-w-0 flex-1 truncate font-semibold">
            {current ? current.title || current.id : t("ui.new.session")}
          </b>
          <DsIcon name="chevdown" size={16} className="shrink-0" />
        </button>
      </MenuTrigger>
      <MenuContent align="start" className="min-w-[320px]">
        <MenuItem disabled={!!blocked} title={blocked ?? undefined} onSelect={() => go(href.sessions(pid, NEW))}>
          <DsIcon name={blocked ? "lock" : "plus"} size={16} />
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

export function SessionMetaLine({
  pid,
  summary,
  forCard,
}: {
  pid: string;
  summary: SessionSummary | null;
  forCard: boolean;
}) {
  return (
    <span className="hidden min-w-0 truncate text-xs text-muted lg:inline">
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
      {forCard && summary && (
        <>
          {" "}
          · {t("ui.adjusts.card.the.commit.happens.at", { card: summary.card })}{" "}
          <Link to={href.card(pid, summary.card, "implement")}>{t("ui.go.to.the.commit")}</Link>
        </>
      )}
    </span>
  );
}

export function SessionsHeader({
  pid,
  summary,
  list,
  session,
  onClose,
}: {
  pid: string;
  summary: SessionSummary | null;
  list: SessionSummary[];
  session: string | null;
  onClose: () => void;
}) {
  const blocked = useWorkBlock(pid);
  const forCard = !!summary?.card;
  return (
    <header
      className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line px-4"
      data-testid="sessions-header"
    >
      <SessionSwitcher pid={pid} current={summary} list={list} className="min-w-0 shrink" />
      <SessionMetaLine pid={pid} summary={summary} forCard={forCard} />
      <span className="min-w-0 flex-1" />
      {session && summary?.status === "open" && (
        <button
          type="button"
          className={cn(actionButtonClassName({ variant: "danger", size: "md" }), "h-9 min-h-9")}
          onClick={onClose}
          title={t("ui.the.conversation.is.kept.you.can")}
        >
          <DsIcon name="stop" size={16} />
          {t("ui.end.session")}
        </button>
      )}
      <Button
        variant="neutral"
        size={36}
        icon={blocked ? "lock" : "plus"}
        disabled={!!blocked}
        title={blocked ?? undefined}
        onClick={() => navigate(href.sessions(pid, NEW))}
      >
        {t("ui.new.session")}
      </Button>
    </header>
  );
}

export function SessionChatPaneHead() {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4 text-[13px] font-semibold text-text">
      <DsIcon name="chat" size={16} className="text-muted" />
      {t("ui.chat.with.the.agent")}
    </div>
  );
}

export function SessionMeta({
  summary,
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
      <span className="ml-auto" />
      {session && summary?.status === "open" && (
        <button
          type="button"
          className={cn(
            actionButtonClassName({ variant: "danger", size: "md" }),
            "h-9 min-h-9 max-lg:mobile-touch max-lg:min-h-11",
          )}
          onClick={onClose}
          title={t("ui.the.conversation.is.kept.you.can")}
        >
          <DsIcon name="stop" size={16} />
          {t("ui.end.session")}
        </button>
      )}
    </>
  );
}

export function ExplorerStatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2.5 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <FileStatusChip code="M" />
        {t("ui.modified")}
      </span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <FileStatusChip code="A" />
        {t("ui.added")}
      </span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="size-2 rounded-full bg-you" aria-hidden />
        {t("ui.sessions.legend.changed.folder")}
      </span>
    </div>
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
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <SearchInput
        className={cn(sessionsFilterBoxClass, "shrink-0")}
        value={filter}
        onChange={setFilter}
        placeholder={t("ui.filter.files.2")}
      />
      <div className="min-h-0 flex-1 overflow-auto">
        {!tree && <span className="p-1.5 text-xs text-muted">{t("ui.loading")}</span>}
        <div className="flex flex-col gap-0.5">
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
      </div>
      <ExplorerStatusLegend />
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
    return <Empty fill icon="file" title={t("ui.pick.a.file")} text={t("ui.open.any.file.on.the.left")} />;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-[42px] shrink-0 flex-wrap items-center gap-1 border-b border-line px-2 py-1">
        {tabs.map((tabPath) => (
          <div
            key={tabPath}
            className={cn(
              "flex h-9 shrink-0 items-center rounded-md text-faint",
              tabPath === active && "bg-[#131a33] text-text",
            )}
            title={tabPath}
          >
            <button
              type="button"
              className="flex h-9 items-center gap-1.5 border-0 bg-transparent px-3 text-xs text-inherit"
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
                className="mr-1 grid size-9 place-items-center rounded text-faint hover:bg-line-2 hover:text-text"
                aria-label={t("ui.close.4", { name: tabPath })}
                onClick={() => closeTab(tabPath)}
              >
                <DsIcon name="x" size={16} />
              </button>
            )}
          </div>
        ))}
        <span className="min-w-2 flex-1" />
        {change ? (
          <SegGroup
            tabRole
            className={sessionsSegGroupClass}
            label={t("ui.how.to.show")}
            value={mode}
            onChange={setMode}
            items={[
              { k: "diff", icon: <DsIcon name="code" size={16} />, label: t("ui.diff") },
              { k: "file", icon: <DsIcon name="file" size={16} />, label: t("ui.file") },
            ]}
          />
        ) : (
          <span className="text-xs text-muted">{t("ui.no.changes")}</span>
        )}
        <button type="button" className={sessionsToolbarAction()} onClick={() => cite({ path: active })}>
          @ {t("ui.cite.in.chat")}
        </button>
        {!readOnly && (
          <button
            type="button"
            className={sessionsToolbarAction("ghost")}
            onClick={() => studio.openInEditor(pid, active)}
          >
            <DsIcon name="code" size={16} />
            {t("ui.open.in.editor")}
          </button>
        )}
      </div>
      {showDiff ? (
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <FileDiff
            key={change!.path}
            pid={pid}
            file={change!}
            theme={codeTheme}
            findings={[]}
            plan={false}
            showOpenInEditor={false}
          />
        </div>
      ) : !file ? (
        <div className="p-4 text-[13px] text-muted">{t("ui.loading")}</div>
      ) : file.binary || file.tooLarge ? (
        <Empty fill icon="file" title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")} />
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
                <DsIcon name="x" size={16} />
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
  {
    n: 1,
    icon: "search" as const,
    titleKey: "ui.sessions.step.browse.title",
    bodyKey: "ui.sessions.step.browse.body",
  },
  { n: 2, icon: "chat" as const, titleKey: "ui.sessions.step.ask.title", bodyKey: "ui.sessions.step.ask.body" },
  {
    n: 3,
    icon: "commit" as const,
    titleKey: "ui.sessions.step.commit.title",
    bodyKey: "ui.sessions.step.commit.body",
  },
] as const;

export function HowItWorks({
  onPick,
  compact,
}: {
  onPick: (text: string) => void;
  /** Phone: stacked rows with icons instead of side-by-side cards. */
  compact?: boolean;
}) {
  const examples = [t("ui.rename.the.saldo.class.to.balance"), t("ui.extract.the.statement.validation.into.its")];
  return (
    <div className="@container flex w-full flex-col gap-5" data-testid="sessions-how-it-works">
      {!compact && (
        <div className="flex flex-col items-center gap-1 text-center">
          <DsIcon name="chat" size={24} className="mb-1 text-muted" />
          <h2 className="text-xl font-semibold text-text">{t("ui.sessions.empty.title")}</h2>
          <p className="text-[13px] text-muted">{t("ui.sessions.empty.subtitle")}</p>
        </div>
      )}
      <div>
        <b className="mb-2 block text-sm font-semibold text-text">{t("ui.how.a.session.works")}</b>
        <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-1 @[480px]:grid-cols-3")}>
          {HOW_STEPS.map((step) =>
            compact ? (
              <div key={step.n} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-text-2">
                  <DsIcon name={step.icon} size={20} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-text">
                    {step.n}. {t(step.titleKey)}
                  </div>
                  <p className="text-[13px] leading-5 text-muted">{t(step.bodyKey)}</p>
                </div>
              </div>
            ) : (
              <div
                key={step.n}
                className="flex flex-col gap-1.5 rounded-[10px] border border-line bg-panel p-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-text-2">
                    <DsIcon name={step.icon} size={20} />
                  </span>
                  <span className="text-sm font-semibold text-text">
                    {step.n}. {t(step.titleKey)}
                  </span>
                </div>
                <p className="text-[13px] leading-5 text-muted">{t(step.bodyKey)}</p>
              </div>
            ),
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-muted">{t("ui.examples")}</span>
        <div className={cn("grid gap-2", compact ? "grid-cols-1" : "grid-cols-1 @[520px]:grid-cols-2")}>
          {examples.map((e) => (
            <button
              key={e}
              type="button"
              className="min-h-9 rounded-[10px] border border-line-2 bg-panel-2 px-3 py-2 text-left text-[13px] leading-5 text-text-2 hover:border-line hover:text-text"
              onClick={() => onPick(e)}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
