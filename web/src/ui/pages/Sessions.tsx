// Sessions: a chat with an agent for a direct change, without a card and without the flow of skills, still traced.
// Laid out like an IDE: the project's files and Git on the left, the code in the middle, the chat on the right.
// The developer browses any file (changed or not), cites files or lines in the chat, reads the diff and commits from
// the same Git panel as the file explorer; the message starts with #SESSION-n so the commit is traced.
import { money, t, when } from "../i18n/index.ts";
import { SearchInput } from "../components/search-input.tsx";
import { Segmented } from "../components/segmented.tsx";
import { useEffect, useMemo, useState } from "react";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuTrigger } from "../../shared/ui/ds/menu.tsx";
import { buildTree, type FileContent, type FileTree, type Project } from "../../domain/project.ts";
import type { ChangedFile } from "../../domain/change.ts";
import { pendingCount, type GitStatus } from "../../domain/git.ts";
import type { SessionSummary } from "../../domain/session.ts";
import { ChatPanel, refLabel, type ChatRef } from "../components/chat.tsx";
import { Empty } from "../components/common.tsx";
import { FileDiff } from "../components/diff.tsx";
import { GitPanel, GitViewer } from "../components/git.tsx";
import { RefsProvider } from "../components/blocks.tsx";
import { useStudio } from "../context.tsx";
import { useWorkBlock } from "../components/new-menu.tsx";
import { Icon } from "../icons.tsx";
import { usePrefs } from "../prefs.ts";
import { highlightLines, languageFor } from "../code.ts";
import { href, Link, navigate } from "../router/index.ts";
import { ancestors, Node } from "./Files.tsx";

const NEW = "new";

export function SessionsPage({ project, session }: { project: Project; session: string | null }) {
  const studio = useStudio();
  const pid = project.id;
  const [list, setList] = useState<SessionSummary[] | null>(null);
  const [stamp, setStamp] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const all = await studio.api.sessions(pid);
        if (!alive) return;
        setList(all);
        timer = setTimeout(load, all.some((s) => s.running) ? 2000 : 8000);
      } catch {
        if (alive) timer = setTimeout(load, 5000);
      }
    };
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [pid, studio, stamp]);

  // no session chosen: the last open one, else a new one
  useEffect(() => {
    if (session || !list) return;
    const open = list.find((s) => s.status === "open");
    navigate(href.sessions(pid, open?.id ?? NEW), true);
  }, [session, list, pid]);

  const current = session && session !== NEW ? session : null;
  const summary = list?.find((s) => s.id === current) ?? null;

  return (
    <RefsProvider pid={pid} card={summary?.card ?? ""} adrs={{}}>
      <Workspace
        project={project}
        session={current}
        summary={summary}
        list={list ?? []}
        onOpened={(id) => {
          setStamp((n) => n + 1);
          navigate(href.sessions(pid, id), true);
        }}
        onChanged={() => setStamp((n) => n + 1)}
      />
    </RefsProvider>
  );
}

function Workspace({
  project,
  session,
  summary,
  list,
  onOpened,
  onChanged,
}: {
  project: Project;
  session: string | null;
  summary: SessionSummary | null;
  list: SessionSummary[];
  onOpened: (id: string) => void;
  onChanged: () => void;
}) {
  const studio = useStudio();
  const pid = project.id;
  const [side, setSide] = useState<"files" | "git">(session ? "git" : "files");
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [tree, setTree] = useState<FileTree | null>(null);
  const [changes, setChanges] = useState<ChangedFile[]>([]);
  const [tabs, setTabs] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [commit, setCommit] = useState<string | null>(null);
  const [refs, setRefs] = useState<ChatRef[]>([]);
  const [draft, setDraft] = useState<{ text: string; n: number } | undefined>();

  const reload = () => {
    studio.api
      .git(pid)
      .then(setStatus)
      .catch(() => setStatus(null));
    studio.api
      .tree(pid)
      .then(setTree)
      .catch(() => setTree(null));
    studio.api
      .worktree(pid)
      .then((w) => setChanges(w.files))
      .catch(() => setChanges([]));
  };
  useEffect(reload, [pid, studio]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (path: string) => {
    setCommit(null);
    setTabs((t) => (t.includes(path) ? t : [...t, path]));
    setActive(path);
  };
  const closeTab = (path: string) => {
    setTabs((t) => {
      const next = t.filter((p) => p !== path);
      if (active === path) setActive(next[next.length - 1] ?? null);
      return next;
    });
  };
  const cite = (ref: ChatRef, ask?: boolean) => {
    setRefs((r) => (r.some((x) => x.path === ref.path && x.from === ref.from && x.to === ref.to) ? r : [...r, ref]));
    setDraft((d) => ({
      text: ask
        ? t("ui.in.lines.of", {
            from: ref.from ?? 1,
            to: ref.to ?? ref.from ?? 1,
            name: refLabel({ path: ref.path }),
          })
        : "",
      n: (d?.n ?? 0) + 1,
    }));
  };
  const close = async () => {
    if (!session) return;
    await studio.api.sessionAction(pid, session, "close");
    onChanged();
  };

  const forCard = !!summary?.card;
  const seed = session && !forCard ? `#${session}: ${summary?.title ?? ""}` : undefined;
  const changed = pendingCount(status);

  return (
    <div className="session-ide">
      <header className="session-bar">
        <SessionSwitcher pid={pid} current={summary} list={list} />
        <span className="faint" style={{ fontSize: 12.5 }}>
          {summary
            ? [
                summary.createdBy && t("ui.opened.by", { who: summary.createdBy }),
                when(summary.createdAt),
                summary.cost > 0 ? money(summary.cost) : "",
                summary.commits.length
                  ? t(summary.commits.length === 1 ? "1 commit" : "{n} commits", { n: summary.commits.length })
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : t("ui.starts.with.the.first.message")}
        </span>
        {forCard && (
          <span className="faint" style={{ fontSize: 12.5 }}>
            · {t("ui.adjusts.card.the.commit.happens.at", { card: summary!.card })}{" "}
            <Link to={href.card(pid, summary!.card, "implement")}>{t("ui.go.to.the.commit")}</Link>
          </span>
        )}
        <span className="spacer" />
        {session && summary?.status === "open" && (
          <button
            className="btn sm"
            onClick={() => void close()}
            title={t("ui.the.conversation.is.kept.you.can")}
          >
            {t("ui.end.session")}
          </button>
        )}
      </header>

      <div className="session-cols">
        <aside className="session-side" aria-label={t("ui.files.and.git")}>
          <Segmented
            tabs
            className="aside-tabs"
            label={t("ui.files.and.git")}
            value={side}
            onChange={setSide}
            options={[
              { value: "files", icon: "nav-files", label: t("ui.files") },
              {
                value: "git",
                icon: "branch",
                label: t("ui.git"),
                after: changed > 0 ? <span className="git-count">{changed}</span> : null,
              },
            ]}
          />
          {side === "files" ? (
            <ProjectFiles tree={tree} selected={active} onPick={open} />
          ) : (
            <GitPanel
              pid={pid}
              status={status}
              reload={(next) => {
                if (next) setStatus(next);
                reload();
                onChanged();
              }}
              selected={{ change: commit ? null : active, commit }}
              seedMessage={seed}
              session={session ?? undefined}
              onOpenChange={open}
              onOpenCommit={(sha) => setCommit(sha)}
            />
          )}
        </aside>

        <section className="session-code" aria-label={t("ui.code")}>
          {commit ? (
            <div style={{ padding: 18, overflow: "auto", height: "100%" }}>
              <GitViewer pid={pid} at={{ change: null, commit }} status={status} />
            </div>
          ) : (
            <CodeArea
              pid={pid}
              tabs={tabs}
              active={active}
              setActive={setActive}
              closeTab={closeTab}
              changes={changes}
              status={tree?.status ?? {}}
              cite={cite}
            />
          )}
        </section>

        <section className="session-chat" aria-label={t("ui.chat.with.the.agent.2")}>
          <ChatPanel
            pid={pid}
            root={project.path}
            session={session}
            hideHead
            refs={refs}
            onRefsChange={setRefs}
            draft={draft}
            placeholder={
              session
                ? t("ui.ask.for.a.change.cite.files")
                : t("ui.what.should.change.sends")
            }
            empty={<HowItWorks onPick={(text) => setDraft((d) => ({ text, n: (d?.n ?? 0) + 1 }))} />}
            onOpened={onOpened}
            onTurn={() => {
              reload();
              onChanged();
            }}
          />
        </section>
      </div>
    </div>
  );
}

function SessionSwitcher({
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
  const state = (s: SessionSummary) =>
    s.running ? "running" : s.status === "closed" ? "closed" : s.commits.length ? "committed" : "open";
  const label: Record<string, string> = {
    running: "trabalhando",
    open: "aberta",
    committed: "commitada",
    closed: "encerrada",
  };
  return (
    <MenuRoot open={open} onOpenChange={setOpen}>
      <MenuTrigger asChild>
        <button type="button" className="session-switch">
          <span className={`session-dot ${current ? state(current) : "new"}`} />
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
            <span className={`session-dot ${state(s)}`} />
            <span className="font-mono text-[11.5px] text-faint">{s.id}</span>
            <span className="min-w-0 flex-1 truncate">{s.title || s.id}</span>
            <span className="text-[11.5px] text-faint">{t(label[state(s)]!)}</span>
          </MenuItem>
        ))}
      </MenuContent>
    </MenuRoot>
  );
}

function ProjectFiles({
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

function CodeArea({
  pid,
  tabs,
  active,
  setActive,
  closeTab,
  changes,
  status,
  cite,
}: {
  pid: string;
  tabs: string[];
  active: string | null;
  setActive: (p: string) => void;
  closeTab: (p: string) => void;
  changes: ChangedFile[];
  status: Record<string, string>;
  cite: (ref: ChatRef, ask?: boolean) => void;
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
    return (
      <Empty
        fill
        icon="files"
        title={t("ui.pick.a.file")}
        text={t(
          "ui.open.any.file.on.the.left",
        )}
      />
    );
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
            <button
              className="code-tab-close"
              aria-label={t("ui.close.4", { name: tabPath })}
              onClick={() => closeTab(tabPath)}
            >
              <Icon name="close" size={10} />
            </button>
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
        <button className="btn ghost sm" onClick={() => studio.openInEditor(pid, active)}>
          <Icon name="editor" size={13} />
          {t("ui.open.in.editor")}
        </button>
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
        <Empty
          fill
          icon="files"
          title={file.binary ? t("ui.binary.file") : t("ui.file.too.large.to.show.here")}
        />
      ) : (
        <div className="code session-file" role="region" aria-label={t("ui.contents.of", { path: file.path })}>
          {sel && (
            <div className="code-ask">
              <button
                className="btn primary sm"
                onClick={() => {
                  cite({ path: file.path, ...sel }, true);
                  setSel(null);
                }}
              >
                {t(
                  sel.from === sel.to ? "Pedir mudança na linha {from}" : "Pedir mudança nas linhas {from}–{to}",
                  sel,
                )}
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
                <button
                  className="n"
                  onClick={(e) => pick(n, e.shiftKey)}
                  aria-label={t("ui.select.line", { n })}
                >
                  {n}
                </button>
                <span dangerouslySetInnerHTML={{ __html: html || " " }} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HowItWorks({ onPick }: { onPick: (text: string) => void }) {
  const examples = [
    t("ui.rename.the.saldo.class.to.balance"),
    t("ui.extract.the.statement.validation.into.its"),
  ];
  return (
    <div className="session-how">
      <b style={{ fontSize: 15 }}>{t("ui.how.a.session.works")}</b>
      <ol>
        <li>
          <span>1</span>
          {t(
            "ui.browse.the.files.on.the.left",
          )}
        </li>
        <li>
          <span>2</span>
          {t("ui.ask.for.the.change.here.the")}
        </li>
        <li>
          <span>3</span>
          {t(
            "ui.adjust.by.talking.until.it.s",
          )}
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
