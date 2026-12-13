// Source control in the file explorer, like VS Code: branch, staged and unstaged changes, new files, the history and
// the developer's own actions (stage, unstage, discard, commit). The diff of a change or of a commit opens on the right.
import { t as tr } from "../i18n/index.ts";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ago, citedIn, type GitCommit, type GitFile, type GitStatus } from "../../domain/git.ts";
import { byFolder, type ChangedFile } from "../../domain/change.ts";
import { useStudio } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { usePrefs } from "../prefs.ts";
import { href, navigate } from "../router/index.ts";
import { Empty } from "./common.tsx";
import { FileDiff, FileList } from "./diff.tsx";
import { SplitButton } from "./split-button.tsx";

const CODE_LABEL: Record<string, string> = {
  M: "modificado",
  A: "adicionado",
  D: "apagado",
  R: "renomeado",
  U: "novo",
  C: "copiado",
};
const since = (iso: string) => {
  const a = ago(iso);
  if (!a) return "";
  return a.unit === "now"
    ? tr("agora")
    : tr(a.unit === "min" ? "{n} min" : a.unit === "h" ? "{n} h" : "{n} d", { n: a.n });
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
      <span className="faint" style={{ padding: 12, fontSize: 12.5 }}>
        {tr("Carregando…")}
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
    const done = how.push ? "Commit {sha} feito e enviado" : how.amend ? "Commit {sha} refeito" : "Commit {sha} feito";
    if (await act("commit", { message, all, amend: !!how.amend, push: !!how.push }, done))
      setMessage(seedMessage ?? "");
  };
  const write = async () => {
    setWriting(true);
    try {
      const out = await studio.api.gitMessage(pid, session);
      if (out.message) setMessage(out.message);
      else studio.toast("info", "Nada para commitar ainda");
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  };
  const discard = (paths: string[]) => {
    const text =
      paths.length === 1
        ? tr("Descartar as mudanças de {path}? Não dá para desfazer.", { path: paths[0]! })
        : tr("Descartar as mudanças de {n} arquivos? Não dá para desfazer.", { n: paths.length });
    if (window.confirm(text)) void act("discard", { paths });
  };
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
              <div className="git-dir">
                <Icon name="folder" size={12} />
                {dir}
              </div>
            )}
            {items.map(row)}
          </div>
        ));

  return (
    <div className="git" ref={box}>
      <div className="git-branch">
        <Icon name="branch" size={13} />
        <span className="mono git-branch-name" title={status.upstream || tr("sem branch remota")}>
          {status.branch}
        </span>
        {status.upstream && (
          <span
            className="faint mono"
            style={{ fontSize: 11 }}
            title={tr("{a} para enviar, {b} para receber de {up}", {
              a: status.ahead,
              b: status.behind,
              up: status.upstream,
            })}
          >
            ↑{status.ahead} ↓{status.behind}
          </span>
        )}
        <span className="git-tools">
          <IconAction
            icon={view === "list" ? "tree" : "list"}
            label={view === "list" ? tr("Ver como árvore") : tr("Ver como lista")}
            onClick={switchView}
          />
          <IconAction icon="check" label={tr("Commitar")} onClick={() => void commit()} />
          <IconAction icon="refresh" label={tr("Atualizar")} onClick={() => reload()} />
          <span className="menu-anchor">
            <IconAction icon="more" label={tr("Mais ações")} onClick={() => setMenu(menu === "more" ? null : "more")} />
            {menu === "more" && (
              <div className="menu git-menu" role="menu">
                <button
                  role="menuitem"
                  className="menu-item"
                  disabled={!changes.length}
                  onClick={() => void act("stage", { all: true })}
                >
                  <span className="menu-mark">
                    <Icon name="plus" size={13} />
                  </span>
                  {tr("Pôr tudo no stage")}
                </button>
                <button
                  role="menuitem"
                  className="menu-item"
                  disabled={nothingStaged}
                  onClick={() => void act("unstage", { all: true })}
                >
                  <span className="menu-mark">
                    <Icon name="minus" size={13} />
                  </span>
                  {tr("Tirar tudo do stage")}
                </button>
                <button
                  role="menuitem"
                  className="menu-item bad"
                  disabled={!changes.length}
                  onClick={() => {
                    setMenu(null);
                    discard(changes.map((f) => f.path));
                  }}
                >
                  <span className="menu-mark">
                    <Icon name="undo" size={13} />
                  </span>
                  {tr("Descartar todas as alterações")}
                </button>
                <div className="menu-sep" />
                <button role="menuitem" className="menu-item" onClick={() => void act("push", {}, "{branch} enviada")}>
                  <span className="menu-mark">
                    <Icon name="push" size={13} />
                  </span>
                  {tr("Enviar (push)")}
                </button>
              </div>
            )}
          </span>
        </span>
      </div>

      <form
        className="git-commit"
        onSubmit={(e) => {
          e.preventDefault();
          void commit();
        }}
      >
        <div className="git-message">
          <textarea
            className="input"
            rows={2}
            value={message}
            placeholder={tr("Mensagem (⌘↵ commita em {branch})", { branch: status.branch })}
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
            className="git-sparkle"
            onClick={() => void write()}
            disabled={writing || !anything}
            aria-label={tr("Escrever a mensagem do commit")}
            data-hint={tr("Escrever a mensagem do commit")}
            data-hint-sub={tr("Escrever a mensagem no padrão do fluxo, a partir do diff")}
          >
            <Icon name={writing ? "spinner" : "sparkle"} size={14} className={writing ? "spin" : undefined} />
          </button>
        </div>
        <SplitButton
          block
          submit
          icon="check"
          disabled={busy || !message.trim() || !anything}
          label={nothingStaged && anything ? tr("Commitar tudo") : tr("Commitar")}
          hint={nothingStaged && anything ? tr("Commitar tudo") : tr("Commitar o que está no stage")}
          hintSub={nothingStaged && anything ? tr("Nada no stage: o commit leva todas as mudanças") : undefined}
          menuLabel={tr("Outras formas de commitar")}
          menuClassName="git-menu"
          menu={(close) => (
            <>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!message.trim() || nothingStaged}
                onClick={() => {
                  close();
                  void commit({ all: false });
                }}
              >
                {tr("Commitar o que está no stage")}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!message.trim() || !anything}
                onClick={() => {
                  close();
                  void commit({ all: true });
                }}
              >
                {tr("Commitar tudo")}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!message.trim()}
                onClick={() => {
                  close();
                  void commit({ amend: true, all: false });
                }}
              >
                {tr("Commitar (amend)")}
              </button>
              <div className="menu-sep" />
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!message.trim() || !anything}
                onClick={() => {
                  close();
                  void commit({ push: true });
                }}
              >
                {tr("Commitar e enviar (push)")}
              </button>
            </>
          )}
        />
      </form>

      <Group
        title={tr("Staged")}
        count={status.staged.length}
        closed={closed.has("staged")}
        onToggle={() => toggle("staged")}
        actions={
          status.staged.length > 0 && (
            <IconAction
              icon="minus"
              label={tr("Tirar tudo do stage")}
              onClick={() => void act("unstage", { all: true })}
            />
          )
        }
      >
        {files(status.staged, (f) => (
          <Row key={f.path} file={f} on={selected.change === f.path} onOpen={() => open(f.path)} tree={view === "tree"}>
            <IconAction
              icon="minus"
              label={tr("Tirar do stage")}
              onClick={() => void act("unstage", { paths: [f.path] })}
            />
          </Row>
        ))}
      </Group>
      <Group
        title={tr("Alterações")}
        count={changes.length}
        closed={closed.has("changed")}
        onToggle={() => toggle("changed")}
        actions={
          changes.length > 0 && (
            <>
              <IconAction
                icon="undo"
                label={tr("Descartar todas")}
                onClick={() => discard(changes.map((f) => f.path))}
              />
              <IconAction
                icon="plus"
                label={tr("Pôr tudo no stage")}
                onClick={() => void act("stage", { paths: changes.map((f) => f.path) })}
              />
            </>
          )
        }
      >
        {files(changes, (f) => (
          <Row key={f.path} file={f} on={selected.change === f.path} onOpen={() => open(f.path)} tree={view === "tree"}>
            <IconAction
              icon={f.code === "U" ? "trash" : "undo"}
              label={f.code === "U" ? tr("Apagar") : tr("Descartar")}
              onClick={() => discard([f.path])}
            />
            <IconAction icon="plus" label={tr("Pôr no stage")} onClick={() => void act("stage", { paths: [f.path] })} />
          </Row>
        ))}
      </Group>

      {showLog && (
        <Group
          title={tr("Commits")}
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
    <section className="git-group">
      <div className="git-group-head">
        <button className="git-group-toggle" onClick={onToggle} aria-expanded={!closed}>
          <Icon name={closed ? "chevron" : "down"} size={11} />
          <span>{title}</span>
          <span className="git-count">{count}</span>
        </button>
        <span className="git-actions">{actions}</span>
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
    <div className={`git-row ${on ? "on" : ""} ${tree ? "nested" : ""}`}>
      <button className="git-row-open" onClick={onOpen} title={file.path}>
        <span className={`git-file-icon ${fileTone(file.path)}`} aria-hidden="true">
          <Icon name="files" size={12} />
        </span>
        <span className="git-name">{name}</span>
        {folder && !tree && <span className="git-folder">{folder}</span>}
      </button>
      <span className="git-actions">{children}</span>
      <span className={`git-code c-${file.code}`} title={tr(CODE_LABEL[file.code] ?? file.code)}>
        {file.code}
      </span>
    </div>
  );
}

function IconAction({
  icon,
  label,
  onClick,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="git-icon"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      data-hint={label}
    >
      <Icon name={icon} size={13} />
    </button>
  );
}

function CommitRow({ c, on, onOpen }: { c: GitCommit; on: boolean; onOpen: () => void }) {
  const cited = citedIn(c.subject);
  return (
    <button className={`git-commit-row ${on ? "on" : ""}`} onClick={onOpen} title={`${c.short} · ${c.author}`}>
      <span className="git-commit-subject">{c.subject}</span>
      <span className="git-commit-meta">
        <span className="mono">{c.short}</span>
        {cited.card && <span className="git-ref card">#{cited.card}</span>}
        {c.refs.slice(0, 2).map((r) => (
          <span key={r} className="git-ref">
            {r.replace("HEAD -> ", "")}
          </span>
        ))}
        <span className="spacer">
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
      <Empty
        fill
        icon="branch"
        title={tr("Escolha uma mudança ou um commit")}
        text={tr("O diff aparece aqui, como no controle de versão do VS Code.")}
      />
    );
  }
  if (files === null)
    return (
      <div className="faint" style={{ padding: 18, fontSize: 13 }}>
        {tr("Carregando o diff…")}
      </div>
    );
  return (
    <div className="col git-viewer" style={{ gap: 12 }}>
      {commit && (
        <div className="git-viewer-head">
          <Icon name="commit" size={15} />
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <b style={{ fontSize: 14 }}>{commit.subject}</b>
            <span className="faint" style={{ fontSize: 12 }}>
              <span className="mono">{commit.short}</span> · {commit.author} · {new Date(commit.date).toLocaleString()}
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
          <Empty icon="commit" title={tr("Este commit não muda arquivos de texto")} />
        )
      ) : selected ? (
        <FileDiff key={selected.path} pid={pid} file={selected} theme={codeTheme} findings={[]} plan={false} />
      ) : (
        <Empty
          icon="files"
          title={tr("Sem diff para mostrar")}
          text={tr("O arquivo não tem mudança de texto em relação ao último commit.")}
        />
      )}
    </div>
  );
}
