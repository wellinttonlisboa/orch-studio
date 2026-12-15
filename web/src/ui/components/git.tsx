// Source control in the file explorer, like VS Code: branch, staged and unstaged changes, new files, the history and
// the developer's own actions (stage, unstage, discard, commit). The diff of a change or of a commit opens on the right.
import { t } from "../i18n/index.ts";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ago, citedIn, type GitCommit, type GitFile, type GitStatus } from "../../domain/git.ts";
import { byFolder, type ChangedFile } from "../../domain/change.ts";
import { useStudio } from "../context.tsx";
import { usePrefs } from "../prefs.ts";
import { href, navigate } from "../router/index.ts";
import { Empty } from "./common.tsx";
import { FileDiff, FileList } from "./diff.tsx";
import { cn } from "../../shared/lib/cn.ts";
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from "../../shared/ui/ds/menu.tsx";
import { SplitButton } from "../../shared/ui/ds/split-button.tsx";
import {
  gitActionsClassName,
  gitBranchNameClassName,
  gitBranchRowClassName,
  gitChangeCodeClassName,
  gitCommitFormClassName,
  gitCommitMetaClassName,
  gitCommitRowClassName,
  gitCommitSubjectClassName,
  gitCountClassName,
  gitDirRowClassName,
  gitFileIconClassName,
  gitFileNameClassName,
  gitFolderClassName,
  gitGroupClassName,
  gitGroupHeadClassName,
  gitGroupToggleClassName,
  gitIconButtonClassName,
  gitMessageTextareaClassName,
  gitMessageWrapClassName,
  gitPanelClassName,
  gitRefClassName,
  gitRowClassName,
  gitRowOpenButtonClassName,
  gitSparkleButtonClassName,
  gitToolsClassName,
  gitViewerHeadClassName,
} from "../../shared/ui/ds/git-panel.tsx";
import { inputClassName } from "../../shared/ui/ds/input.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { Dialog, DialogFooter } from "../../shared/ui/ds/dialog.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

const CODE_LABEL: Record<string, string> = {
  M: "ui.modified.2",
  A: "ui.added",
  D: "ui.deleted.2",
  R: "ui.renamed",
  U: "ui.new.2",
  C: "ui.copied",
};
const since = (iso: string) => {
  const a = ago(iso);
  if (!a) return "";
  return a.unit === "now" ? t("ui.now") : t(a.unit === "min" ? "ui.min" : a.unit === "h" ? "ui.h" : "ui.d", { n: a.n });
};

export function GitPanel({
  pid,
  status,
  reload,
  selected,
  onOpenChange,
  onOpenCommit,
  seedMessage,
  session,
  showLog = true,
}: {
  pid: string;
  status: GitStatus | null;
  reload: (next?: GitStatus) => void;
  selected: { change: string | null; commit: string | null };
  onOpenChange?: (path: string) => void; // where a change opens (default: the Files page)
  onOpenCommit?: (sha: string) => void;
  seedMessage?: string; // the message the box starts with (a session's #SESSION-n: …)
  session?: string; // the session this panel commits for: the ✨ message cites it
  showLog?: boolean;
}) {
  const studio = useStudio();
  const [message, setMessage] = useState(seedMessage ?? "");
  useEffect(() => {
    if (seedMessage !== undefined) setMessage(seedMessage);
  }, [seedMessage]);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"list" | "tree">(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "tree" ? "tree" : "list";
    } catch {
      return "list";
    }
  });
  const [menu, setMenu] = useState<"more" | null>(null);
  const [discardAsk, setDiscardAsk] = useState<string[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as globalThis.Node)) setMenu(null);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [menu]);
  if (!status)
    return (
      <span className="text-faint" style={{ padding: 12, fontSize: 12.5 }}>
        {t("ui.loading")}
      </span>
    );

  const act = async (
    action: "stage" | "unstage" | "discard" | "commit" | "push",
    body: Record<string, unknown>,
    done?: string,
  ) => {
    setBusy(true);
    setMenu(null);
    try {
      const next = await studio.api.gitAction(pid, action, body);
      reload(next);
      if (done) studio.toast("ok", done, undefined, { sha: next.committed ?? "", branch: status.branch });
      return true;
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const changes = [
    ...status.changed,
    ...status.untracked.filter((u) => !status.changed.some((c) => c.path === u.path)),
  ];
  const nothingStaged = !status.staged.length;
  const anything = status.staged.length + changes.length > 0;
  const commit = async (how: { all?: boolean; amend?: boolean; push?: boolean } = {}) => {
    if (!message.trim() || busy || (!anything && !how.amend)) return;
    const all = how.all ?? nothingStaged;
    const done = how.push ? "ui.commit.done.and.pushed" : how.amend ? "ui.commit.amended" : "ui.commit.done";
    if (await act("commit", { message, all, amend: !!how.amend, push: !!how.push }, done))
      setMessage(seedMessage ?? "");
  };
  const write = async () => {
    setWriting(true);
    try {
      const out = await studio.api.gitMessage(pid, session);
      if (out.message) setMessage(out.message);
      else studio.toast("info", "ui.nothing.to.commit.yet");
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  };
  const discard = (paths: string[]) => setDiscardAsk(paths);
  const discardMessage =
    discardAsk &&
    (discardAsk.length === 1
      ? t("ui.discard.the.changes.in.this.can", { path: discardAsk[0]! })
      : t("ui.discard.the.changes.in.files.this", { n: discardAsk.length }));
  const toggle = (key: string) =>
    setClosed((c) => {
      const n = new Set(c);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  const open = (path: string) => (onOpenChange ? onOpenChange(path) : navigate(href.git(pid, { change: path }), true));
  const switchView = () => {
    const next = view === "list" ? "tree" : "list";
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* fine */
    }
  };
  const files = (list: GitFile[], row: (f: GitFile) => ReactNode) =>
    view === "list"
      ? list.map(row)
      : byDir(list).map(([dir, items]) => (
          <div key={dir || "."}>
            {dir && (
              <div className={gitDirRowClassName()}>
                <DsIcon name="folder" size={16} />
                {dir}
              </div>
            )}
            {items.map(row)}
          </div>
        ));

  return (
    <>
      <div className={gitPanelClassName()} ref={box}>
        <div className={gitBranchRowClassName()}>
          <DsIcon name="branch" size={16} />
          <span
            className={cn("font-mono", gitBranchNameClassName())}
            title={status.upstream || t("ui.no.remote.branch")}
          >
            {status.branch}
          </span>
          {status.upstream && (
            <span
              className="text-faint font-mono text-xs"
              title={t("ui.to.push.to.pull.from", {
                a: status.ahead,
                b: status.behind,
                up: status.upstream,
              })}
            >
              ↑{status.ahead} ↓{status.behind}
            </span>
          )}
          <span className={gitToolsClassName()}>
            <IconAction
              icon={view === "list" ? "tree" : "list"}
              label={view === "list" ? t("ui.view.as.tree") : t("ui.view.as.list")}
              onClick={switchView}
            />
            <IconAction icon="check" label={t("ui.commit")} onClick={() => void commit()} />
            <IconAction icon="refresh" label={t("ui.refresh")} onClick={() => reload()} />
            <MenuRoot open={menu === "more"} onOpenChange={(o) => setMenu(o ? "more" : null)}>
              <MenuTrigger asChild>
                <span>
                  <IconAction icon="more" label={t("ui.more.actions")} onClick={() => undefined} />
                </span>
              </MenuTrigger>
              <MenuContent align="end" className="min-w-[240px]">
                <MenuItem disabled={!changes.length} onSelect={() => void act("stage", { all: true })}>
                  <DsIcon name="plus" size={16} />
                  {t("ui.stage.all")}
                </MenuItem>
                <MenuItem disabled={nothingStaged} onSelect={() => void act("unstage", { all: true })}>
                  <DsIcon name="minus" size={16} />
                  {t("ui.unstage.all")}
                </MenuItem>
                <MenuItem danger disabled={!changes.length} onSelect={() => discard(changes.map((f) => f.path))}>
                  <DsIcon name="undo" size={16} />
                  {t("ui.discard.all.changes")}
                </MenuItem>
                <MenuSeparator />
                <MenuItem onSelect={() => void act("push", {}, "ui.pushed")}>
                  <DsIcon name="push" size={16} />
                  {t("ui.push")}
                </MenuItem>
              </MenuContent>
            </MenuRoot>
          </span>
        </div>

        <form
          className={gitCommitFormClassName()}
          onSubmit={(e) => {
            e.preventDefault();
            void commit();
          }}
        >
          <div className={gitMessageWrapClassName()}>
            <textarea
              className={inputClassName(gitMessageTextareaClassName(), { textarea: true })}
              rows={2}
              value={message}
              placeholder={t("ui.message.commits.on", { branch: status.branch })}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void commit();
                }
              }}
            />
            <button
              type="button"
              className={gitSparkleButtonClassName()}
              onClick={() => void write()}
              disabled={writing || !anything}
              aria-label={t("ui.write.the.commit.message")}
              data-hint={t("ui.write.the.commit.message")}
              data-hint-sub={t("ui.write.the.message.in.the.flow")}
            >
              <DsIcon
                name={writing ? "spinner" : "sparkle"}
                size={16}
                className={writing ? "animate-spin" : undefined}
              />
            </button>
          </div>
          <SplitButton
            block
            submit
            icon="check"
            disabled={busy || !message.trim() || !anything}
            label={nothingStaged && anything ? t("ui.commit.all") : t("ui.commit")}
            hint={nothingStaged && anything ? t("ui.commit.all") : t("ui.commit.what.is.staged")}
            menuLabel={t("ui.other.ways.to.commit")}
            menuWidth={280}
          >
            <MenuItem disabled={!message.trim() || nothingStaged} onSelect={() => void commit({ all: false })}>
              {t("ui.commit.what.is.staged")}
            </MenuItem>
            <MenuItem disabled={!message.trim() || !anything} onSelect={() => void commit({ all: true })}>
              {t("ui.commit.all")}
            </MenuItem>
            <MenuItem disabled={!message.trim()} onSelect={() => void commit({ amend: true, all: false })}>
              {t("ui.commit.amend")}
            </MenuItem>
            <MenuSeparator />
            <MenuItem disabled={!message.trim() || !anything} onSelect={() => void commit({ push: true })}>
              {t("ui.commit.and.push")}
            </MenuItem>
          </SplitButton>
        </form>

        <Group
          title={t("ui.staged")}
          count={status.staged.length}
          closed={closed.has("staged")}
          onToggle={() => toggle("staged")}
          actions={
            status.staged.length > 0 && (
              <IconAction icon="minus" label={t("ui.unstage.all")} onClick={() => void act("unstage", { all: true })} />
            )
          }
        >
          {files(status.staged, (f) => (
            <Row
              key={f.path}
              file={f}
              on={selected.change === f.path}
              onOpen={() => open(f.path)}
              tree={view === "tree"}
            >
              <IconAction
                icon="minus"
                label={t("ui.unstage")}
                onClick={() => void act("unstage", { paths: [f.path] })}
              />
            </Row>
          ))}
        </Group>
        <Group
          title={t("ui.changes.3")}
          count={changes.length}
          closed={closed.has("changed")}
          onToggle={() => toggle("changed")}
          actions={
            changes.length > 0 && (
              <>
                <IconAction
                  icon="undo"
                  label={t("ui.discard.all")}
                  onClick={() => discard(changes.map((f) => f.path))}
                />
                <IconAction
                  icon="plus"
                  label={t("ui.stage.all")}
                  onClick={() => void act("stage", { paths: changes.map((f) => f.path) })}
                />
              </>
            )
          }
        >
          {files(changes, (f) => (
            <Row
              key={f.path}
              file={f}
              on={selected.change === f.path}
              onOpen={() => open(f.path)}
              tree={view === "tree"}
            >
              <IconAction
                icon={f.code === "U" ? "trash" : "undo"}
                label={f.code === "U" ? t("ui.delete") : t("ui.discard")}
                onClick={() => discard([f.path])}
              />
              <IconAction icon="plus" label={t("ui.stage")} onClick={() => void act("stage", { paths: [f.path] })} />
            </Row>
          ))}
        </Group>

        {showLog && (
          <Group
            title={t("ui.commits")}
            count={status.log.length}
            closed={onOpenCommit ? !closed.has("log") : closed.has("log")}
            onToggle={() => toggle("log")}
          >
            {status.log.map((c) => (
              <CommitRow
                key={c.sha}
                c={c}
                on={selected.commit === c.sha}
                onOpen={() => (onOpenCommit ? onOpenCommit(c.sha) : navigate(href.git(pid, { commit: c.sha }), true))}
              />
            ))}
          </Group>
        )}
      </div>
      {discardAsk && discardMessage && (
        <Dialog
          title={t("ui.discard")}
          icon={<DsIcon name="undo" size={20} />}
          onClose={() => setDiscardAsk(null)}
          footer={
            <DialogFooter>
              <Button type="button" variant="neutral" size={36} onClick={() => setDiscardAsk(null)}>
                {t("ui.cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size={36}
                icon="trash"
                disabled={busy}
                onClick={() => {
                  const paths = discardAsk;
                  setDiscardAsk(null);
                  void act("discard", { paths });
                }}
              >
                {t("ui.discard")}
              </Button>
            </DialogFooter>
          }
        >
          <p className="m-0 text-[13.5px] leading-relaxed text-muted">{discardMessage}</p>
        </Dialog>
      )}
    </>
  );
}

const VIEW_KEY = "orch-studio-git-view";

function byDir(files: GitFile[]): [string, GitFile[]][] {
  const groups = new Map<string, GitFile[]>();
  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    groups.set(dir, [...(groups.get(dir) ?? []), f]);
  }
  return [...groups.entries()];
}

/** A colour per kind of file, like the icons of an editor's source control list. */
function fileTone(path: string): string {
  const name = path.split("/").pop()!.toLowerCase();
  const ext = name.includes(".") ? name.split(".").pop()! : "";
  if (name.startsWith(".git")) return "t-git";
  return (
    (
      {
        java: "t-java",
        kt: "t-java",
        ts: "t-ts",
        tsx: "t-ts",
        js: "t-js",
        jsx: "t-js",
        py: "t-py",
        md: "t-md",
        json: "t-json",
        yml: "t-yml",
        yaml: "t-yml",
        xml: "t-xml",
        html: "t-xml",
        css: "t-css",
        sql: "t-sql",
        sh: "t-sh",
        swift: "t-swift",
      } as Record<string, string>
    )[ext] ?? "t-any"
  );
}

function Group({
  title,
  count,
  closed,
  onToggle,
  actions,
  children,
}: {
  title: string;
  count: number;
  closed: boolean;
  onToggle: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={gitGroupClassName()}>
      <div className={gitGroupHeadClassName()}>
        <button className={gitGroupToggleClassName()} onClick={onToggle} aria-expanded={!closed}>
          <DsIcon name={closed ? "chev" : "chevdown"} size={16} />
          <span>{title}</span>
          <span className={gitCountClassName()}>{count}</span>
        </button>
        <span className={gitActionsClassName()}>{actions}</span>
      </div>
      {!closed && children}
    </section>
  );
}

function Row({
  file,
  on,
  onOpen,
  children,
  tree,
}: {
  file: GitFile;
  on: boolean;
  onOpen: () => void;
  children: ReactNode;
  tree?: boolean;
}) {
  const name = file.path.split("/").pop() ?? file.path;
  const folder = file.path.slice(0, file.path.length - name.length).replace(/\/$/, "");
  return (
    <div className={gitRowClassName({ selected: on, nested: tree })}>
      <button className={gitRowOpenButtonClassName(on)} onClick={onOpen} title={file.path}>
        <span className={gitFileIconClassName(fileTone(file.path))} aria-hidden="true">
          <DsIcon name="file" size={16} />
        </span>
        <span className={gitFileNameClassName()}>{name}</span>
        {folder && !tree && <span className={gitFolderClassName()}>{folder}</span>}
      </button>
      <span className={gitActionsClassName(on)}>{children}</span>
      <span className={gitChangeCodeClassName(file.code)} title={t(CODE_LABEL[file.code] ?? file.code)}>
        {file.code}
      </span>
    </div>
  );
}

function IconAction({ icon, label, onClick }: { icon: DsIconName; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={gitIconButtonClassName()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      data-hint={label}
    >
      <DsIcon name={icon} size={16} />
    </button>
  );
}

function CommitRow({ c, on, onOpen }: { c: GitCommit; on: boolean; onOpen: () => void }) {
  const cited = citedIn(c.subject);
  return (
    <button className={gitCommitRowClassName(on)} onClick={onOpen} title={`${c.short} · ${c.author}`}>
      <span className={gitCommitSubjectClassName()}>{c.subject}</span>
      <span className={gitCommitMetaClassName()}>
        <span className="font-mono">{c.short}</span>
        {cited.card && <span className={gitRefClassName(true)}>#{cited.card}</span>}
        {c.refs.slice(0, 2).map((r) => (
          <span key={r} className={gitRefClassName()}>
            {r.replace("HEAD -> ", "")}
          </span>
        ))}
        <span className="ml-auto">
          {c.author.split(" ")[0]} · {since(c.date)}
        </span>
      </span>
    </button>
  );
}

/** The right side when the Git panel is open: the diff of a change, or the files of a commit. */
export function GitViewer({
  pid,
  at,
  status,
}: {
  pid: string;
  at: { change: string | null; commit: string | null };
  status: GitStatus | null;
}) {
  const studio = useStudio();
  const { codeTheme } = usePrefs();
  const [files, setFiles] = useState<ChangedFile[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const key = `${at.commit ?? ""}|${at.change ?? ""}|${status?.staged.length}|${status?.changed.length}|${status?.untracked.length}|${status?.head?.sha}`;

  useEffect(() => {
    setFiles(null);
    const load = at.commit ? studio.api.gitCommit(pid, at.commit) : studio.api.worktree(pid);
    load.then((r) => setFiles(r.files)).catch(() => setFiles([]));
  }, [pid, studio, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = at.commit ? status?.log.find((c) => c.sha === at.commit) : null;
  const ordered = useMemo(() => byFolder(files ?? []).flatMap((g) => g.files), [files]);
  const selected = at.commit
    ? (ordered.find((f) => f.path === picked) ?? ordered[0])
    : ordered.find((f) => f.path === at.change);

  if (!at.commit && !at.change) {
    return (
      <Empty fill icon="branch" title={t("ui.pick.a.change.or.a.commit")} text={t("ui.the.diff.shows.here.like.vs")} />
    );
  }
  if (files === null)
    return (
      <div className="text-faint" style={{ padding: 18, fontSize: 13 }}>
        {t("ui.loading.the.diff")}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      {commit && (
        <div className={gitViewerHeadClassName()}>
          <DsIcon name="commit" size={16} />
          <div className="flex flex-col gap-2.5" style={{ gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 14 }}>{commit.subject}</b>
            <span className="text-faint" style={{ fontSize: 12 }}>
              <span className="font-mono">{commit.short}</span> · {commit.author} ·{" "}
              {new Date(commit.date).toLocaleString()}
            </span>
          </div>
        </div>
      )}
      {at.commit ? (
        ordered.length ? (
          <div className="code-review">
            <FileList files={ordered} selected={selected?.path ?? ""} onPick={setPicked} />
            {selected && (
              <FileDiff key={selected.path} pid={pid} file={selected} theme={codeTheme} findings={[]} plan={false} />
            )}
          </div>
        ) : (
          <Empty icon="commit" title={t("ui.this.commit.changes.no.text.files")} />
        )
      ) : selected ? (
        <FileDiff key={selected.path} pid={pid} file={selected} theme={codeTheme} findings={[]} plan={false} />
      ) : (
        <Empty icon="file" title={t("ui.no.diff.to.show")} text={t("ui.the.file.has.no.text.change")} />
      )}
    </div>
  );
}
