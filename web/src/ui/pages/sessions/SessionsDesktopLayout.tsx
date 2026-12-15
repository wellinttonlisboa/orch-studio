import type { Dispatch, SetStateAction } from "react";
import type { Project } from "../../../domain/project.ts";
import type { ChangedFile } from "../../../domain/change.ts";
import { pendingCount, type GitStatus } from "../../../domain/git.ts";
import type { SessionSummary } from "../../../domain/session.ts";
import { ChatPanel, type ChatRef } from "../../components/chat.tsx";
import { GitPanel, GitViewer } from "../../components/git.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { t } from "../../i18n/index.ts";
import type { FileTree } from "../../../domain/project.ts";
import { CodeArea, HowItWorks, ProjectFiles, SessionChatPaneHead, SessionsHeader } from "./sessions-parts.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";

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

const chatDockClass =
  "[&_.chat]:static [&_.chat]:flex [&_.chat]:min-h-0 [&_.chat]:flex-1 [&_.chat]:max-h-none [&_.chat]:rounded-none [&_.chat]:border-0 [&_.chat]:bg-transparent";

function SessionsChatPanel({
  pid,
  project,
  session,
  refs,
  setRefs,
  draft,
  setDraft,
  onOpened,
  onChanged,
  reload,
  paneHead,
  centerEmpty,
}: {
  pid: string;
  project: Project;
  session: string | null;
  refs: ChatRef[];
  setRefs: (r: ChatRef[]) => void;
  draft: { text: string; n: number } | undefined;
  setDraft: Dispatch<SetStateAction<{ text: string; n: number } | undefined>>;
  onOpened: (id: string) => void;
  onChanged: () => void;
  reload: () => void;
  paneHead?: boolean;
  centerEmpty?: boolean;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {paneHead && <SessionChatPaneHead />}
      <ChatPanel
        pid={pid}
        root={project.path}
        session={session}
        hideHead
        centerEmpty={centerEmpty}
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
    </div>
  );
}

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
  const seed = session && !summary?.card ? `#${session}: ${summary?.title ?? ""}` : undefined;
  const changed = pendingCount(status);
  const codeOpen = !!(active || commit);

  const explorer = (
    <aside
      className="flex w-[272px] shrink-0 flex-col gap-2 overflow-hidden border-r border-line p-3 min-h-0"
      aria-label={t("ui.files.and.git")}
    >
      <SegGroup
        tabRole
        className="flex w-full shrink-0 [&_button]:flex-1"
        label={t("ui.files.and.git")}
        value={side}
        onChange={setSide}
        items={[
          { k: "files", icon: <DsIcon name="tree" size={16} />, label: t("ui.files") },
          {
            k: "git",
            icon: <DsIcon name="branch" size={16} />,
            label: t("ui.git"),
            count: changed > 0 ? changed : undefined,
          },
        ]}
      />
      {side === "files" ? (
        <ProjectFiles tree={tree} selected={active} onPick={open} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto pb-2">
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
        </div>
      )}
    </aside>
  );

  return (
    <div className="hidden h-full min-h-0 flex-col lg:flex" data-testid="sessions-desktop">
      <SessionsHeader pid={pid} summary={summary} list={list} session={session} onClose={onCloseSession} />

      <div className="flex min-h-0 flex-1">
        {explorer}

        {codeOpen ? (
          <>
            <section className="flex min-w-0 flex-1 flex-col min-h-0" aria-label={t("ui.code")}>
              {commit ? (
                <div className="h-full overflow-auto p-4">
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

            <section
              className={cn("flex w-[380px] shrink-0 flex-col border-l border-line min-h-0", chatDockClass)}
              aria-label={t("ui.chat.with.the.agent.2")}
            >
              <SessionsChatPanel
                pid={pid}
                project={project}
                session={session}
                refs={refs}
                setRefs={setRefs}
                draft={draft}
                setDraft={setDraft}
                onOpened={onOpened}
                onChanged={onChanged}
                reload={reload}
                paneHead
              />
            </section>
          </>
        ) : (
          <section
            className={cn("flex min-w-0 flex-1 flex-col min-h-0 @container", chatDockClass)}
            aria-label={t("ui.chat.with.the.agent.2")}
          >
            <SessionsChatPanel
              pid={pid}
              project={project}
              session={session}
              refs={refs}
              setRefs={setRefs}
              draft={draft}
              setDraft={setDraft}
              onOpened={onOpened}
              onChanged={onChanged}
              reload={reload}
              centerEmpty
            />
          </section>
        )}
      </div>
    </div>
  );
}
