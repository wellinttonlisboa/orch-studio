import { HintLayer } from "./components/hint.tsx";
import { TerminalPage } from "./pages/Terminal.tsx";
import { t } from "./i18n/index.ts";
import { useEffect, type ReactNode } from "react";
import { ToastStack } from "./components/toast-stack.tsx";
import { DoctorPage } from "./pages/doctor/index.ts";
import { SprintDetailPage, SprintsListPage } from "./pages/sprints/index.ts";
import { Rail, StatusBar, TopBar, useOpenTabs } from "./components/shell.tsx";
import { SettingsDialog } from "./pages/settings/index.ts";
import { SettingsMobilePage } from "./pages/settings/SettingsMobilePage.tsx";
import { CommandPaletteDialog } from "./components/command-palette/index.ts";
import { AboutDialog } from "./overlays/about-dialog.tsx";
import { useNewShortcuts } from "./components/new-menu.tsx";
import {
  useEnsureProfile,
  useEnsureProjectHealth,
  useLocked,
  usePrefetchSession,
  useProjects,
  useProjectsQuery,
  useProjectHealth,
} from "./context.tsx";
import { pageClassName } from "../shared/ui/ds/layout.tsx";
import { cn } from "../shared/lib/cn.ts";
import { shellMainClassName, studioAppShellClassName } from "../shared/ui/ds/shell-chrome.tsx";
import { CardPage } from "./pages/CardPage.tsx";
import { KnowledgePage } from "./pages/Knowledge.tsx";
import { SessionsPage } from "./pages/Sessions.tsx";
import { FilesPage } from "./pages/Files.tsx";
import { HomePage } from "./pages/Home.tsx";
import { ProjectsPage } from "./pages/Projects.tsx";
import { ConnectionErrorSplash } from "./splash/ConnectionErrorSplash.tsx";
import { href, navigate, routePid, useRoute } from "./router/index.ts";
import { Empty } from "./components/common.tsx";
import { ProjectNotFoundPage } from "./pages/project/ProjectNotFoundPage.tsx";
import { usePrefs } from "./prefs.ts";
import { useChromeStore } from "./chrome-store.ts";
import { NotificationsPage } from "./pages/notifications/index.ts";
import { AttentionPage } from "./pages/attention/index.ts";
import {
  MobileBottomTabBar,
  MobileContentChrome,
  MobileNewCardFab,
  MobileTopBar,
  TabletNavRail,
} from "./shell/mobile-chrome.tsx";
import { MoreMobilePage } from "./shell/MoreMobilePage.tsx";
import { PwaChrome } from "../pwa/PwaChrome.tsx";
import { PairingDialog } from "./pairing/PairingDialog.tsx";
import { MobileConnectionGate } from "./connection/MobileConnectionGate.tsx";

export function StudioApp() {
  const route = useRoute();
  const projects = useProjects();
  const projectsQuery = useProjectsQuery();
  const { lang } = usePrefs();
  const [tabs, closeTab] = useOpenTabs(route);
  const pid = routePid(route);
  const project = pid ? (projects.find((p) => p.id === pid) ?? null) : null;
  useNewShortcuts(project?.initialized ? project.id : null);

  usePrefetchSession();
  useEnsureProfile(project?.id ?? null);
  useEnsureProjectHealth(project?.initialized ? project.id : null);
  const health = useProjectHealth(project?.id);
  const locked = useLocked();

  const palette = useChromeStore((s) => s.palette);
  const settings = useChromeStore((s) => s.settings);
  const about = useChromeStore((s) => s.about);
  const openSettings = useChromeStore((s) => s.openSettings);
  const closeSettings = useChromeStore((s) => s.closeSettings);
  const openAbout = useChromeStore((s) => s.openAbout);
  const closeAbout = useChromeStore((s) => s.closeAbout);
  const openPalette = useChromeStore((s) => s.openPalette);
  const closePalette = useChromeStore((s) => s.closePalette);
  const togglePalette = useChromeStore((s) => s.togglePalette);
  const setNotificationsOpen = useChromeStore((s) => s.setNotificationsOpen);
  const pairingOpen = useChromeStore((s) => s.pairingOpen);
  const closePairing = useChromeStore((s) => s.closePairing);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        togglePalette();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [togglePalette]);

  useEffect(() => {
    if (route.name !== "settings") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      if (mq.matches) openSettings(route.section ?? undefined);
      else closeSettings();
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [route, openSettings, closeSettings]);

  useEffect(() => {
    if (route.name === "notifications") setNotificationsOpen(true);
  }, [route.name, setNotificationsOpen]);

  useEffect(() => {
    if (route.name === "splash") {
      navigate(href.projects(), true);
    }
  }, [route.name]);

  useEffect(() => {
    if (
      route.name === "projects" &&
      projects.length === 1 &&
      projects[0]?.initialized &&
      !sessionStorage.getItem("orch-studio-seen")
    ) {
      sessionStorage.setItem("orch-studio-seen", "1");
      navigate(href.home(projects[0].id), true);
    }
  }, [route.name, projects]);

  useEffect(() => {
    if (locked) {
      /* recarrega health via query quando o servidor devolve 423 */
    }
  }, [locked, project?.id]);

  const projectShell = pid && project;
  const showDoctor =
    projectShell && project.initialized && (route.name === "doctor" || (health !== undefined && !health.ok));

  let page: ReactNode;
  if (route.name === "more") {
    page = <MoreMobilePage project={project} />;
  } else if (route.name === "not-found") {
    page = <ProjectNotFoundPage kind="page" />;
  } else if (route.name === "connection-error") {
    return <ConnectionErrorSplash />;
  } else if (route.name === "attention") {
    page = <AttentionPage />;
  } else if (route.name === "notifications") {
    page = <NotificationsPage />;
  } else if (route.name === "settings") {
    page = (
      <>
        <div className="hidden lg:contents">
          <ProjectsPage />
        </div>
        <SettingsMobilePage section={route.section} pid={project?.id ?? null} />
      </>
    );
  } else if (route.name === "projects") {
    page =
      projectsQuery.isPending || (projectsQuery.isFetching && !projects.length) ? (
        <div className={pageClassName()}>
          <Empty fill icon="spinner" title={t("ui.splash.step.load.projects")} />
        </div>
      ) : (
        <ProjectsPage />
      );
  } else if (route.name === "terminal") page = <TerminalPage journal={route.journal} term={route.term} />;
  else if (route.name === "sprints" && !route.pid)
    // Sprints are global: the page opens with no project selected.
    page = route.sprint ? <SprintDetailPage project={null} id={route.sprint} /> : <SprintsListPage project={null} />;
  else if (pid && (projectsQuery.isPending || (projectsQuery.isFetching && !projects.length)))
    page = (
      <div className={pageClassName()}>
        <Empty fill icon="spinner" title={t("ui.loading")} />
      </div>
    );
  else if (project && !project.exists) page = <ProjectNotFoundPage kind="moved" pid={pid} project={project} />;
  else if (pid && !project) page = <ProjectNotFoundPage kind="broken" pid={pid} project={null} />;
  else if (showDoctor && project) page = <DoctorPage project={project} />;
  else if (!project)
    page = (
      <div className={pageClassName()}>
        <Empty fill icon="spinner" title={t("ui.loading")} />
      </div>
    );
  else if (route.name === "home") page = <HomePage project={project} newCard={route.newCard} sprint={route.sprint} />;
  else if (route.name === "sprints")
    page = route.sprint ? (
      <SprintDetailPage project={project} id={route.sprint} />
    ) : (
      <SprintsListPage project={project} />
    );
  else if (route.name === "files") page = <FilesPage project={project} path={route.path} git={route.git} />;
  else if (route.name === "knowledge") page = <KnowledgePage project={project} tab={route.tab} />;
  else if (route.name === "sessions")
    page = <SessionsPage key={project.id} project={project} session={route.session} />;
  else if (route.name === "live")
    page = <CardPage key={route.card} project={project} cardId={route.card} screen={null} step={null} live />;
  else if (route.name === "review")
    page = (
      <CardPage
        key={route.card}
        project={project}
        cardId={route.card}
        screen={null}
        step={null}
        review={{ section: route.section, layer: route.layer, file: route.file }}
      />
    );
  else if (route.name === "card")
    page = <CardPage key={route.card} project={project} cardId={route.card} screen={route.screen} step={route.step} />;
  else page = <HomePage project={project} newCard={false} sprint={null} />;

  const shellPid = routePid(route);

  return (
    <div className={studioAppShellClassName()} data-testid="studio-app-shell" key={lang}>
      <div className="hidden shrink-0 lg:block" data-testid="desktop-shell-topbar-slot">
        <TopBar
          route={route}
          project={project}
          tabs={tabs}
          closeTab={closeTab}
          onPalette={openPalette}
          onProfile={() => openSettings("profile")}
          onSettings={(section) => openSettings(section)}
        />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        <div className="hidden lg:contents">
          <Rail route={route} />
        </div>
        <TabletNavRail route={route} />
        <div className={cn(shellMainClassName(), "flex flex-col max-lg:max-h-dvh")}>
          <div className="max-md:hidden lg:hidden">
            <TopBar
              route={route}
              project={project}
              tabs={tabs}
              closeTab={closeTab}
              onPalette={openPalette}
              onProfile={() => openSettings("profile")}
              onSettings={(section) => openSettings(section)}
            />
          </div>
          <MobileTopBar
            route={route}
            project={project}
            onPalette={openPalette}
            onProfile={() => openSettings("profile")}
          />
          <MobileContentChrome route={route}>
            <MobileConnectionGate>{page}</MobileConnectionGate>
          </MobileContentChrome>
          <MobileBottomTabBar route={route} />
          <MobileNewCardFab route={route} pid={shellPid} />
        </div>
      </div>
      <div className="hidden shrink-0 lg:block" data-testid="desktop-shell-statusbar-slot">
        <StatusBar project={project} onAbout={openAbout} />
      </div>
      {palette && (
        <CommandPaletteDialog
          project={project}
          onClose={closePalette}
          onSettings={() => {
            closePalette();
            openSettings("ui");
          }}
        />
      )}
      {settings && <SettingsDialog pid={project?.id ?? null} section={settings} onClose={closeSettings} />}
      {about && <AboutDialog onClose={closeAbout} />}
      {pairingOpen && <PairingDialog onClose={closePairing} />}
      <ToastStack />
      <HintLayer />
      <PwaChrome />
    </div>
  );
}
