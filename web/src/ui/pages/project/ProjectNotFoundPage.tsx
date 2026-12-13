import { useMemo, useState } from "react";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";
import type { Project, ProjectSummary } from "../../../domain/project.ts";
import { useProjects, useProjectsQuery, useStudio, useStudioState, useSummariesMap } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";

const HUES: [string, string][] = [
  ["#7c6cff", "#5b6cff"],
  ["#38bdf8", "#0ea5e9"],
  ["#34d399", "#10b981"],
  ["#f472b6", "#ec4899"],
  ["#fbbf24", "#f59e0b"],
];

function hue(name: string): [string, string] {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}

export type ProjectNotFoundKind = "page" | "broken" | "moved";

export type ProjectNotFoundPageProps = {
  kind: ProjectNotFoundKind;
  pid?: string | null;
  project?: Project | null;
};

function pickSubline(p: Project, summary: ProjectSummary | undefined): string {
  if (!p.initialized) return t("ui.not.an.orch.project.yet");
  if (!summary) return p.path;
  const open = summary.open;
  if (open === 0) return t("ui.project.not.found.pick.no.open.cards");
  if (summary.waiting > 0) {
    return t("ui.project.not.found.pick.cards.waiting", { open, waiting: summary.waiting });
  }
  return t("ui.project.not.found.pick.cards.only", { open });
}

export function ProjectNotFoundPage({ kind, pid, project }: ProjectNotFoundPageProps) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const projects = useProjects();
  const projectsQuery = useProjectsQuery();
  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<{ path: string; name: string; reason: string }[] | null>(null);

  const movedProject = kind === "moved" ? project : (projects.find((p) => p.id === pid) ?? null);
  const displayName = movedProject?.name ?? pid ?? "";

  const pickIds = useMemo(
    () =>
      projects
        .filter((p) => p.exists && p.id !== pid && (kind === "broken" || kind === "page" || p.id !== movedProject?.id))
        .map((p) => p.id),
    [projects, pid, kind, movedProject?.id],
  );
  const summaries = useSummariesMap(pickIds.filter((id) => projects.find((p) => p.id === id)?.initialized ?? false));

  const showMoved = kind === "moved" && movedProject;
  const showBroken = kind === "broken" || kind === "page";
  const showSearch = searching && movedProject;

  const title = showSearch
    ? t("ui.project.not.found.searching.title", { name: displayName })
    : showBroken
      ? kind === "page"
        ? t("ui.page.not.found")
        : t("ui.project.not.found.link.title")
      : t("ui.project.not.found.folder.title", { name: displayName });

  const body = showSearch
    ? t("ui.project.not.found.searching.body")
    : showBroken
      ? kind === "page"
        ? t("ui.page.not.found.2")
        : t("ui.project.not.found.link.body")
      : null;

  const startLocate = async () => {
    if (!movedProject) return;
    setSearching(true);
    setCandidates(null);
    try {
      const res = await studio.locateProject(movedProject.id);
      setCandidates(res.candidates.map((c) => ({ path: c.path, name: c.name, reason: c.reason })));
    } catch {
      setCandidates([]);
    }
  };

  const onRelocate = async (path: string) => {
    if (!movedProject) return;
    const updated = await studio.relocateProject(movedProject.id, path);
    if (updated) navigate(href.home(updated.id));
  };

  const onForget = async () => {
    if (!movedProject) return;
    await studio.forgetProject(movedProject.id);
    navigate(href.projects());
  };

  if (kind !== "page" && pid && projectsQuery.isPending) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <span className="text-[13px] text-muted">{t("ui.loading")}</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4 md:p-6">
      <div
        className={cn(
          "flex w-full max-w-[560px] flex-col items-center gap-3.5 rounded-2xl border border-line bg-panel px-5 py-7 text-center sm:px-7",
        )}
      >
        <span
          className={cn(
            "grid size-14 place-items-center rounded-2xl border",
            showSearch ? "border-agent/30 bg-agent/10 text-agent-ink" : "border-line-2 bg-raised text-muted",
          )}
        >
          <DsIcon name={showSearch ? "search" : "alert"} size={26} />
        </span>

        <h1 className="m-0 text-xl font-bold tracking-tight text-text">{title}</h1>
        <p className="m-0 max-w-[440px] text-[13.5px] leading-relaxed text-muted">
          {showMoved && !showSearch ? (
            <>
              {t("ui.project.not.found.folder.body.prefix")}{" "}
              <span className="font-mono text-text-2">{movedProject?.path}</span>
              {t("ui.project.not.found.folder.body.suffix")}
            </>
          ) : (
            body
          )}
        </p>

        {showMoved && !showSearch && (
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="ghost" size={36} type="button" onClick={() => void onForget()}>
              {t("ui.remove.from.list.deletes.nothing")}
            </Button>
            <Button variant="neutral" size={36} icon="folder" type="button" onClick={() => navigate(href.projects())}>
              {t("ui.project.not.found.back.to.projects")}
            </Button>
            <Button variant="primary" size={36} icon="search" type="button" onClick={() => void startLocate()}>
              {t("ui.locate.folder.ellipsis")}
            </Button>
          </div>
        )}

        {showSearch && (
          <div className="flex w-full flex-col gap-2 text-left">
            {candidates === null ? (
              <>
                <Skeleton className="h-12 w-full rounded-xl" />
                <Skeleton className="h-12 w-full rounded-xl" />
              </>
            ) : candidates.length === 0 ? (
              <p className="text-center text-[13px] text-muted">{t("ui.project.not.found.searching.empty")}</p>
            ) : (
              candidates.map((c) => (
                <button
                  key={c.path}
                  type="button"
                  className="mobile-touch grid h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-line-2 bg-rail px-3 text-left"
                  disabled={busy === "relocate"}
                  onClick={() => void onRelocate(c.path)}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold text-text">{c.name}</span>
                    <span className="block truncate font-mono text-[11.5px] text-faint">{c.path}</span>
                  </span>
                  <span className="truncate text-[12px] text-muted">{c.reason}</span>
                </button>
              ))
            )}
            <div>
              <Button variant="neutral" size={36} type="button" onClick={() => setSearching(false)}>
                {t("ui.cancel")}
              </Button>
            </div>
          </div>
        )}

        {showBroken && !showSearch && pickIds.length > 0 && (
          <div className="flex w-full flex-col gap-2">
            {pickIds.map((id) => {
              const p = projects.find((x) => x.id === id);
              if (!p) return null;
              const [c1, c2] = hue(p.name);
              const sub = pickSubline(p, summaries[id]);
              const waiting = summaries[id]?.waiting ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  className="mobile-touch grid h-12 grid-cols-[28px_minmax(0,1fr)_16px] items-center gap-2.5 rounded-xl border border-line-2 bg-rail px-3 text-left"
                  onClick={() => navigate(p.initialized ? href.home(p.id) : href.projects())}
                >
                  <span
                    className="grid size-7 place-items-center rounded-lg text-[11px] font-bold text-white"
                    style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
                  >
                    {(p.name.slice(0, 2) || "?").toUpperCase()}
                  </span>
                  <span className="min-w-0 truncate text-[13px]">
                    <b className="font-semibold">{p.name}</b>{" "}
                    <span className={waiting > 0 ? "text-you-ink" : "text-faint"}>· {sub}</span>
                  </span>
                  <DsIcon name="chevdown" size={14} className="rotate-[-90deg] text-faint" />
                </button>
              );
            })}
          </div>
        )}

        {showBroken && !showSearch && (
          <Button variant="neutral" size={36} icon="folder" type="button" onClick={() => navigate(href.projects())}>
            {t("ui.see.projects")}
          </Button>
        )}
      </div>
    </div>
  );
}
