// Sessions: a chat with an agent for a direct change, without a card and without the flow of skills, still traced.
// Laid out like an IDE: the project's files and Git on the left, the code in the middle, the chat on the right.
// The developer browses any file (changed or not), cites files or lines in the chat, reads the diff and commits from
// the same Git panel as the file explorer; the message starts with #SESSION-n so the commit is traced.
import { money, t as tr, when } from "../i18n/index.ts";
import { SearchInput } from "../components/search-input.tsx";
import { Segmented } from "../components/segmented.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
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
        ? tr("Nas linhas {from}–{to} de {name}: ", {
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
                summary.createdBy && tr("aberta por {who}", { who: summary.createdBy }),
                when(summary.createdAt),
                summary.cost > 0 ? money(summary.cost) : "",
                summary.commits.length
                  ? tr(summary.commits.length === 1 ? "1 commit" : "{n} commits", { n: summary.commits.length })
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : tr("começa com a primeira mensagem")}
        </span>
        {forCard && (
          <span className="faint" style={{ fontSize: 12.5 }}>
            · {tr("ajusta o card {card}: o commit é feito no portão do card.", { card: summary!.card })}{" "}
            <Link to={href.card(pid, summary!.card, "implement")}>{tr("Ir para o commit")}</Link>
          </span>
        )}
        <span className="spacer" />
        {session && summary?.status === "open" && (
          <button
            className="btn sm"
            onClick={() => void close()}
            title={tr("A conversa fica guardada; dá para abrir outra")}
          >
            {tr("Encerrar sessão")}
          </button>
        )}
      </header>

      <div className="session-cols">
        <aside className="session-side" aria-label={tr("Arquivos e Git")}>
          <Segmented
            tabs
            className="aside-tabs"
            label={tr("Arquivos e Git")}
            value={side}
            onChange={setSide}
            options={[
              { value: "files", icon: "nav-files", label: tr("Arquivos") },
              {
                value: "git",
                icon: "branch",
                label: tr("Git"),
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

        <section className="session-code" aria-label={tr("Código")}>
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

        <section className="session-chat" aria-label={tr("Chat com o agente")}>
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
                ? tr("Peça uma mudança. Cite arquivos pelo código à esquerda (⌘↵ envia)")
                : tr("O que deve mudar? (⌘↵ envia)")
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
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node2)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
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
    <div className="menu-anchor" ref={box}>
      <button className="session-switch" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={`session-dot ${current ? state(current) : "new"}`} />
        {current && <span className="mono session-switch-id">{current.id}</span>}
        <b>{current ? current.title || current.id : tr("Nova sessão")}</b>
        <Icon name="down" size={12} />
      </button>
      {open && (
        <div className="menu session-menu" role="menu">
          <button
            role="menuitem"
            className="menu-item"
            disabled={!!blocked}
            data-hint={blocked ?? undefined}
            onClick={() => go(href.sessions(pid, NEW))}
          >
            <span className="menu-mark">
              <Icon name={blocked ? "lock" : "plus"} size={13} />
            </span>
            <b>{tr("Nova sessão")}</b>
          </button>
          {list.length > 0 && <span className="menu-label">{tr("Recentes")}</span>}
          {list.map((s) => (
            <button
              key={s.id}
              role="menuitem"
              className={`menu-item ${s.id === current?.id ? "on" : ""}`}
              onClick={() => go(href.sessions(pid, s.id))}
            >
              <span className={`session-dot ${state(s)}`} />
              <span className="mono faint" style={{ fontSize: 11.5 }}>
                {s.id}
              </span>
              <span
                style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {s.title || s.id}
              </span>
              <span className="faint" style={{ fontSize: 11.5 }}>
                {tr(label[state(s)]!)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
type Node2 = globalThis.Node;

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
      <SearchInput className="tree-filter" value={filter} onChange={setFilter} placeholder={tr("Filtrar arquivos…")} />
      {!tree && (
        <span className="faint" style={{ fontSize: 12.5, padding: 6 }}>
          {tr("Carregando…")}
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
        title={tr("Escolha um arquivo")}
        text={tr(
          "Abra qualquer arquivo pela esquerda, alterado ou não. Clique nos números das linhas para citá-las no chat.",
        )}
      />
    );
  }
  return (
    <div className="session-code-inner">
      <div className="code-tabs">
        {tabs.map((t) => (
          <div key={t} className={`code-tab ${t === active ? "on" : ""}`} title={t}>
            <button className="code-tab-name" onClick={() => setActive(t)}>
              {t.split("/").pop()}
              {(status[t] || changes.some((c) => c.path === t)) && (
                <span className="code-tab-dot" aria-label={tr("alterado")} />
              )}
            </button>
            <button
              className="code-tab-close"
              aria-label={tr("Fechar {name}", { name: t })}
              onClick={() => closeTab(t)}
            >
              <Icon name="close" size={10} />
            </button>
          </div>
        ))}
        <span className="spacer" />
        {change ? (
          <Segmented
            tabs
            label={tr("Como mostrar")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "diff", icon: "code", label: tr("Diff") },
              { value: "file", icon: "files", label: tr("Arquivo") },
            ]}
          />
        ) : (
          <span className="faint" style={{ fontSize: 12 }}>
            {tr("sem mudanças")}
          </span>
        )}
        <button className="btn sm" onClick={() => cite({ path: active })}>
          @ {tr("Citar no chat")}
        </button>
        <button className="btn ghost sm" onClick={() => studio.openInEditor(pid, active)}>
          <Icon name="editor" size={13} />
          {tr("Abrir no editor")}
        </button>
      </div>
      {showDiff ? (
        <div className="session-diff">
          <FileDiff key={change!.path} pid={pid} file={change!} theme={codeTheme} findings={[]} plan={false} />
        </div>
      ) : !file ? (
        <div className="faint" style={{ padding: 18, fontSize: 13 }}>
          {tr("Carregando…")}
        </div>
      ) : file.binary || file.tooLarge ? (
        <Empty
          fill
          icon="files"
          title={file.binary ? tr("Arquivo binário") : tr("Arquivo grande demais para mostrar aqui")}
        />
      ) : (
        <div className="code session-file" role="region" aria-label={tr("Conteúdo de {path}", { path: file.path })}>
          {sel && (
            <div className="code-ask">
              <button
                className="btn primary sm"
                onClick={() => {
                  cite({ path: file.path, ...sel }, true);
                  setSel(null);
                }}
              >
                {tr(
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
                {tr("Citar no chat")}
              </button>
              <button className="btn ghost sm" aria-label={tr("Limpar a seleção")} onClick={() => setSel(null)}>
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
                  aria-label={tr("Selecionar a linha {n}", { n })}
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
    tr("Renomeia a classe Saldo para Balance no módulo de carteira"),
    tr("Extrai a validação do extrato para um método próprio, com teste"),
  ];
  return (
    <div className="session-how">
      <b style={{ fontSize: 15 }}>{tr("Como funciona uma sessão")}</b>
      <ol>
        <li>
          <span>1</span>
          {tr(
            "Navegue pelos arquivos à esquerda, alterados ou não. Cite um arquivo ou clique nos números das linhas para citar só um trecho.",
          )}
        </li>
        <li>
          <span>2</span>
          {tr("Peça a mudança aqui. O agente edita os arquivos e o que mudou aparece na aba Git, com o diff.")}
        </li>
        <li>
          <span>3</span>
          {tr(
            "Ajuste conversando até ficar bom e commite pela aba Git, como no explorador. A mensagem já vem com #SESSION-n para o rastreio.",
          )}
        </li>
      </ol>
      <div className="col" style={{ gap: 6 }}>
        <span className="faint" style={{ fontSize: 12 }}>
          {tr("Exemplos")}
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
