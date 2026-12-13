import { useEffect, useMemo, useState } from "react";
import { money, t, when } from "../../i18n/index.ts";
import { SearchInput } from "../../components/search-input.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuTrigger } from "../../../shared/ui/ds/menu.tsx";
import { buildTree, type FileContent, type FileTree } from "../../../domain/project.ts";
import type { ChangedFile } from "../../../domain/change.ts";
import type { SessionSummary } from "../../../domain/session.ts";
import { refLabel, type ChatRef } from "../../components/chat.tsx";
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

export const NEW = "new";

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
        <div className="text-[13.5px] font-semibold text-text">{t("ui.files.mobile.commit_on_desktop.title")}</div>
        <div className="mt-0.5 text-[12.5px] leading-snug text-muted">
          {t("ui.files.mobile.commit_on_desktop.text")}
        </div>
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
        <button type="button" className="session-switch max-w-full">
          <span className={`session-dot ${current ? sessionState(current) : "new"}`} />
          {current && <span className="mono session-switch-id">{current.id}</span>}
          <b>{current ? current.title || current.id : t("ui.new.session")}</b>
          <Icon name="down" size={12} />
        </button>
      </MenuTrigger>
      <MenuContent align="start" className="session-menu min-w-[320px]">
        <MenuItem disabled={!!blocked} title={blocked ?? undefined} onSelect={() => go(href.sessions(pid, NEW))}>
          <Icon name={blocked ? "lock" : "plus"} size={13} />
          <b>{t("ui.new.session")}</b>
        </MenuItem>
        {list.length > 0 && <MenuLabel>{t("ui.recent")}</MenuLabel>}
        {list.map((s) => (
          <MenuItem
            key={s.id}
            className={s.id === current?.id ? "bg-raised" : ""}
            onSelect={() => go(href.sessions(pid, s.id))}
          >
            <span className={`session-dot ${sessionState(s)}`} />
            <span className="font-mono text-[11.5px] text-faint">{s.id}</span>
            <span className="min-w-0 flex-1 truncate">{s.title || s.id}</span>
            <span className="text-[11.5px] text-faint">{t(stateLabel[sessionState(s)]!)}</span>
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
    <aside className="session-rail" aria-label={t("ui.session")}>
      <div className="session-rail-head">
        <b>{t("ui.session")}</b>
        <button
          type="button"
          className="btn primary sm"
          disabled={!!blocked}
          title={blocked ?? undefined}
          onClick={() => navigate(href.sessions(pid, NEW))}
        >
          <Icon name={blocked ? "lock" : "plus"} size={13} />
          {t("ui.new.session")}
        </button>
      </div>
      {list.length > 0 && <div className="session-rail-label">{t("ui.recent")}</div>}
      <div className="session-rail-list">
        {list.map((s) => {
          const on = s.id === current?.id;
          return (
            <button
              key={s.id}
              type="button"
              className={`session-rail-item ${on ? "on" : ""}`}
              onClick={() => navigate(href.sessions(pid, s.id))}
            >
              <span className="min-w-0 flex-1 text-left">
                <span className="mono block text-[11.5px] text-faint">{s.id}</span>
                <span className="block truncate text-[13.5px] font-semibold">{s.title || s.id}</span>
                <span className="block text-[11.5px] text-faint">
                  {[s.createdBy && t("ui.opened.by", { who: s.createdBy }), when(s.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className={`session-dot shrink-0 ${sessionState(s)}`} />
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
      <span className="faint hidden text-[12.5px] sm:inline">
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
        <span className="faint hidden text-[12.5px] lg:inline">
          · {t("ui.adjusts.card.the.commit.happens.at", { card: summary.card })}{" "}
          <Link to={href.card(pid, summary.card, "implement")}>{t("ui.go.to.the.commit")}</Link>
        </span>
      )}
      <span className="spacer" />
      {session && summary?.status === "open" && (
        <button className="btn sm" onClick={onClose} title={t("ui.the.conversation.is.kept.you.can")}>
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
    <div className="session-tree">
      <SearchInput className="tree-filter" value={filter} onChange={setFilter} placeholder={t("ui.filter.files.2")} />
      {!tree && (
        <span className="faint" style={{ fontSize: 12.5, padding: 6 }}>
          {t("ui.loading")}
        </span>
      )}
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
    <div className="session-code-inner">
      <div className="code-tabs">
        {tabs.map((tabPath) => (
          <div key={tabPath} className={`code-tab ${tabPath === active ? "on" : ""}`} title={tabPath}>
            <button className="code-tab-name" onClick={() => setActive(tabPath)}>
              {tabPath.split("/").pop()}
              {(status[tabPath] || changes.some((c) => c.path === tabPath)) && (
                <span className="code-tab-dot" aria-label={t("ui.modified")} />
              )}
            </button>
            {!readOnly && (
              <button
                className="code-tab-close"
                aria-label={t("ui.close.4", { name: tabPath })}
                onClick={() => closeTab(tabPath)}
              >
                <Icon name="close" size={10} />
              </button>
            )}
          </div>
        ))}
        <span className="spacer" />
        {change ? (
          <Segmented
            tabs
            label={t("ui.how.to.show")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "diff", icon: "code", label: t("ui.diff") },
              { value: "file", icon: "files", label: t("ui.file") },
            ]}
          />
        ) : (
          <span className="faint" style={{ fontSize: 12 }}>
            {t("ui.no.changes")}
          </span>
        )}
        <button className="btn sm" onClick={() => cite({ path: active })}>
          @ {t("ui.cite.in.chat")}
        </button>
        {!readOnly && (
          <button className="btn ghost sm" onClick={() => studio.openInEditor(pid, active)}>
            <Icon name="editor" size={13} />
            {t("ui.open.in.editor")}
          </button>
        )}
      </div>
      {showDiff ? (
        <div className="session-diff">
          <FileDiff key={change!.path} pid={pid} file={change!} theme={codeTheme} findings={[]} plan={false} />
        </div>
      ) : !file ? (
        <div className="faint" style={{ padding: 18, fontSize: 13 }}>
          {t("ui.loading")}
        </div>
      ) : file.binary || file.tooLarge ? (
        <Empty fill icon="files" title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")} />
      ) : (
        <div className="code session-file" role="region" aria-label={t("ui.contents.of", { path: file.path })}>
          {sel && !readOnly && (
            <div className="code-ask">
              <button
                className="btn primary sm"
                onClick={() => {
                  cite({ path: file.path, ...sel }, true);
                  setSel(null);
                }}
              >
                {t(sel.from === sel.to ? "ui.ask.for.a.change.in.line" : "ui.ask.for.a.change.in.lines", sel)}
              </button>
              <button
                className="btn sm"
                onClick={() => {
                  cite({ path: file.path, ...sel });
                  setSel(null);
                }}
              >
                {t("ui.cite.in.chat")}
              </button>
              <button className="btn ghost sm" aria-label={t("ui.clear.the.selection")} onClick={() => setSel(null)}>
                <Icon name="close" size={11} />
              </button>
            </div>
          )}
          {lines.map((html, i) => {
            const n = i + 1;
            const on = !!sel && n >= sel.from && n <= sel.to;
            return (
              <div className={`code-line ${on ? "sel" : ""}`} key={i}>
                {readOnly ? (
                  <span className="n">{n}</span>
                ) : (
                  <button className="n" onClick={(e) => pick(n, e.shiftKey)} aria-label={t("ui.select.line", { n })}>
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

export function HowItWorks({ onPick }: { onPick: (text: string) => void }) {
  const examples = [t("ui.rename.the.saldo.class.to.balance"), t("ui.extract.the.statement.validation.into.its")];
  return (
    <div className="session-how">
      <b style={{ fontSize: 15 }}>{t("ui.how.a.session.works")}</b>
      <ol>
        <li>
          <span>1</span>
          {t("ui.browse.the.files.on.the.left")}
        </li>
        <li>
          <span>2</span>
          {t("ui.ask.for.the.change.here.the")}
        </li>
        <li>
          <span>3</span>
          {t("ui.adjust.by.talking.until.it.s")}
        </li>
      </ol>
      <div className="col" style={{ gap: 6 }}>
        <span className="faint" style={{ fontSize: 12 }}>
          {t("ui.examples")}
        </span>
        {examples.map((e) => (
          <button key={e} className="session-example" onClick={() => onPick(e)}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
