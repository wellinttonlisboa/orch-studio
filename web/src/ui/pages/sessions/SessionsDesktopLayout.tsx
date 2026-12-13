import type { Dispatch, SetStateAction } from "react";
import { Segmented } from "../../components/segmented.tsx";
import type { Project } from "../../../domain/project.ts";
import type { ChangedFile } from "../../../domain/change.ts";
import { pendingCount, type GitStatus } from "../../../domain/git.ts";
import type { SessionSummary } from "../../../domain/session.ts";
import { ChatPanel, type ChatRef } from "../../components/chat.tsx";
import { GitPanel, GitViewer } from "../../components/git.tsx";
import { t } from "../../i18n/index.ts";
import type { FileTree } from "../../../domain/project.ts";
import {
  CodeArea,
  HowItWorks,
  ProjectFiles,
  SessionMeta,
  SessionRail,
} from "./sessions-parts.tsx";

export type SessionsDesktopLayoutProps = {
  project: Project;
  session: string | null;
  summary: SessionSummary | null;
  list: SessionSummary[];
  side: "files" | "git";
  setSide: (v: "files" | "git") => void;
  status: GitStatus | null;
  tree: FileTree | null;
  changes: ChangedFile[];
  tabs: string[];
  active: string | null;
  setActive: (p: string | null) => void;
  commit: string | null;
  setCommit: (sha: string | null) => void;
  refs: ChatRef[];
  setRefs: (r: ChatRef[]) => void;
  draft: { text: string; n: number } | undefined;
  setDraft: Dispatch<SetStateAction<{ text: string; n: number } | undefined>>;
  reload: () => void;
  setStatus: (s: GitStatus | null) => void;
  open: (path: string) => void;
  closeTab: (path: string) => void;
  cite: (ref: ChatRef, ask?: boolean) => void;
  onCloseSession: () => void;
  onOpened: (id: string) => void;
  onChanged: () => void;
};

export function SessionsDesktopLayout({
  project,
  session,
  summary,
  list,
  side,
  setSide,
  status,
  tree,
  changes,
  tabs,
  active,
  setActive,
  commit,
  setCommit,
  refs,
  setRefs,
  draft,
  setDraft,
  reload,
  setStatus,
  open,
  closeTab,
  cite,
  onCloseSession,
  onOpened,
  onChanged,
}: SessionsDesktopLayoutProps) {
  const pid = project.id;
  const forCard = !!summary?.card;
  const seed = session && !forCard ? `#${session}: ${summary?.title ?? ""}` : undefined;
  const changed = pendingCount(status);

  return (
    <div className="session-ide hidden lg:flex" data-testid="sessions-desktop">
      <header className="session-bar">
        {summary && (
          <>
            <span className="mono session-switch-id">{summary.id}</span>
            <b className="min-w-0 truncate text-[13.5px] font-semibold">{summary.title || summary.id}</b>
          </>
        )}
        <SessionMeta pid={pid} summary={summary} forCard={forCard} session={session} onClose={onCloseSession} />
      </header>

      <div className="session-cols">
        <SessionRail pid={pid} current={summary} list={list} />

        <div className="session-work">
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
        </div>

        <section className="session-chat" aria-label={t("ui.chat.with.the.agent.2")}>
          <ChatPanel
            pid={pid}
            root={project.path}
            session={session}
            hideHead
            refs={refs}
            onRefsChange={setRefs}
            draft={draft}
            placeholder={session ? t("ui.ask.for.a.change.cite.files") : t("ui.what.should.change.sends")}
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