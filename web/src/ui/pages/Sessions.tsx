// Sessions: a chat with an agent for a direct change, without a card and without the flow of skills, still traced.
import { t } from "../i18n/index.ts";
import { useEffect, useState } from "react";
import type { FileTree, Project } from "../../domain/project.ts";
import type { ChangedFile } from "../../domain/change.ts";
import type { GitStatus } from "../../domain/git.ts";
import type { SessionSummary } from "../../domain/session.ts";
import type { ChatRef } from "../components/chat.tsx";
import { RefsProvider } from "../components/blocks.tsx";
import { useStudio } from "../context.tsx";
import { refLabel } from "../components/chat.tsx";
import { href, navigate } from "../router/index.ts";
import { SessionsDesktopLayout } from "./sessions/SessionsDesktopLayout.tsx";
import { SessionsMobileLayout } from "./sessions/SessionsMobileLayout.tsx";
import { NEW } from "./sessions/sessions-parts.tsx";

export type SessionsWorkspaceState = {
  side: "files" | "git";
  setSide: (v: "files" | "git") => void;
  status: GitStatus | null;
  tree: FileTree | null;
  changes: ChangedFile[];
  tabs: string[];
  active: string | null;
  commit: string | null;
  refs: ChatRef[];
  draft: { text: string; n: number } | undefined;
};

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

  useEffect(() => {
    if (session || !list) return;
    const open = list.find((s) => s.status === "open");
    navigate(href.sessions(pid, open?.id ?? NEW), true);
  }, [session, list, pid]);

  const current = session && session !== NEW ? session : null;
  const summary = list?.find((s) => s.id === current) ?? null;

  return (
    <RefsProvider pid={pid} card={summary?.card ?? ""} adrs={{}}>
      <SessionsWorkspace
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

function SessionsWorkspace({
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
  const [composerText, setComposerText] = useState("");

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
  const closeSession = async () => {
    if (!session) return;
    await studio.api.sessionAction(pid, session, "close");
    onChanged();
  };

  const shared = {
    project,
    session,
    summary,
    list,
    tree,
    changes,
    status,
    tabs,
    active,
    setActive,
    open,
    closeTab,
    cite,
    refs,
    setRefs,
    draft,
    setDraft,
    composerText,
    setComposerText,
    reload,
    onCloseSession: () => void closeSession(),
    onOpened,
    onChanged,
  };

  return (
    <>
      <SessionsMobileLayout {...shared} />
      <SessionsDesktopLayout
        {...shared}
        side={side}
        setSide={setSide}
        commit={commit}
        setCommit={setCommit}
        setStatus={setStatus}
      />
    </>
  );
}
