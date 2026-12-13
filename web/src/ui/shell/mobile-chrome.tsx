import type { ReactNode } from "react";
import { pendingDecision } from "../../domain/card.ts";
import { initials } from "../../domain/profile.ts";
import type { Project } from "../../domain/project.ts";
import { Sheet } from "../../shared/ui/primitives/sheet.tsx";
import { StatusChip } from "../../shared/ui/ds/status-chip.tsx";
import { DsIcon, OrchMark, type DsIconName } from "../../shared/ui/icons/index.ts";
import { useAttention, useBoard, useProfile, useProjects } from "../context.tsx";
import { t } from "../i18n/index.ts";
import { href, Link, navigate, type Route } from "../router/index.ts";
import { useChromeStore } from "../chrome-store.ts";
import { isMobileDetailRoute, mobileTabForRoute, showMobileFab, type MobileTabId } from "./route-chrome.ts";

const LAST_PROJECT = "orch:last-project";

function resolveProjectId(route: Route, projects: Project[]): string | null {
  const pid = "pid" in route ? route.pid : null;
  if (pid) return pid;
  try {
    const last = sessionStorage.getItem(LAST_PROJECT);
    if (last && projects.some((p) => p.id === last && p.initialized)) return last;
  } catch {
    /* per tab */
  }
  const first = projects.find((p) => p.initialized);
  return first?.id ?? null;
}

function backHref(route: Route): string {
  if (route.name === "card" || route.name === "live" || route.name === "review") return href.home(route.pid);
  if (route.name === "sprints" && route.sprint) return href.sprints(route.pid);
  if (route.name === "sessions" && route.session) return href.sessions(route.pid);
  if (route.name === "files") return href.files(route.pid);
  if (route.name === "doctor") return href.home(route.pid);
  if (route.name === "home" && route.newCard) return href.home(route.pid);
  if (route.name === "settings") return href.projects();
  if (route.name === "notifications") return href.projects();
  if (route.name === "terminal") return href.projects();
  return href.projects();
}

function routeTitle(route: Route): string | null {
  if (route.name === "attention") return t("ui.needs.you");
  if (route.name === "notifications") return t("ui.notifications");
  if (route.name === "settings") return t("ui.settings");
  if (route.name === "terminal") return t("ui.terminal");
  if (route.name === "doctor") return t("ui.project.health");
  if (route.name === "knowledge") return t("ui.project.knowledge");
  if (route.name === "files") return t("ui.project.files");
  if (route.name === "sessions") return t("ui.sessions.with.the.agent");
  if (route.name === "card" || route.name === "live" || route.name === "review") return route.card;
  if (route.name === "sprints" && route.sprint) return t("ui.sprint.3", { id: route.sprint });
  if (route.name === "home" && route.newCard) return t("ui.new.card");
  return null;
}

export function MobileTopBar({
  route,
  project,
  onPalette,
  onProfile,
}: {
  route: Route;
  project: Project | null;
  onPalette: () => void;
  onProfile: () => void;
}) {
  const profile = useProfile();
  const attention = useAttention();
  const detail = isMobileDetailRoute(route);
  const title = routeTitle(route);
  const avatar = profile ? initials(profile.name, profile.email).slice(0, 2) : "…";
  const attentionScreen = !detail && route.name === "attention";

  return (
    <header className="mobile-topbar flex h-14 shrink-0 items-center gap-1 border-b border-line bg-bg px-2 pt-[env(safe-area-inset-top)] text-text md:hidden">
      {detail ? (
        <button
          type="button"
          className="mobile-touch grid size-11 shrink-0 place-items-center rounded-xl text-text-2"
          aria-label={t("ui.back")}
          onClick={() => navigate(backHref(route))}
        >
          <DsIcon name="chev" size={22} />
        </button>
      ) : attentionScreen ? null : (
        <Link to={href.projects()} className="flex shrink-0 items-center px-1.5" aria-label={t("ui.orch.studio")}>
          <img src="/orch-logo.png" alt="" className="block h-5 w-auto" height={20} width={80} />
        </Link>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center leading-tight">
        {attentionScreen && (
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[16px] font-semibold text-text">{t("ui.needs.you")}</span>
            {attention.total > 0 && <StatusChip tone="you">{attention.total}</StatusChip>}
          </div>
        )}
        {detail && title && <span className="truncate text-[16px] font-semibold text-text">{title}</span>}
        {!detail && !attentionScreen && project && (
          <span className="truncate text-[13px] font-semibold text-text">{project.name}</span>
        )}
        {!detail && !attentionScreen && !project && route.name === "projects" && (
          <span className="truncate text-[13px] font-semibold text-text">{t("ui.projects")}</span>
        )}
      </div>
      <button
        type="button"
        className="mobile-touch grid size-11 shrink-0 place-items-center rounded-xl border border-line-2 bg-transparent text-text-2"
        aria-label={t("ui.search")}
        onClick={onPalette}
      >
        <DsIcon name="search" size={22} />
      </button>
      <button
        type="button"
        className="mobile-touch relative grid size-11 shrink-0 place-items-center rounded-xl border border-line-2 bg-transparent text-text-2"
        aria-label={t("ui.notifications")}
        onClick={() => navigate(href.notifications())}
      >
        <DsIcon name="bell" size={22} />
      </button>
      <button
        type="button"
        className="mobile-touch grid size-11 shrink-0 place-items-center rounded-xl bg-transparent text-[#c4b5fd]"
        aria-label={t("ui.profile")}
        onClick={onProfile}
      >
        <span className="grid size-8 place-items-center rounded-full border border-white bg-transparent text-[12px] font-semibold text-[#c4b5fd]">
          {avatar}
        </span>
      </button>
    </header>
  );
}

const TAB_DEF: {
  id: MobileTabId;
  labelKey: "ui.home" | "ui.needs.you" | "ui.board" | "ui.sprints" | "ui.shell.more";
  icon: DsIconName;
}[] = [
  { id: "home", labelKey: "ui.home", icon: "home" },
  { id: "attention", labelKey: "ui.needs.you", icon: "hand" },
  { id: "board", labelKey: "ui.board", icon: "split" },
  { id: "sprints", labelKey: "ui.sprints", icon: "calendar" },
  { id: "more", labelKey: "ui.shell.more", icon: "list" },
];

function tabHref(id: MobileTabId, pid: string | null): string {
  switch (id) {
    case "home":
      return href.projects();
    case "attention":
      return href.attention();
    case "board":
      return pid ? href.home(pid) : href.projects();
    case "sprints":
      return pid ? href.sprints(pid) : href.projects();
    case "more":
      return "#more";
    default:
      return href.projects();
  }
}

export function MobileBottomTabBar({
  route,
  onMore,
  moreOpen = false,
}: {
  route: Route;
  onMore: () => void;
  moreOpen?: boolean;
}) {
  const projects = useProjects();
  const attention = useAttention();
  const pid = resolveProjectId(route, projects);
  const active = mobileTabForRoute(route);
  const waiting = attention.total;

  if (isMobileDetailRoute(route)) return null;

  return (
    <nav
      className="mobile-tabbar mobile-tabbar-cols fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-rail px-0.5 pb-[env(safe-area-inset-bottom)] pt-0.5 md:hidden"
      aria-label={t("ui.main.navigation")}
    >
      {TAB_DEF.map((tab) => {
        const isMore = tab.id === "more";
        const on = isMore ? moreOpen : active === tab.id;
        const isAttention = tab.id === "attention";
        const inner = (
          <>
            <span className={cnTabIcon(on, isMore, isAttention)}>
              <DsIcon name={tab.icon} size={22} />
              {tab.id === "attention" && waiting > 0 && (
                <span className="mobile-tab-badge">{waiting > 9 ? "9+" : waiting}</span>
              )}
            </span>
            <span className={cnTabLabel(isAttention)}>{t(tab.labelKey)}</span>
          </>
        );
        if (isMore) {
          return (
            <button key={tab.id} type="button" className={cnTabRoot(on)} aria-expanded={moreOpen} onClick={onMore}>
              {inner}
            </button>
          );
        }
        return (
          <Link key={tab.id} to={tabHref(tab.id, pid)} className={cnTabRoot(on)} aria-current={on ? "page" : undefined}>
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}

function cnTabRoot(on: boolean) {
  return [
    "mobile-touch flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5",
    on ? "font-semibold text-[#c4b5fd]" : "text-faint",
  ].join(" ");
}

function cnTabLabel(attention: boolean) {
  const base = "w-full text-center text-[12px] font-medium leading-[14px] tracking-[-0.02em]";
  if (attention) return `${base} whitespace-nowrap px-0`;
  return `${base} min-w-0 truncate px-0.5`;
}

function cnTabIcon(on: boolean, isMore?: boolean, attention?: boolean) {
  const width = attention ? "max-w-[5.75rem]" : "max-w-[4.25rem]";
  if (isMore && on) {
    return `relative grid h-[30px] w-full ${width} place-items-center rounded-[10px] text-[#c4b5fd]`;
  }
  return [
    `relative grid h-[30px] w-full ${width} place-items-center rounded-[10px]`,
    on ? "bg-[#c4b5fd22] text-[#c4b5fd]" : "",
  ].join(" ");
}

export function MobileNewCardFab({ route, pid }: { route: Route; pid: string | null }) {
  if (!showMobileFab(route, pid)) return null;
  return (
    <Link
      to={href.newCard(pid!)}
      className="mobile-fab fixed right-4 z-30 inline-flex h-[52px] items-center gap-2 rounded-[14px] bg-gradient-to-br from-[#6c57ff] to-[#4e61ff] px-4 text-[15px] font-semibold text-white shadow-[0_10px_26px_-8px_#6d5cffcc] max-md:bottom-[calc(110px+env(safe-area-inset-bottom))] md:hidden"
    >
      <DsIcon name="plus" size={20} className="text-white" />
      {t("ui.new.card")}
    </Link>
  );
}

export function TabletNavRail({ route }: { route: Route }) {
  const projects = useProjects();
  const attention = useAttention();
  const pid = resolveProjectId(route, projects);
  const { board } = useBoard(pid ?? undefined);
  const waiting = board.filter((c) => pendingDecision(c)).length;
  const attentionTotal = attention.total;

  const item = (to: string, label: string, icon: DsIconName, on: boolean, badge?: number) => (
    <Link
      to={to}
      className={[
        "tablet-rail-btn mobile-touch relative grid size-[52px] place-items-center rounded-xl text-muted",
        on ? "bg-raised text-text" : "",
      ].join(" ")}
      aria-label={label}
      aria-current={on ? "page" : undefined}
    >
      <DsIcon name={icon} size={22} />
      {!!badge && <span className="mobile-tab-badge">{badge > 9 ? "9+" : badge}</span>}
    </Link>
  );

  return (
    <nav
      className="tablet-rail hidden w-[72px] shrink-0 flex-col items-center gap-1.5 border-r border-line bg-rail py-2.5 max-lg:md:flex lg:hidden"
      aria-label={t("ui.main.navigation")}
    >
      <Link to={pid ? href.home(pid) : "/"} className="mb-1" aria-label={t("ui.orch.studio")}>
        <OrchMark size={34} />
      </Link>
      <span className="my-0.5 h-px w-7 bg-line-2" aria-hidden />
      {item(href.projects(), t("ui.projects"), "folder", route.name === "projects")}
      {pid &&
        item(
          href.home(pid),
          t("ui.home.and.cards"),
          "home",
          route.name === "home" || route.name === "card" || route.name === "review" || route.name === "live",
          waiting,
        )}
      {item(href.attention(), t("ui.needs.you"), "hand", route.name === "attention", attentionTotal)}
      {pid && item(href.home(pid), t("ui.board"), "split", route.name === "home" && !route.newCard)}
      {pid && item(href.sprints(pid), t("ui.sprints"), "flag", route.name === "sprints")}
      {pid && item(href.sessions(pid), t("ui.sessions.with.the.agent"), "chat", route.name === "sessions")}
      {pid && item(href.knowledge(pid), t("ui.project.knowledge"), "book", route.name === "knowledge")}
      {pid && item(href.files(pid), t("ui.project.files"), "branch", route.name === "files")}
      <span className="mt-auto" />
      {item(href.terminal(), t("ui.terminal"), "term", route.name === "terminal")}
    </nav>
  );
}

export function MobileMoreSheet({
  open,
  onClose,
  project,
}: {
  open: boolean;
  onClose: () => void;
  project: Project | null;
}) {
  const openSettings = useChromeStore((s) => s.openSettings);
  const pid = project?.id;

  const row = (icon: DsIconName, label: string, to: string) => (
    <Link
      to={to}
      className="flex min-h-11 items-center gap-3 border-b border-line py-2 text-[14.5px] font-semibold text-text-2 last:border-0"
      onClick={onClose}
    >
      <DsIcon name={icon} size={18} className="text-muted" />
      {label}
    </Link>
  );

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={t("ui.shell.more")}>
      {pid && (
        <>
          <p className="mb-2 text-[12.5px] font-medium text-muted">{project?.name}</p>
          <div className="mb-4 rounded-[14px] border border-line bg-panel px-3">
            {row("chat", t("ui.sessions.with.the.agent"), href.sessions(pid))}
            {row("book", t("ui.project.knowledge"), href.knowledge(pid))}
            {row("branch", t("ui.project.files"), href.files(pid))}
            {row("term", t("ui.terminal"), href.terminal())}
            {row("pulse", t("ui.project.health"), href.doctor(pid))}
          </div>
        </>
      )}
      <p className="mb-2 text-[12.5px] font-medium text-muted">{t("ui.shell.section.general")}</p>
      <div className="rounded-[14px] border border-line bg-panel px-3">
        {row("bell", t("ui.notifications"), href.notifications())}
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 border-b border-line py-2 text-left text-[14.5px] font-semibold text-text-2"
          onClick={() => {
            onClose();
            openSettings("ui");
          }}
        >
          <DsIcon name="gear" size={18} className="text-muted" />
          {t("ui.settings")}
        </button>
      </div>
    </Sheet>
  );
}

export function MobileContentChrome({ children, route }: { children: ReactNode; route: Route }) {
  const showTabs = !isMobileDetailRoute(route);
  return (
    <main
      className={[
        "content min-h-0 flex-1 overflow-auto",
        showTabs ? "max-md:pb-[calc(72px+env(safe-area-inset-bottom))]" : "",
      ].join(" ")}
    >
      {children}
    </main>
  );
}
