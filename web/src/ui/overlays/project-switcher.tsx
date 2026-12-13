import { t as tr } from "../i18n/index.ts";
import type { Project } from "../../domain/project.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { MenuContent, MenuItem, MenuLabel, MenuRoot, MenuSeparator, MenuTrigger } from "../../shared/ui/ds/menu.tsx";
import { href, navigate, useRoute } from "../router/index.ts";
import { OPEN_PROJECT_EVENT } from "../pages/Projects.tsx";
import { useProjects } from "../context.tsx";

export function ProjectSwitcher({ project }: { project: Project | null }) {
  const projects = useProjects();
  const route = useRoute();

  const go = (to: string) => navigate(to);

  return (
    <MenuRoot>
      <MenuTrigger asChild>
        <button
          type="button"
          className="shell-topbar-tab inline-flex h-[34px] max-w-[220px] items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] font-semibold text-text hover:bg-raised/60"
          aria-haspopup="menu"
        >
          <DsIcon name="folder" size={14} className="shrink-0 text-muted" />
          <span className="truncate">{project?.name ?? tr("overlay.project.fallbackTitle")}</span>
          <DsIcon name="chevdown" size={12} className="shrink-0 text-faint" />
        </button>
      </MenuTrigger>
      <MenuContent className="w-[340px]" align="start">
        <MenuLabel>{tr("overlay.project.openList")}</MenuLabel>
        {projects.map((p) => {
          const active = p.id === project?.id;
          return (
            <MenuItem
              key={p.id}
              size="lg"
              disabled={!p.exists}
              onSelect={() => go(p.initialized ? href.home(p.id) : "/")}
              className="grid grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2.5"
            >
              <span className={`grid place-items-center ${active ? "text-ok-ink" : "text-muted"}`}>
                <DsIcon name={active ? "check" : "folder"} size={15} />
              </span>
              <span className="min-w-0">
                <span className={`block truncate text-[13px] ${active ? "font-semibold" : "font-medium"}`}>
                  {p.name}
                </span>
                <span className="block truncate font-mono text-[11.5px] text-faint">
                  {!p.exists ? `${p.path} · ${tr("overlay.project.folderNotFound")}` : p.path}
                </span>
              </span>
              {p.branch ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11.5px] text-muted">
                  <DsIcon name="branch" size={12} />
                  {p.branch}
                </span>
              ) : (
                <span />
              )}
            </MenuItem>
          );
        })}
        {!projects.length && <p className="px-2.5 py-1.5 text-[12.5px] text-faint">{tr("overlay.project.noneOpen")}</p>}
        <MenuSeparator />
        <MenuItem
          onSelect={() => {
            if (route.name === "projects") window.dispatchEvent(new Event(OPEN_PROJECT_EVENT));
            else navigate("/?open=1");
          }}
        >
          <DsIcon name="plus" size={16} />
          {tr("overlay.project.openAnother")}
        </MenuItem>
        {route.name !== "projects" && (
          <MenuItem onSelect={() => go("/")}>
            <DsIcon name="folder" size={16} />
            {tr("overlay.project.viewAll")}
          </MenuItem>
        )}
      </MenuContent>
    </MenuRoot>
  );
}
