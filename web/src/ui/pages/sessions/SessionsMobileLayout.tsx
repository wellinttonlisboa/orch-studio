import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import type { Project } from "../../../domain/project.ts";
import type { ChangedFile } from "../../../domain/change.ts";
import type { FileTree } from "../../../domain/project.ts";
import type { SessionSummary } from "../../../domain/session.ts";
import { pendingCount, type GitStatus } from "../../../domain/git.ts";
import { ChatPanel, type ChatRef } from "../../components/chat.tsx";
import { t, when } from "../../i18n/index.ts";
import { FilesMobileTreeNode } from "../files/files-tree.tsx";
import { buildTree } from "../../../domain/project.ts";
import {
  CodeArea,
  ExplorerStatusLegend,
  HowItWorks,
  ReadOnlyCommitBanner,
  SessionChatPaneHead,
  SessionMeta,
  SessionSwitcher,
  sessionsFilterBoxClass,
} from "./sessions-parts.tsx";
import { actionButtonClassName } from "../../../shared/ui/ds/action-button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";

export type SessionsMobileLayoutProps = {
  project: Project;
  session: string | null;
  summary: SessionSummary | null;
  list: SessionSummary[];
  tree: FileTree | null;
  changes: ChangedFile[];
  status: GitStatus | null;
  tabs: string[];
  active: string | null;
  setActive: (p: string | null) => void;
  open: (path: string) => void;
  closeTab: (path: string) => void;
  cite: (ref: ChatRef, ask?: boolean) => void;
  refs: ChatRef[];
  setRefs: (r: ChatRef[]) => void;
  draft: { text: string; n: number } | undefined;
  setDraft: Dispatch<SetStateAction<{ text: string; n: number } | undefined>>;
  composerText: string;
  setComposerText: (value: string) => void;
  reload: () => void;
  onCloseSession: () => void;
  onOpened: (id: string) => void;
  onChanged: () => void;
};

function MobileCodePanel({
  pid,
  tree,
  active,
  open,
  tabs,
  setActive,
  closeTab,
  changes,
  cite,
}: {
  pid: string;
  tree: FileTree | null;
  active: string | null;
  open: (path: string) => void;
  tabs: string[];
  setActive: (p: string | null) => void;
  closeTab: (path: string) => void;
  changes: ChangedFile[];
  cite: (ref: ChatRef, ask?: boolean) => void;
}) {
  const [filter, setFilter] = useState("");
  const [openDirs, setOpenDirs] = useState<Set<string>>(() => new Set());
  const root = useMemo(() => {
    const files = tree?.files ?? [];
    const q = filter.trim().toLowerCase();
    return buildTree(q ? files.filter((f) => f.toLowerCase().includes(q)) : files, tree?.status ?? {});
  }, [tree, filter]);

  const toggle = (p: string) =>
    setOpenDirs((o) => {
      const n = new Set(o);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="sessions-mobile-code">
      <ReadOnlyCommitBanner />
      {active && (
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            className={cn(actionButtonClassName({ size: "md" }), "mobile-touch min-h-11")}
            onClick={() => setActive(null)}
          >
            <DsIcon name="chev" size={16} />
            {t("ui.sessions.show.files")}
          </button>
        </div>
      )}
      <FilterField
        className={cn("sessions-filter-field !flex-none w-full max-w-none", sessionsFilterBoxClass)}
        value={filter}
        onValue={setFilter}
        placeholder={t("ui.search.or.filter")}
        label={t("ui.filter.files")}
        sections={[]}
        tokens={[]}
        onClear={() => setFilter("")}
      />
      <div className="sessions-mobile-code-layout card-mobile-files-layout min-h-[280px]">
        <div
          className={cn(
            "sessions-mobile-code-tree card-mobile-files-tree flex min-h-0 flex-col",
            active && "max-md:hidden",
          )}
          aria-label={t("ui.files")}
        >
          <div className="min-h-0 flex-1 overflow-auto">
            {!tree ? (
              <p className="py-8 text-center text-[13px] text-faint">{t("ui.loading")}</p>
            ) : (
              root.children.map((n) => (
                <FilesMobileTreeNode
                  key={n.path}
                  node={n}
                  depth={0}
                  open={openDirs}
                  toggle={toggle}
                  selected={active}
                  onPick={open}
                />
              ))
            )}
          </div>
          <div className="shrink-0 border-t border-line px-2 pb-2 pt-2">
            <ExplorerStatusLegend />
          </div>
        </div>
        <div
          className={cn(
            "sessions-mobile-code-viewer card-mobile-files-viewer flex min-h-0 flex-col",
            !active && "max-md:hidden",
          )}
          data-testid={active ? "sessions-mobile-code-view" : undefined}
        >
          {active ? (
            <div className="min-h-0 flex-1 overflow-hidden">
              <CodeArea
                pid={pid}
                tabs={tabs}
                active={active}
                setActive={(p) => setActive(p)}
                closeTab={closeTab}
                changes={changes}
                status={tree?.status ?? {}}
                cite={cite}
                readOnly
              />
            </div>
          ) : (
            <p className="hidden p-4 text-center text-[13px] text-faint md:block">{t("ui.pick.a.file")}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function SessionsMobileLayout({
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
  onCloseSession,
  onOpened,
  onChanged,
}: SessionsMobileLayoutProps) {
  const pid = project.id;
  const forCard = !!summary?.card;
  const pending = pendingCount(status);
  const [tab, setTab] = useState<"chat" | "code">("chat");

  const chatPanel = (
    <div className="flex min-h-[50vh] flex-col">
      <SessionChatPaneHead />
      <ChatPanel
        pid={pid}
        root={project.path}
        session={session}
        hideHead
        sessionsDock="center"
        centerEmpty
        composerText={composerText}
        onComposerTextChange={setComposerText}
        refs={refs}
        onRefsChange={setRefs}
        draft={draft}
        placeholder={session ? t("ui.ask.for.a.change.cite.files") : t("ui.what.should.change.sends")}
        empty={<HowItWorks compact onPick={(text) => setDraft((d) => ({ text, n: (d?.n ?? 0) + 1 }))} />}
        onOpened={onOpened}
        onTurn={() => {
          reload();
          onChanged();
        }}
      />
    </div>
  );

  return (
    <div className="flex flex-col px-4 pb-24 pt-3 lg:hidden" data-testid="sessions-mobile">
      <header className="mb-3 flex flex-col gap-2 border-b border-line pb-3">
        <SessionSwitcher pid={pid} current={summary} list={list} fullWidth />
        {summary ? (
          <p className="text-xs text-muted lg:hidden">
            {[summary.createdBy && t("ui.opened.by", { who: summary.createdBy }), when(summary.createdAt)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : (
          <p className="text-xs text-muted lg:hidden">{t("ui.starts.with.the.first.message")}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SessionMeta pid={pid} summary={summary} forCard={forCard} session={session} onClose={onCloseSession} />
        </div>
      </header>

      <SwipeTabs
        label={t("ui.chat.with.the.agent.2")}
        value={tab}
        onChange={(key) => setTab(key as "chat" | "code")}
        stretch
        mobileShell
        className="sessions-swipe-tabs max-lg:[&_[role=tablist]]:!h-11 max-lg:[&_[role=tab]]:!min-h-11 max-lg:[&_[role=tab]]:!h-11"
        items={[
          {
            key: "chat",
            label: t("ui.chat.with.the.agent"),
            panel: <div className="@container">{chatPanel}</div>,
          },
          {
            key: "code",
            label: t("ui.code"),
            count: pending > 0 ? pending : undefined,
            tone: pending > 0 ? "you" : undefined,
            panel: (
              <MobileCodePanel
                pid={pid}
                tree={tree}
                active={active}
                open={open}
                tabs={tabs}
                setActive={setActive}
                closeTab={closeTab}
                changes={changes}
                cite={(ref, ask) => {
                  cite(ref, ask);
                  setTab("chat");
                }}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
