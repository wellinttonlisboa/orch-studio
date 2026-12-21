import { t } from "../i18n/index.ts";
import { prefs, usePrefs } from "../prefs.ts";
import { Children, Fragment, useEffect, useState, type ReactNode } from "react";
import { pendingDecision, type CardSummary } from "../../domain/card.ts";
import type { Project } from "../../domain/project.ts";
import {
  useBoard,
  useProfile,
  useProjectHealth,
  useProjects,
  useProjectsQuery,
  useSessionVersion,
  useStudio,
  useStudioState,
  useSummariesMap,
} from "../context.tsx";
import { DsIcon, OrchMark, type DsIconName } from "../../shared/ui/icons/index.ts";
import { TopActions } from "../../shared/ui/ds/top-actions.tsx";
import { signOutPairedDevice } from "../../application/sign-out.ts";
import { clearDevicePaired, TokenStore } from "../../infrastructure/http.ts";
import { Button as DsButton } from "../../shared/ui/ds/button.tsx";
import { Kbd } from "../../shared/ui/ds/kbd.tsx";
import { statusDotClassName, toolbarDividerClassName } from "../../shared/ui/ds/indicator.tsx";
import {
  countBadgeClassName,
  shellRailBtnClassName,
  shellRailNavClassName,
  shellRailSepClassName,
  shellRailSpacerClassName,
  shellStatusBarClassName,
  shellStatusBarItemClassName,
  shellStatusBarSepClassName,
  shellStatusBarTermClassName,
  shellStatusBarUpdateClassName,
  shellTopbarClassName,
  shellTopbarTabCloseClassName,
} from "../../shared/ui/ds/shell-chrome.tsx";
import { RailTip } from "./rail-tip.tsx";
import { href, Link, navigate, routePid, type Route } from "../router/index.ts";
import { OPEN_PROJECT_EVENT } from "../pages/Projects.tsx";
import { HealthDialog } from "../pages/doctor/index.ts";
import type { SettingsSection } from "../pages/settings/index.ts";
import { NotificationsBell } from "../pages/notifications/index.ts";
import { useTerminals } from "../pages/Terminal.tsx";
import { useUpdateCheck } from "./update.tsx";
import { NewRailButton } from "./new-menu.tsx";
import { ProjectSwitcher } from "../overlays/project-switcher.tsx";
import { UpdateRailPopover } from "../overlays/update-rail-popover.tsx";

const TABS_KEY = "orch-studio-tabs";
const LAST_PROJECT = "orch:last-project";

export function useOpenTabs(route: Route): [string[], (card: string) => void] {
  const pid = routePid(route);
  const [tabs, setTabs] = useState<string[]>(() =>
    pid ? JSON.parse(localStorage.getItem(`${TABS_KEY}:${pid}`) ?? "[]") : [],
  );
  useEffect(() => {
    if (pid) setTabs(JSON.parse(localStorage.getItem(`${TABS_KEY}:${pid}`) ?? "[]"));
  }, [pid]);
  const save = (next: string[]) => {
    setTabs(next);
    if (pid) localStorage.setItem(`${TABS_KEY}:${pid}`, JSON.stringify(next));
  };
  useEffect(() => {
    if ((route.name === "card" || route.name === "review" || route.name === "live") && !tabs.includes(route.card))
      save([...tabs, route.card].slice(-8));
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tabs, (card) => save(tabs.filter((t) => t !== card))];
}

export function Rail({ route }: { route: Route }) {
  const projects = useProjects();
  // On the terminal (a screen of the studio, not of a project) the rail keeps the sections of the last project.
  const here = routePid(route);
  // Projects closes the project: the terminal opened from there keeps the rail without project sections.
  try {
    if (here) sessionStorage.setItem(LAST_PROJECT, here);
    else if (route.name === "projects") sessionStorage.removeItem(LAST_PROJECT);
  } catch {
    /* per tab only */
  }
  const last =
    route.name === "terminal" || route.name === "mcp"
      ? (() => {
          try {
            return sessionStorage.getItem(LAST_PROJECT);
          } catch {
            return null;
          }
        })()
      : null;
  const pid = here ?? (last && projects.some((p) => p.id === last && p.initialized) ? last : null);
  const { board } = useBoard(pid ?? undefined);
  const waiting = board.filter((c) => pendingDecision(c)).length; // the same count as "ui.needs.you" on Home
  const item = (to: string, label: string, icon: DsIconName, on: boolean, sub: string, badge?: number) => (
    <Link to={to} className={shellRailBtnClassName(on)} aria-label={label} aria-current={on ? "page" : undefined}>
      <DsIcon name={icon} size={20} />
      <RailTip label={label} sub={badge ? t("ui.decisions.need.you", { n: badge }) : sub} />
      {!!badge && <span className={countBadgeClassName("needs")}>{badge}</span>}
    </Link>
  );
  return (
    <nav className={shellRailNavClassName()} aria-label={t("ui.main.navigation")} data-testid="desktop-shell-rail">
      {item("/", t("ui.projects"), "folder", route.name === "projects", t("ui.all.projects.on.this.machine"))}
      {item(
        href.sprints(null),
        t("ui.sprints"),
        "flag",
        route.name === "sprints",
        t("ui.today.s.sprint.and.the.previous"),
      )}
      {pid &&
        item(
          href.home(pid),
          t("ui.home.and.cards"),
          "home",
          route.name === "home" || route.name === "card" || route.name === "review" || route.name === "live",
          t("ui.the.project.s.board.and.what"),
          waiting,
        )}
      {pid &&
        item(
          href.files(pid),
          t("ui.project.files"),
          "filecode",
          route.name === "files",
          t("ui.the.code.the.changes.and.git"),
        )}
      {pid &&
        item(
          href.sessions(pid),
          t("ui.sessions.with.the.agent"),
          "chat",
          route.name === "sessions",
          t("ui.conversations.with.claude.code.outside.a"),
        )}
      {pid &&
        item(
          href.knowledge(pid),
          t("ui.project.knowledge"),
          "book",
          route.name === "knowledge",
          t("ui.adrs.rules.and.memories"),
        )}
      {pid && <NewRailButton pid={pid} on={route.name === "home" && route.newCard} />}
      <span className={shellRailSepClassName()} aria-hidden="true" />
      <TerminalRailButton on={route.name === "terminal"} />
      {item(href.mcp(pid), t("ui.mcp.title"), "plug", route.name === "mcp", t("ui.mcp.rail.sub"))}
      <div className={shellRailSpacerClassName()} />
      <UpdateRailPopover />
    </nav>
  );
}

/** The terminals have a section of their own in the rail, with how many are open. */
function TerminalRailButton({ on }: { on: boolean }) {
  const hub = useTerminals();
  useEffect(() => {
    void hub.load();
  }, [hub]);
  const open = hub.count();
  const running = hub.runningCount();
  return (
    <Link
      to={href.terminal()}
      className={shellRailBtnClassName(on)}
      aria-label={t("ui.terminal")}
      aria-current={on ? "page" : undefined}
    >
      <DsIcon name="term" size={20} />
      <RailTip
        label={t("ui.terminal")}
        sub={open ? t("ui.open.shells.and.claude.code", { n: open }) : t("ui.shells.and.claude.code.in.tabs")}
      />
      {running > 0 && <span className={countBadgeClassName("status")}>{running}</span>}
    </Link>
  );
}

export function TopBar({
  route,
  project,
  tabs,
  closeTab,
  onPalette,
  onProfile,
  onSettings,
}: {
  route: Route;
  project: Project | null;
  tabs: string[];
  closeTab: (c: string) => void;
  onPalette: () => void;
  onProfile: () => void;
  onSettings: (section?: SettingsSection) => void;
}) {
  const studio = useStudio();
  const { board } = useBoard(project?.id);
  const profile = useProfile();
  const health = useProjectHealth(project?.id);
  const projectsQuery = useProjectsQuery();
  // With no project yet, the first-run home has the one action to open a folder: the top bar does not repeat it.
  const noProjects = projectsQuery.isSuccess && projectsQuery.data.length === 0;
  const busy = useStudioState((s) => s.busy);
  const { appTheme } = usePrefs();
  const [doctor, setDoctor] = useState(false);
  const pid = project?.id;
  const color = (card: CardSummary | undefined) =>
    !card
      ? "#52525b"
      : card.situation === "you"
        ? "var(--you)"
        : card.situation === "agent"
          ? "var(--agent)"
          : card.situation === "done"
            ? "var(--ok)"
            : card.situation === "blocked"
              ? "var(--bad)"
              : "#71717a";
  return (
    <header className={shellTopbarClassName()} data-testid="desktop-shell-topbar">
      <div className="shell-topbar-left">
        <Link to="/" className="-ml-3.5 inline-flex items-center gap-2.5" aria-label={t("ui.orch.studio.projects")}>
          <OrchMark size={36} className="translate-x-0.5" />
          <img
            src="/orch-logo.png"
            alt=""
            className="shell-topbar-logo hidden h-7 w-auto min-[860px]:inline-block"
            height={28}
          />
        </Link>
        {project && <span className={toolbarDividerClassName()} />}
        {project && <ProjectSwitcher project={project} />}
        {pid && (
          <>
            <span className={toolbarDividerClassName()} />
            <div className="tb-tabs flex min-w-0 items-center gap-1 overflow-hidden">
              <Link to={href.home(pid)} className={`shell-topbar-tab ${route.name === "home" ? "on" : ""}`}>
                <DsIcon name="home" size={16} />
                <span>{t("ui.home")}</span>
              </Link>
              {route.name === "sprints" && (
                <Link to={href.sprints(pid)} className={`shell-topbar-tab ${route.sprint ? "" : "on"}`}>
                  <DsIcon name="flag" size={16} />
                  <span>{t("ui.sprints")}</span>
                </Link>
              )}
              {route.name === "sprints" && route.sprint && (
                <span className="shell-topbar-tab on">
                  <DsIcon name="flag" size={16} />
                  <span>{t("ui.sprint.3", { id: route.sprint })}</span>
                </span>
              )}
              {tabs.map((id) => {
                const card = board.find((c) => c.id === id);
                const on =
                  (route.name === "card" || route.name === "review" || route.name === "live") && route.card === id;
                return (
                  <span key={id} className={`shell-topbar-tab flex flex-wrap items-center gap-2 ${on ? "on" : ""}`}>
                    <Link to={href.card(pid, id)} className="flex flex-wrap items-center gap-2">
                      <span className={statusDotClassName()} style={{ background: color(card) }} />
                      <span className="font-mono text-xs">{id}</span>
                      {card && <span className="max-w-[130px] overflow-hidden text-ellipsis">{card.title}</span>}
                    </Link>
                    <button
                      className={shellTopbarTabCloseClassName()}
                      aria-label={t("ui.close.2", { id })}
                      onClick={() => {
                        closeTab(id);
                        if (on) navigate(href.home(pid));
                      }}
                    >
                      <DsIcon name="x" size={16} />
                    </button>
                  </span>
                );
              })}
            </div>
          </>
        )}
      </div>
      <div className="shell-topbar-center">
        <button type="button" className="shell-topbar-search" onClick={onPalette} aria-label={t("ui.search.k")}>
          <DsIcon name="search" size={16} />
          <span className="shell-topbar-search-text">
            {project ? t("ui.search.card.file.or.action") : t("ui.search.project.card.or.action")}
          </span>
          <Kbd className="shell-topbar-kbd ml-auto">{t("ui.k.2")}</Kbd>
        </button>
      </div>
      <div className="shell-topbar-right">
        {route.name === "projects" && !noProjects && (
          <DsButton
            variant="primary"
            icon="plus"
            className="top-new"
            data-hint={t("ui.new.project")}
            data-hint-sub={t("ui.open.a.folder.on.this.machine")}
            onClick={() => window.dispatchEvent(new Event(OPEN_PROJECT_EVENT))}
          >
            {t("ui.new.project")}
          </DsButton>
        )}
        <TopActions
          profile={profile}
          health={health}
          showDoctor={!!project}
          busyHealth={busy === "health-check"}
          appTheme={appTheme}
          onAppTheme={(m) => prefs.setAppTheme(m)}
          onSettings={() => onSettings("ui")}
          onProfile={onProfile}
          onSignOut={
            TokenStore.has()
              ? undefined
              : () =>
                  void signOutPairedDevice(studio.api, {
                    clearPairedHint: clearDevicePaired,
                    reload: () => window.location.assign("/"),
                  })
          }
          onCheckHealth={project ? () => void studio.checkHealth(project.id) : undefined}
          onOpenHealthDialog={() => setDoctor(true)}
          notifications={<NotificationsBell />}
        />
        {doctor && project && health && (
          <HealthDialog project={project} health={health} onClose={() => setDoctor(false)} />
        )}
      </div>
    </header>
  );
}

/** A thin bar at the bottom: connection, branch, what the agents do, what waits for you (the version is in About). */
export function StatusBar({ project, onAbout }: { project: Project | null; onAbout: () => void }) {
  const pid = project?.id;
  const { board } = useBoard(pid);
  const connected = useStudioState((s) => s.connected);
  const [update] = useUpdateCheck();
  const working = board.filter((c) => c.situation === "agent");
  const waiting = board.filter((c) => c.situation === "you");
  const blocked = board.filter((c) => c.situation === "blocked");
  const health = useProjectHealth(pid);
  const stopped = pid ? health?.ok === false : false;
  const projects = useProjects();
  const version = useSessionVersion();
  const summaries = Object.values(useSummariesMap(projects.filter((p) => p.initialized && p.exists).map((p) => p.id)));
  if (!pid) {
    // Projects: every project at once
    const agents = summaries.reduce((n, x) => n + x.agents, 0);
    const you = summaries.reduce((n, x) => n + x.waiting, 0);
    return (
      <footer
        className={shellStatusBarClassName()}
        aria-label={t("ui.status.bar")}
        data-testid="desktop-shell-statusbar"
      >
        <Separated>
          <span className={shellStatusBarItemClassName()}>
            <b className="font-semibold text-text">
              {t(projects.length === 1 ? "ui.project.2" : "ui.projects.2", { n: projects.length })}
            </b>
          </span>
          <span className={shellStatusBarItemClassName(agents ? "agent" : undefined)}>
            <span
              className={statusDotClassName(
                agents ? "bg-agent shadow-[0_0_8px_var(--color-agent)]" : "bg-[#4d5778]",
                Boolean(agents),
              )}
            />
            {agents ? t("ui.agent.working.agents.working", { n: agents }) : t("ui.no.agent.working")}
          </span>
          {you > 0 && (
            <span className={shellStatusBarItemClassName("you", "text-you-ink")}>
              <span className={statusDotClassName("bg-you")} />
              {t("ui.decisions.need.you", { n: you })}
            </span>
          )}
        </Separated>
        <span className="ml-auto" />
        <StatusBarTrailing update={update} version={version} onAbout={onAbout} />
      </footer>
    );
  }
  return (
    <footer className={shellStatusBarClassName()} aria-label={t("ui.status.bar")} data-testid="desktop-shell-statusbar">
      <Separated>
        {pid && ( // the live connection is per project: on Projects there is none to show
          <span
            className={shellStatusBarItemClassName(
              connected ? undefined : "off",
              connected ? "text-ok-ink" : undefined,
            )}
            title={connected ? t("ui.receiving.live.updates") : t("ui.no.live.connection")}
          >
            <span className={statusDotClassName(connected ? "bg-ok" : "bg-[#4d5778]", Boolean(connected))} />
            {connected ? t("ui.live") : t("ui.offline")}
          </span>
        )}
        {project?.branch && (
          <span className={shellStatusBarItemClassName()} title={project.path}>
            <DsIcon name="branch" size={16} />
            {project.branch}
          </span>
        )}
        {pid && stopped && (
          <span className={shellStatusBarItemClassName("bad")}>
            <DsIcon name="lock" size={16} />
            {t("ui.orch.stopped")}
          </span>
        )}
        {pid &&
          !stopped &&
          (working.length ? (
            <Link
              className={shellStatusBarItemClassName("agent")}
              to={href.live(pid, working[0]!.id)}
              title={working.map((c) => c.id).join(", ")}
            >
              <DsIcon name="spinner" size={16} className="animate-spin" />
              {t("ui.agent.working.agents.working", { n: working.length })}
            </Link>
          ) : (
            <span className={shellStatusBarItemClassName()}>{t("ui.no.agent.working")}</span>
          ))}
        {pid && waiting.length > 0 && (
          <Link className={shellStatusBarItemClassName("you", "text-you-ink")} to={href.home(pid)}>
            <span className={statusDotClassName("bg-you")} />
            {t("ui.card.needs.you.cards.need.you", { n: waiting.length })}
          </Link>
        )}
        {pid && blocked.length > 0 && (
          <Link className={shellStatusBarItemClassName("bad")} to={href.card(pid, blocked[0]!.id)}>
            <DsIcon name="alert" size={16} />
            {t("ui.blocked.blocked", { n: blocked.length })}
          </Link>
        )}
      </Separated>
      <span className="ml-auto" />
      <TerminalsItem />
      <StatusBarTrailing update={update} version={version} onAbout={onAbout} />
    </footer>
  );
}

function StatusBarTrailing({
  update,
  version,
  onAbout,
}: {
  update: { available?: boolean } | null | undefined;
  version: string;
  onAbout: () => void;
}) {
  return (
    <>
      {update?.available && (
        <>
          <button type="button" className={shellStatusBarUpdateClassName()} onClick={onAbout}>
            {t("ui.new.orch.version.2")}
          </button>
          <span className={shellStatusBarSepClassName()} aria-hidden="true" />
        </>
      )}
      <span className="text-faint" data-testid="desktop-shell-orch-version">
        orch {version}
      </span>
    </>
  );
}

/** The items of the status bar with a thin line between them, whichever of them show. */
function Separated({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={shellStatusBarSepClassName()} aria-hidden="true" />}
          {item}
        </Fragment>
      ))}
    </>
  );
}

function TerminalsItem() {
  const n = useTerminals().count();
  if (!n) return null;
  return (
    <Link className={shellStatusBarTermClassName()} to={href.terminal()}>
      <DsIcon name="term" size={16} />
      {t(n === 1 ? "ui.1.terminal" : "ui.terminals", { n })}
    </Link>
  );
}
