import { HintLayer } from "./components/hint.tsx";
import { TerminalPage } from "./pages/Terminal.tsx";
import { t as tr } from "./i18n/index.ts";
import { useEffect, useState, type ReactNode } from "react";
import { Toasts } from "./components/common.tsx";
import { HealthPage } from "./components/health.tsx";
import { SprintPage, SprintsPage } from "./pages/Sprints.tsx";
import {
  Palette,
  Rail,
  SettingsDialog,
  StatusBar,
  TopBar,
  useOpenTabs,
  type SettingsSection,
} from "./components/shell.tsx";
import { AboutDialog } from "./components/update.tsx";
import { useNewShortcuts } from "./components/new-menu.tsx";
import { useStudio, useStudioState } from "./context.tsx";
import { CardPage } from "./pages/CardPage.tsx";
import { KnowledgePage } from "./pages/Knowledge.tsx";
import { SessionsPage } from "./pages/Sessions.tsx";
import { FilesPage } from "./pages/Files.tsx";
import { HomePage } from "./pages/Home.tsx";
import { ProjectsPage } from "./pages/Projects.tsx";
import { href, navigate, routePid, useRoute } from "./router.tsx";
import { Empty } from "./components/common.tsx";
import { usePrefs } from "./prefs.ts";

export function App() {
  const studio = useStudio();
  const route = useRoute();
  const projects = useStudioState((s) => s.projects);
  const [palette, setPalette] = useState(false);
  const [settings, setSettings] = useState<SettingsSection | null>(null);
  const [about, setAbout] = useState(false);
  const { lang } = usePrefs();
  const [tabs, closeTab] = useOpenTabs(route);
  const pid = routePid(route);
  const project = pid ? (projects.find((p) => p.id === pid) ?? null) : null;
  useNewShortcuts(project?.initialized ? project.id : null);

  useEffect(() => {
    void studio.loadProjects();
    void studio.loadSession();
  }, [studio]);
  const health = useStudioState((s) => (project ? s.health[project.id] : undefined));
  const locked = useStudioState((s) => s.locked);
  useEffect(() => {
    void studio.loadProfile(project?.id ?? null);
  }, [project?.id]);
  useEffect(() => {
    if (project?.initialized) void studio.loadHealth(project.id);
  }, [project?.id, project?.initialized, locked]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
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

  let page: ReactNode;
  if (route.name === "projects") page = <ProjectsPage />;
  else if (route.name === "terminal") page = <TerminalPage journal={route.journal} term={route.term} />;
  else if (project && project.initialized && health && !health.ok)
    page = <HealthPage project={project} health={health} />;
  else if (!project)
    page = projects.length ? (
      <div className="page">
        <Empty
          fill
          icon="folder"
          title={tr("Projeto não encontrado")}
          action={
            <button className="btn" onClick={() => navigate("/")}>
              {tr("Ver projetos")}
            </button>
          }
        />
      </div>
    ) : (
      <div className="page">
        <Empty fill icon="spinner" title={tr("Carregando…")} />
      </div>
    );
  else if (route.name === "home") page = <HomePage project={project} newCard={route.newCard} sprint={route.sprint} />;
  else if (route.name === "sprints")
    page = route.sprint ? <SprintPage project={project} id={route.sprint} /> : <SprintsPage project={project} />;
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
  else
    page = <CardPage key={route.card} project={project} cardId={route.card} screen={route.screen} step={route.step} />;

  return (
    <div className="app" key={lang}>
      <Rail route={route} onSettings={(section) => setSettings(section ?? "profile")} onAbout={() => setAbout(true)} />
      <div className="main">
        <TopBar
          route={route}
          project={project}
          tabs={tabs}
          closeTab={closeTab}
          onPalette={() => setPalette(true)}
          onProfile={() => setSettings("profile")}
        />
        <main className="content">{page}</main>
        <StatusBar project={project} onAbout={() => setAbout(true)} />
      </div>
      {palette && (
        <Palette
          project={project}
          onClose={() => setPalette(false)}
          onSettings={() => {
            setPalette(false);
            setSettings("profile");
          }}
        />
      )}
      {settings && (
        <SettingsDialog
          pid={project?.id ?? null}
          projectName={project?.name}
          section={settings}
          onClose={() => setSettings(null)}
        />
      )}
      {about && <AboutDialog onClose={() => setAbout(false)} />}
      <Toasts />
      <HintLayer />
    </div>
  );
}
