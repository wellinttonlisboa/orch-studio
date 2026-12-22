import { initials } from "../../../domain/profile.ts";
import type { AttentionItem } from "../../../domain/attention.ts";
import { decisionsForHome } from "../../../domain/attention.ts";
import {
  costChange,
  FIRST_RUN_STEPS,
  type FirstRun,
  projectSetupDone,
  type ProjectSetupDone,
  homeFilterMatch,
  homeStrip,
  homeStripRank,
  involves,
  type FolderListing,
  type HomeSituationFilter,
  type HomeStrip,
  type Project,
  type ProjectSummary,
} from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { ClearFiltersButton } from "../../../shared/ui/ds/clear-filters-button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { ControlBar } from "../../components/control-bar.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusFilter } from "../../../shared/ui/ds/status-filter.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { avatarClassName } from "../../../shared/ui/ds/avatar.tsx";
import { inlineChipClassName } from "../../../shared/ui/ds/inline-chip.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { cardListClassName } from "../../../shared/ui/ds/surface.tsx";
import { selectedClassName } from "../../../shared/ui/ds/selected.ts";
import { cn } from "../../../shared/lib/cn.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { OrchMark } from "../../../shared/ui/icons/index.ts";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CreateRagDialog } from "../knowledge/CreateRagDialog.tsx";
import { summaryQueryOptions } from "../../../infrastructure/query/options.ts";
import {
  useAttention,
  useHealthMap,
  useProfile,
  useProjectHealth,
  useProjectsQuery,
  useStudio,
  useStudioState,
  useSummariesMap,
} from "../../context.tsx";
import { Dialog, DialogAttachedField, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { ProjectCardMenu } from "../../overlays/project-card-menu.tsx";
import { HealthDialog } from "../doctor/index.ts";
import { Spark } from "../../components/spark.tsx";
import { money, t, type I18nKey } from "../../i18n/index.ts";

import { href, navigate } from "../../router/index.ts";
import { WORD } from "../../words.ts";
import { HOME_LEGEND, ORDER_KEY, STRIP_COLOR, VIEW_KEY } from "./constants.ts";
import { HomeAttentionQueue } from "./HomeAttentionQueue.tsx";
import { HomeKpiStrip } from "./HomeKpiStrip.tsx";
import { HomeMobileLayout } from "./HomeMobileLayout.tsx";

export const OPEN_PROJECT_EVENT = "orch:open-project";

type HomeView = "grid" | "list";
type HomeOrder = "priority" | "recent" | "name";

const HUES = [
  ["#8b7bff", "#5b6cff"],
  ["#60a5fa", "#2563eb"],
  ["#4ade80", "#16a34a"],
  ["#f472b6", "#db2777"],
  ["#22d3ee", "#0891b2"],
  ["#fbbf24", "#d97706"],
] as const;

/** The four first-run steps, in order: open the repository folder, start the project, first sprint, first card. */
const ONBOARD_STEPS: readonly { icon: DsIconName; titleKey: I18nKey; detailKey: I18nKey }[] = [
  { icon: "folder", titleKey: "ui.onboard.open.repo.title", detailKey: "ui.onboard.open.repo.detail" },
  { icon: "sparkle", titleKey: "ui.onboard.start.project.title", detailKey: "ui.onboard.start.project.detail" },
  { icon: "flag", titleKey: "ui.onboard.first.sprint.title", detailKey: "ui.onboard.first.sprint.detail" },
  { icon: "card", titleKey: "ui.onboard.first.card.title", detailKey: "ui.onboard.first.card.detail" },
];

function hue(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}

function greetingName(profileName: string | undefined) {
  const h = new Date().getHours();
  const key = h < 12 ? "ui.greeting.morning" : h < 18 ? "ui.greeting.afternoon" : ("ui.greeting.evening" as const);
  const name = profileName?.trim() || t("ui.greeting.you");
  return t(key, { name });
}

function stripTone(strip: HomeStrip): StatusTone {
  if (strip === "you") return "you";
  if (strip === "bad" || strip === "gone") return "bad";
  if (strip === "agent") return "agent";
  if (strip === "ok") return "ok";
  return "neutral";
}

function projectTargetHref(
  p: Project,
  s: ProjectSummary | undefined,
  strip: HomeStrip,
  attention: AttentionItem[],
): string | null {
  if (strip === "start" || !p.exists) return null;
  if (strip === "you") return href.home(p.id);
  if (strip === "nosprint") return href.sprints(p.id);
  if (strip === "agent") {
    const card = s?.live?.card;
    return card ? href.live(p.id, card) : href.home(p.id);
  }
  if (strip === "bad") {
    const item = attention.find((it) => it.pid === p.id);
    if (item?.href.startsWith("/")) return item.href;
    if (s?.live?.card) return href.live(p.id, s.live.card);
    return href.doctor(p.id);
  }
  if (strip === "gone") return null;
  return href.home(p.id);
}

function stripLabel(p: Project, strip: HomeStrip, s: ProjectSummary | undefined, doctorPending: number): string {
  if (strip === "you") return t("ui.decisions.need.you", { n: s?.waiting ?? 0 });
  if (strip === "agent") return t("ui.agent.working.agents.working", { n: s?.agents ?? 0 });
  if (strip === "bad")
    return doctorPending > 0
      ? t(doctorPending === 1 ? "ui.1.doctor.issue" : "ui.doctor.issues", { n: doctorPending })
      : t("ui.agent.error.or.blocker");
  if (strip === "nosprint") return t("ui.no.sprint.create.the.next.one");
  if (strip === "start") return p.git ? t("ui.to.start") : t("ui.to.start.no.git");
  if (strip === "gone") return t("ui.folder.not.found.2");
  return t("ui.up.to.date");
}

function subline(p: Project, s?: ProjectSummary) {
  if (!p.initialized || !p.exists) return p.path;
  const sprint = s?.sprint
    ? t("ui.sprint.day.of", { id: s.sprint.id, d: s.sprint.day, n: s.sprint.workingDays })
    : s
      ? t("ui.no.sprint.today")
      : "";
  return [s?.stack, sprint].filter(Boolean).join(" · ") || p.path;
}

function homeSubtitle(badCount: number, waiting: number, youProjects: number, agents: number): string {
  if (badCount > 0) {
    const err = t("ui.home.subtitle.project_agent_error", { n: badCount });
    if (waiting > 0) return `${err} ${t("ui.home.subtitle.decisions_need_you", { n: waiting })}`;
    return err;
  }
  if (waiting > 0) return t("ui.home.subtitle.decisions_in_projects", { waiting, projects: youProjects });
  if (agents > 0) return t("ui.home.subtitle.agents_only", { n: agents });
  return t("ui.home.subtitle.all_clear");
}

export function ProjectsPage() {
  const studio = useStudio();
  const projectsQuery = useProjectsQuery();
  const projects = projectsQuery.data ?? [];
  const profile = useProfile();
  const attention = useAttention();
  const filterRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const initIds = useMemo(() => projects.filter((p) => p.initialized && p.exists).map((p) => p.id), [projects]);
  const summaryQueries = useQueries({
    queries: initIds.map((id) => summaryQueryOptions(studio.api, id)),
  });
  const summariesPending = initIds.length > 0 && summaryQueries.some((q) => !q.data && !q.isError);
  const loading = projectsQuery.isLoading || summariesPending;

  const health = useHealthMap(initIds);
  const summaries = useSummariesMap(initIds);

  const [opening, setOpening] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const showWelcome = !loading && projects.length === 0;
  const [view, setView] = useState<HomeView>(() =>
    typeof localStorage !== "undefined" && localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid",
  );
  const [situation, setSituation] = useState<HomeSituationFilter>("all");
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState<string[]>([]);
  const filterCount = (situation !== "all" ? 1 : 0) + (query.trim() !== "" ? 1 : 0) + team.length;
  const clearFilters = () => {
    setSituation("all");
    setQuery("");
    setTeam([]);
  };
  const [order, setOrder] = useState<HomeOrder>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(ORDER_KEY) : null;
    return saved === "recent" || saved === "name" ? saved : "priority";
  });
  const [openDecision, setOpenDecision] = useState<string | null>(null);

  const pendingOf = (p: Project) => health[p.id]?.pending.length ?? summaries[p.id]?.doctorPending ?? 0;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("open")) {
      setOpening(true);
      navigate(href.projects(), true);
    }
    const ask = () => setOpening(true);
    window.addEventListener(OPEN_PROJECT_EVENT, ask);
    return () => window.removeEventListener(OPEN_PROJECT_EVENT, ask);
  }, []);

  useEffect(() => {
    if (!highlightId) return;
    const el = document.querySelector(`[data-project-card="${highlightId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = window.setTimeout(() => setHighlightId(null), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightId, projects]);

  const pickView = (v: HomeView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* browser */
    }
  };

  const pickOrder = (o: HomeOrder) => {
    setOrder(o);
    try {
      localStorage.setItem(ORDER_KEY, o);
    } catch {
      /* browser */
    }
  };

  const peopleMap = useMemo(() => {
    const developers = new Map<string, string>();
    if (profile?.email) developers.set(profile.email.toLowerCase(), profile.name || profile.email);
    for (const p of projects) if (p.owner && !developers.has(p.owner)) developers.set(p.owner, p.ownerName || p.owner);
    for (const x of Object.values(summaries))
      for (const d of x.developers) if (!developers.has(d.user)) developers.set(d.user, d.name || d.user);
    return [...developers].map(([id, name]) => ({ id, name, initials: initials(name, id) }));
  }, [profile, projects, summaries]);

  const ready = projects.filter((p) => p.initialized && p.exists && p.git);
  const waiting = ready.reduce((n, p) => n + (summaries[p.id]?.waiting ?? 0), 0);
  const agents = ready.reduce((n, p) => n + (summaries[p.id]?.agents ?? 0), 0);
  const openCards = ready.reduce((n, p) => n + (summaries[p.id]?.open ?? 0), 0);
  const costTotal = ready.reduce((n, p) => n + (summaries[p.id]?.cost ?? 0), 0);
  const costBefore = ready.reduce((n, p) => n + (summaries[p.id]?.costBefore ?? 0), 0);
  const costDelta = costBefore > 0 ? Math.round(((costTotal - costBefore) / costBefore) * 100) : null;
  const costDays = [0, 1, 2, 3, 4, 5, 6].map((i) =>
    ready.reduce((n, p) => n + (summaries[p.id]?.costByDay[i] ?? 0), 0),
  );

  const stripOf = (p: Project) => homeStrip(p, summaries[p.id], pendingOf(p));
  const idleOf = (p: Project) => {
    const s = stripOf(p);
    return s === "start" || s === "nosprint" || s === "gone";
  };

  const counts: Record<HomeSituationFilter, number> = {
    all: projects.length,
    you: projects.filter((p) => (summaries[p.id]?.waiting ?? 0) > 0).length,
    bad: projects.filter((p) => stripOf(p) === "bad").length,
    agent: projects.filter((p) => (summaries[p.id]?.agents ?? 0) > 0).length,
    ok: projects.filter((p) => stripOf(p) === "ok").length,
    idle: projects.filter(idleOf).length,
  };

  const decisions = decisionsForHome(attention.items);

  const shown = projects
    .filter((p) => homeFilterMatch(p, summaries[p.id], pendingOf(p), situation))
    .filter((p) => team.length === 0 || team.some((u) => involves(p, summaries[p.id], u)))
    .filter((p) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (order === "name") return a.name.localeCompare(b.name);
      if (order === "priority") return homeStripRank(stripOf(a)) - homeStripRank(stripOf(b));
      return 0;
    });

  const badCount = counts.bad;
  const youProjects = counts.you;
  const subtitle = loading
    ? t("ui.loading.your.projects")
    : showWelcome
      ? t("ui.specify.orchestrate.review.ship")
      : homeSubtitle(badCount, waiting, youProjects, agents);

  const welcomeRun: FirstRun<Project> = { project: null, done: 0 };

  const liveFeed = useMemo(() => {
    const rows: { pid: string; card: string; text: string }[] = [];
    for (const p of ready) {
      const live = summaries[p.id]?.live;
      if (live) rows.push({ pid: p.id, card: live.card, text: live.text });
    }
    return rows.slice(0, 8);
  }, [ready, summaries]);

  const onPageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.key === "/") {
      e.preventDefault();
      filterRef.current?.focus();
    }
    if (e.key.toLowerCase() === "g") pickView(view === "grid" ? "list" : "grid");
    if (e.key.toLowerCase() === "n") setOpening(true);
  };

  const peopleToken =
    team.length > 0
      ? `${t("ui.team")}: ${team.map((id) => peopleMap.find((x) => x.id === id)?.name ?? id).join(", ")}`
      : "";

  const hasSide = !loading && projects.length > 0;

  const onProjectAdded = async (project: Project) => {
    setHighlightId(project.id);
    let summary = summaries[project.id];
    if (project.initialized && project.exists && summary === undefined) {
      summary = (await studio.loadSummary(project.id)) ?? undefined;
    }
    const done = projectSetupDone(project, summary);
    if (done === null) {
      studio.toast("ok", "ui.home.project.added.only", undefined, { name: project.name });
      return;
    }
    const stepKey = ONBOARD_STEPS[done]?.titleKey ?? "ui.onboard.start.project.title";
    studio.toast("ok", "ui.home.project.added", undefined, {
      name: project.name,
      nextStep: t(stepKey),
    });
  };

  const renderProjectCard = (p: Project) => (
    <ProjectCard
      key={p.id}
      project={p}
      summary={summaries[p.id]}
      strip={stripOf(p)}
      attention={attention.items}
      highlighted={highlightId === p.id}
      setupDone={projectSetupDone(p, summaries[p.id])}
    />
  );

  const reviewSequence = () => {
    const first = [...decisions].sort((a, b) => (a.ageSeconds ?? 0) - (b.ageSeconds ?? 0))[0];
    if (first?.href.startsWith("/")) navigate(first.href);
  };

  const mobileLayout = (
    <HomeMobileLayout
      greeting={greetingName(profile?.name)}
      subtitle={subtitle}
      waiting={waiting}
      youProjects={youProjects}
      agents={agents}
      openCards={openCards}
      readyCount={ready.length}
      costTotal={costTotal}
      costDelta={costDelta}
      costDays={costDays}
      decisions={decisions}
      openDecisionId={openDecision}
      onToggleDecision={(id) => setOpenDecision((cur) => (cur === id ? null : id))}
      onReviewSequence={reviewSequence}
      projects={projects}
      summaries={summaries}
      pendingOf={pendingOf}
      stripOf={stripOf}
      situation={situation}
      setSituation={setSituation}
      counts={counts}
      query={query}
      setQuery={setQuery}
      team={team}
      setTeam={setTeam}
      order={order}
      pickOrder={pickOrder}
      view={view}
      pickView={pickView}
      peopleMap={peopleMap}
      filterRef={filterRef}
      onFilterYou={() => setSituation("you")}
      onFilterAgent={() => setSituation("agent")}
      renderProjectCard={renderProjectCard}
    />
  );

  return (
    <div
      ref={pageRef}
      className="home-page flex flex-col gap-5 px-4 pb-10 pt-3 outline-none lg:px-6 lg:pb-10 lg:pt-1.5"
      tabIndex={0}
      onKeyDown={onPageKey}
    >
      <div className="hidden lg:block">
        <PageHead title={greetingName(profile?.name)} sub={subtitle} />
      </div>

      <div
        data-testid="home-desktop"
        className={hasSide ? "home-layout home-layout--side hidden lg:grid" : "home-layout hidden lg:grid"}
      >
        <div className="flex w-full min-w-0 flex-col gap-[18px]">
          {loading ? (
            <HomeLoadingSkeleton />
          ) : showWelcome ? (
            <FirstUseOnboarding run={welcomeRun} onOpen={() => setOpening(true)} />
          ) : (
            <>
              <HomeKpiStrip
                waiting={waiting}
                youProjects={youProjects}
                agents={agents}
                openCards={openCards}
                readyCount={ready.length}
                costTotal={costTotal}
                costDelta={costDelta}
                costDays={costDays}
                onFilterYou={() => setSituation("you")}
                onFilterAgent={() => setSituation("agent")}
              />

              {decisions.length > 0 && (
                <HomeAttentionQueue
                  items={decisions}
                  openId={openDecision}
                  onToggle={(id) => setOpenDecision((cur) => (cur === id ? null : id))}
                  onReviewSequence={reviewSequence}
                />
              )}

              <ControlBar
                filterRow={
                  <>
                    <FilterField
                      inputRef={filterRef}
                      value={query}
                      onValue={setQuery}
                      placeholder={t("ui.search.or.filter")}
                      label={t("ui.search.or.filter.projects")}
                      sections={[
                        {
                          id: "h-ord",
                          title: t("ui.sort.by"),
                          value: order,
                          onChange: (k) => pickOrder(k as HomeOrder),
                          options: [
                            { k: "priority", label: t("ui.sort.the.projects") },
                            { k: "recent", label: t("ui.most.recent") },
                            { k: "name", label: t("ui.name.a.z") },
                          ],
                        },
                      ]}
                      tokens={[
                        ...(team.length ? [{ id: "time", label: peopleToken, onRemove: () => setTeam([]) }] : []),
                        ...(order !== "priority"
                          ? [
                              {
                                id: "ord",
                                label: `${t("ui.order")}: ${order === "recent" ? t("ui.most.recent") : t("ui.name.a.z")}`,
                                onRemove: () => pickOrder("priority"),
                              },
                            ]
                          : []),
                      ]}
                      onClear={() => {
                        clearFilters();
                        pickOrder("priority");
                      }}
                      clearEnabled={filterCount > 0 || order !== "priority"}
                      people={{
                        id: "h-time",
                        title: t("ui.team"),
                        people: peopleMap,
                        selected: team,
                        onChange: setTeam,
                      }}
                    />
                    <LegendButton
                      items={HOME_LEGEND}
                      title={t("ui.color.legend")}
                      foot={t("ui.home.legend.strip.hover")}
                    />
                  </>
                }
                situationRow={
                  <>
                    <StatusFilter
                      label={t("ui.status")}
                      value={situation}
                      onChange={setSituation}
                      items={[
                        { k: "all", label: t("ui.all"), count: counts.all },
                        { k: "you", label: t("ui.needs.you"), count: counts.you },
                        { k: "bad", label: t("ui.with.errors"), count: counts.bad },
                        { k: "agent", label: t("ui.agents.2"), count: counts.agent },
                        { k: "ok", label: t("ui.up.to.date"), count: counts.ok },
                        { k: "idle", label: t("ui.home.legend.neutral.title"), count: counts.idle },
                      ]}
                    />
                    <div className="ml-auto flex">
                      <SegGroup
                        label={t("ui.view.2")}
                        value={view}
                        onChange={pickView}
                        items={[
                          {
                            k: "grid",
                            icon: <DsIcon name="grid" size={16} />,
                            aria: t("ui.view.as.grid"),
                          },
                          {
                            k: "list",
                            icon: <DsIcon name="list" size={16} />,
                            aria: t("ui.view.as.list"),
                          },
                        ]}
                      />
                    </div>
                  </>
                }
              />

              {shown.length === 0 ? (
                <EmptyState
                  icon="search"
                  title={t("ui.no.project.in.this.state")}
                  text={t("ui.adjust.filters.or.clear.the.search")}
                >
                  <ClearFiltersButton count={filterCount} onClear={clearFilters} />
                </EmptyState>
              ) : view === "grid" ? (
                <div className="home-card-grid">{shown.map((p) => renderProjectCard(p))}</div>
              ) : (
                <DataTable className="home-list" aria-label={t("ui.projects")}>
                  <DataTableHead
                    className="home-list-grid"
                    columns={[
                      t("ui.project.3"),
                      "Status",
                      "Sprint",
                      t(WORD.inProgress),
                      t(WORD.you),
                      t("ui.7.days", { what: t(WORD.cost) }),
                      t("ui.project.owner"),
                      <span key="act" className="sr-only">
                        {t("ui.actions")}
                      </span>,
                    ]}
                  />
                  {shown.map((p) => (
                    <ProjectListRow
                      key={p.id}
                      project={p}
                      summary={summaries[p.id]}
                      strip={stripOf(p)}
                      attention={attention.items}
                      highlighted={highlightId === p.id}
                      setupDone={projectSetupDone(p, summaries[p.id])}
                    />
                  ))}
                </DataTable>
              )}
            </>
          )}
        </div>

        {hasSide && (
          <aside className="home-side flex flex-col gap-4">
            <Panel title={t("ui.now.3")}>
              {liveFeed.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-0 p-0">
                  {liveFeed.map((l) => (
                    <li
                      key={`${l.pid}-${l.card}`}
                      className="flex gap-2.5 border-t border-line py-2 first:border-t-0 first:pt-0"
                    >
                      <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-agent" aria-hidden />
                      <button
                        type="button"
                        className="min-w-0 border-0 bg-transparent p-0 text-left text-[13px] text-text hover:underline"
                        onClick={() => navigate(href.live(l.pid, l.card))}
                      >
                        <span className="font-mono text-agent-ink">{l.card}</span> · {l.pid}
                        <div className="text-[12.5px] text-muted">{l.text}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[13px] text-muted">{t("ui.no.agents.working.when.a.card")}</p>
              )}
            </Panel>
            <Panel title={t("ui.keyboard.shortcuts")}>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px] text-muted">
                <li className="flex items-center gap-2.5">
                  <Kbd>/</Kbd>
                  {t("ui.filter.projects")}
                </li>
                <li className="flex items-center gap-2.5">
                  <Kbd>G</Kbd>
                  {t("ui.grid.or.list")}
                </li>
                <li className="flex items-center gap-2.5">
                  <Kbd>N</Kbd>
                  {t("ui.new.project")}
                </li>
              </ul>
            </Panel>
          </aside>
        )}
      </div>

      {loading && (
        <div className="lg:hidden">
          <HomeLoadingSkeleton />
        </div>
      )}
      {!loading && showWelcome && (
        <div className="lg:hidden">
          <FirstUseOnboarding run={welcomeRun} onOpen={() => setOpening(true)} />
        </div>
      )}
      {!loading && !showWelcome && <div className="lg:hidden">{mobileLayout}</div>}

      {opening && <OpenProject onClose={() => setOpening(false)} onAdded={onProjectAdded} />}
    </div>
  );
}

function HomeLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="min-w-0 flex-[1_1_180px]">
            <Skeleton h={112} />
          </div>
        ))}
      </div>
      <div className="home-card-grid">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} h={340} r={16} />
        ))}
      </div>
    </div>
  );
}

type StepState = "done" | "next" | "later";

const STEP_STATE_LABEL: Record<StepState, I18nKey> = {
  done: "ui.onboard.state.done",
  next: "ui.onboard.state.next",
  later: "ui.onboard.state.later",
};

function stepNodeClassName(state: StepState): string {
  const base = "grid size-7 flex-none place-items-center rounded-full border text-xs font-bold";
  if (state === "done") return cn(base, "border-ok/35 bg-ok/10 text-ok-ink");
  if (state === "next") return cn(base, "border-transparent", selectedClassName);
  return cn(base, "border-line-2 bg-raised text-muted");
}

function stepTagClassName(state: StepState): string {
  if (state === "done") return "text-ok-ink";
  if (state === "next") return "text-[#c4b5fd] [html[data-theme=light]_&]:text-icon-ink";
  return "text-faint";
}

/** The next action of the zero-project welcome: open the first repository folder. */
function FirstRunAction({ run, onOpen }: { run: FirstRun<Project>; onOpen: () => void }) {
  const touch = "mobile-touch w-full md:w-auto";
  if (run.done === 0)
    return (
      <Button variant="primary" icon="folder" className={touch} onClick={onOpen}>
        {t("ui.onboard.open.repo.cta")}
      </Button>
    );
  return null;
}

function ProjectSetupBox({ done }: { done: ProjectSetupDone }) {
  const step = ONBOARD_STEPS[done]!;
  return (
    <div
      className="flex flex-col gap-2 rounded-[10px] border border-violet/40 bg-violet/[0.07] p-3"
      data-testid="home-project-setup"
    >
      <div className="flex justify-between text-xs font-semibold tracking-wide text-faint uppercase">
        <span>{t("ui.onboard.steps.label")}</span>
        <span>{t("ui.onboard.progress", { done, total: FIRST_RUN_STEPS })}</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1 rounded-sm", i < done ? "bg-violet" : "bg-line-2")} aria-hidden />
        ))}
      </div>
      <div className="text-[13px] leading-5 font-semibold text-text">
        {t("ui.onboard.next.step", { step: t(step.titleKey) })}
      </div>
      <p className="m-0 text-xs leading-[18px] text-muted">{t(step.detailKey)}</p>
    </div>
  );
}

/** 44px touch targets below 1024px; 36px buttons on desktop (`mobile-touch` is a plain CSS class, not a Tailwind variant). */
function setupActionClass(className?: string) {
  return cn("mobile-touch min-h-11 w-full lg:min-h-9 lg:min-w-0 lg:w-auto", className);
}

function ProjectSetupActions({
  project,
  done,
  className,
}: {
  project: Project;
  done: ProjectSetupDone;
  className?: string;
}) {
  const touch = setupActionClass(className);
  const pid = project.id;
  if (done === 1) return <StartButton project={project} className={touch} />;
  if (done === 2)
    return (
      <Button variant="primary" icon="flag" className={touch} onClick={() => navigate(href.sprints(pid))}>
        {t("ui.new.sprint")}
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" size={36} icon="card" className={touch} onClick={() => navigate(href.newCard(pid))}>
        {t("ui.new.card")}
      </Button>
      {project.initialized && (
        <Button
          variant="neutral"
          size={36}
          iconRight="arrow"
          className={touch}
          onClick={() => navigate(href.home(pid))}
        >
          {t("ui.open.project")}
        </Button>
      )}
    </div>
  );
}

/**
 * The welcome strip of the first run: the mark, what to do now and its one action, then the four steps side by side
 * (one per row below 1100px of width) with their real state. It lasts until the first card exists.
 */
function FirstUseOnboarding({ run, onOpen }: { run: FirstRun<Project>; onOpen: () => void }) {
  const stateOf = (i: number): StepState => (i < run.done ? "done" : i === run.done ? "next" : "later");
  const progress = t("ui.onboard.progress", { done: run.done, total: FIRST_RUN_STEPS });
  const sub =
    run.done === 0 ? t("ui.onboard.subtitle.start") : [run.project?.name, progress].filter(Boolean).join(" · ");
  return (
    <section className="flex flex-col gap-5" data-testid="home-first-run">
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <span className="grid size-11 flex-none place-items-center rounded-[10px] border border-violet/35 bg-violet/10">
          <OrchMark size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-lg font-bold tracking-tight text-text md:text-[22px]">
            {run.done === 0 ? t("ui.start.with.your.first.project") : t("ui.onboard.title.continue")}
          </h3>
          <p className="mt-1 mb-0 text-sm leading-[21px] text-muted">{sub}</p>
        </div>
        <div className="flex flex-none flex-col gap-2 md:flex-row">
          <FirstRunAction run={run} onOpen={onOpen} />
        </div>
      </div>
      <div className="@container">
        <ol
          aria-label={t("ui.onboard.steps.label")}
          className="m-0 grid list-none grid-cols-1 gap-2 p-0 @[1100px]:grid-cols-4"
        >
          {ONBOARD_STEPS.map((s, i) => {
            const state = stateOf(i);
            return (
              <li
                key={s.titleKey}
                aria-current={state === "next" ? "step" : undefined}
                className={cn(
                  "flex gap-3 rounded-[10px] border p-3.5 @[1100px]:flex-col @[1100px]:gap-2.5",
                  state === "next" ? "border-violet/40 bg-violet/[0.07]" : "border-line bg-panel",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className={stepNodeClassName(state)} aria-hidden="true">
                    {state === "done" ? <DsIcon name="check" size={16} /> : i + 1}
                  </span>
                  <span className="ml-1 hidden h-0.5 flex-1 rounded-sm bg-line-2 @[1100px]:block" aria-hidden="true" />
                  <DsIcon name={s.icon} size={16} className="hidden text-muted @[1100px]:block" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-text">{t(s.titleKey)}</span>
                    <span className={cn("text-xs font-semibold", stepTagClassName(state))}>
                      {t(STEP_STATE_LABEL[state])}
                    </span>
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 mb-0 text-[13px] leading-[19px] text-muted",
                      state !== "next" && "max-md:hidden",
                    )}
                  >
                    {t(s.detailKey)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** The project's owner: the developer of this machine who opened it in the studio. One avatar, never a stack. */
function ProjectPeople({ project }: { project: Project }) {
  if (!project.owner) return null;
  return (
    <span className={avatarClassName("owner size-[26px] text-xs")} title={project.ownerName || project.owner}>
      {initials(project.ownerName, project.owner)}
    </span>
  );
}

function StartButton({ project: p, className }: { project: Project; className?: string }) {
  const studio = useStudio();
  const busy = useStudioState((x) => x.busy);
  return (
    <Button
      variant="primary"
      size={36}
      icon="sparkle"
      className={className}
      disabled={busy === "prepare"}
      title={t("ui.git.init.if.missing.orch.init")}
      onClick={async (e) => {
        e.stopPropagation();
        if (await studio.prepareProject(p.id)) void studio.loadHealth(p.id);
      }}
    >
      {busy === "prepare" ? t("ui.starting") : t("ui.start.project")}
    </Button>
  );
}

function ProjectCard({
  project: p,
  summary: s,
  strip,
  attention,
  setupDone,
  highlighted,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
  setupDone: ProjectSetupDone | null;
  highlighted: boolean;
}) {
  const health = useProjectHealth(p.id, p.initialized && p.exists);
  const [doctor, setDoctor] = useState(false);
  const [c1, c2] = hue(p.name);
  const doctorPending = health?.pending.length ?? 0;
  const change = s ? costChange(s) : null;
  const inSetup = setupDone !== null;
  const target = inSetup ? null : projectTargetHref(p, s, strip, attention);
  const tone = stripTone(strip);
  const dashed = highlighted || (!inSetup && strip === "start");

  const go = () => {
    if (target) navigate(target);
  };

  const borderClass = highlighted
    ? "border-dashed border-violet"
    : dashed
      ? "border-dashed border-[#4a5688]"
      : "border-line";

  return (
    <article
      data-project-card={p.id}
      data-setup={inSetup ? "1" : undefined}
      className={`home-card flex h-full flex-col gap-3.5 overflow-hidden rounded-2xl border bg-panel px-5 py-[18px] pl-[22px] transition-[border-color,transform] ${
        target ? "cursor-pointer hover:-translate-y-px hover:border-[#4a5688]" : ""
      } ${borderClass}`}
      style={{ boxShadow: highlighted ? undefined : `inset 3px 0 0 ${STRIP_COLOR[strip]}` }}
      title={inSetup ? t("ui.onboard.steps.label") : stripLabel(p, strip, s, doctorPending)}
      onClick={go}
      onKeyDown={(e) => {
        if (e.key === "Enter" && target) navigate(target);
      }}
      role={target ? "link" : undefined}
      tabIndex={target ? 0 : undefined}
    >
      <div className="flex items-center gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-[12px] text-sm font-bold text-white"
          style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
        >
          {(p.name.slice(0, 2) || "?").toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 truncate text-base font-semibold tracking-tight text-text">{p.name}</h2>
          <div className="truncate text-[12.5px] font-medium text-muted">
            {strip === "start" ? t("ui.not.an.orch.project.yet") : subline(p, s)}
          </div>
        </div>
        <ProjectCardMenu project={p} />
      </div>

      <div className="flex min-h-[26px] flex-nowrap items-center gap-2">
        {inSetup ? (
          <StatusChip tone={highlighted ? "violet" : "neutral"}>
            {highlighted ? t("ui.home.badge.recently.added") : t("ui.home.badge.no.cards.yet")}
          </StatusChip>
        ) : (
          strip !== "ok" && <StatusChip tone={tone}>{stripLabel(p, strip, s, doctorPending)}</StatusChip>
        )}
        {doctorPending > 0 && strip !== "bad" && (
          <button
            type="button"
            className="border-0 bg-transparent p-0"
            onClick={(e) => {
              e.stopPropagation();
              setDoctor(true);
            }}
          >
            <StatusChip tone="bad">
              {t(doctorPending === 1 ? "ui.1.doctor.issue" : "ui.doctor.issues", {
                n: doctorPending,
              })}
            </StatusChip>
          </button>
        )}
        <span className="flex-1" />
        <ProjectPeople project={p} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {inSetup ? (
          <div className="flex flex-1 flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            {s?.sprint ? (
              <div className="min-h-[44px]">
                <div className="mb-1.5 flex justify-between text-xs font-semibold tracking-wide text-faint uppercase">
                  <span>{t("ui.sprint.3", { id: s.sprint.id })}</span>
                  <span className="tabular-nums">
                    {t("ui.sprint.day.of", { id: s.sprint.id, d: s.sprint.day, n: s.sprint.workingDays })}
                  </span>
                </div>
                <ProgressBar
                  pct={(s.sprint.day / s.sprint.workingDays) * 100}
                  tone="neutral"
                  label={t("ui.sprint.3", { id: s.sprint.id })}
                />
              </div>
            ) : (
              <div className="flex min-h-[44px] flex-1 items-center rounded-[10px] border border-dashed border-line-2 px-2.5 text-xs font-semibold tracking-wide text-faint uppercase">
                {t("ui.no.active.sprint.create.next")}
              </div>
            )}
            <ProjectSetupBox done={setupDone} />
            <div className="mt-auto pt-0.5" onClick={(e) => e.stopPropagation()}>
              <ProjectSetupActions project={p} done={setupDone} />
            </div>
          </div>
        ) : strip === "start" ? (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-1 flex-col gap-3">
              <span className="text-xs text-faint">{p.path}</span>
              <p className="m-0 flex-1 text-[13px] text-muted">
                {p.git ? t("ui.start.creates.orch.the.agents.and") : t("ui.the.folder.has.no.git.yet.2")}
              </p>
            </div>
            <div className="mt-auto pt-0.5" onClick={(e) => e.stopPropagation()}>
              <StartButton project={p} className={setupActionClass()} />
            </div>
          </div>
        ) : strip === "gone" ? (
          <p className="m-0 flex-1 text-[13px] text-muted">{t("ui.the.folder.is.no.longer.at")}</p>
        ) : (
          <>
            {s?.sprint ? (
              <div className="min-h-[44px]">
                <div className="mb-1.5 flex justify-between text-xs font-semibold tracking-wide text-faint uppercase">
                  <span>{t("ui.sprint.3", { id: s.sprint.id })}</span>
                  <span className="tabular-nums">{t("ui.day.of", { d: s.sprint.day, n: s.sprint.workingDays })}</span>
                </div>
                <ProgressBar
                  pct={(s.sprint.day / s.sprint.workingDays) * 100}
                  tone="neutral"
                  label={t("ui.sprint.3", { id: s.sprint.id })}
                />
              </div>
            ) : (
              <div className="flex min-h-[44px] items-center rounded-[10px] border border-dashed border-line-2 px-2.5 text-xs font-semibold tracking-wide text-faint uppercase">
                {t("ui.no.active.sprint.create.next")}
              </div>
            )}
            <div className="grid flex-1 grid-cols-[auto_auto_minmax(0,1fr)] gap-x-3.5 content-start">
              <Metric
                label={t(WORD.inProgress)}
                value={String(s?.open ?? "–")}
                extra={s ? <Spark values={s.openByDay} color="var(--faint)" width={56} height={32} /> : undefined}
              />
              <Metric
                label={t(WORD.you)}
                value={String(s?.waiting ?? "–")}
                valueClass={s?.waiting ? "text-you-ink" : undefined}
                foot={s && s.agents > 0 ? t("ui.with.agents.2", { n: s.agents }) : undefined}
              />
              <Metric
                label={t("ui.7.days", { what: t(WORD.cost) })}
                value={s ? money(s.cost) : "–"}
                valueSize="text-lg"
                extra={s ? <Spark values={s.costByDay} color="var(--faint)" width={44} height={32} /> : undefined}
                foot={
                  change === null
                    ? s?.cost
                      ? t("ui.cost.no_comparison_baseline")
                      : s
                        ? t("ui.cost.no_ai_usage")
                        : undefined
                    : t("ui.cost.change.vs_previous_week", { delta: `${change > 0 ? "+" : ""}${change}` })
                }
              />
            </div>
            <div className="mt-auto flex flex-wrap gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
              <CardCta project={p} summary={s} strip={strip} attention={attention} />
            </div>
          </>
        )}
      </div>

      {doctor && health && <HealthDialog project={p} health={health} onClose={() => setDoctor(false)} />}
    </article>
  );
}

function Metric({
  label,
  value,
  valueClass,
  valueSize = "text-2xl",
  extra,
  foot,
}: {
  label: string;
  value: string;
  valueClass?: string;
  valueSize?: string;
  extra?: ReactNode;
  foot?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="truncate text-xs font-semibold tracking-wide text-faint uppercase whitespace-nowrap">{label}</div>
      <div className="flex h-8 items-center gap-2">
        <b className={`font-bold tabular-nums ${valueSize} ${valueClass ?? "text-text"}`}>{value}</b>
        {extra}
      </div>
      <div className="h-[18px] truncate text-xs text-faint">{foot ?? null}</div>
    </div>
  );
}

function CardCta({
  project: p,
  summary: s,
  strip,
  attention,
  className,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
  className?: string;
}) {
  const target = projectTargetHref(p, s, strip, attention);
  if (strip === "start") return <StartButton project={p} className={className} />;
  if (!target) return null;
  const variant = strip === "you" ? "you" : strip === "agent" ? "neutral" : "neutral";
  const label =
    strip === "you"
      ? "ui.review.decisions"
      : strip === "agent"
        ? "ui.watch.live"
        : strip === "nosprint"
          ? "ui.create.sprint.2"
          : strip === "bad"
            ? "ui.fix"
            : "ui.open.project";
  return (
    <Button variant={variant} size={32} iconRight="arrow" className={className} onClick={() => navigate(target)}>
      {strip === "agent" && (
        <span className="mr-1 inline-block size-2 animate-pulse rounded-full bg-agent" aria-hidden />
      )}
      {t(label as I18nKey)}
    </Button>
  );
}

function ProjectListRow({
  project: p,
  summary: s,
  strip,
  attention,
  setupDone,
  highlighted,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
  setupDone: ProjectSetupDone | null;
  highlighted: boolean;
}) {
  const health = useProjectHealth(p.id, p.initialized && p.exists);
  const doctorPending = health?.pending.length ?? 0;
  const [c1, c2] = hue(p.name);
  const inSetup = setupDone !== null;
  const target = inSetup ? null : projectTargetHref(p, s, strip, attention);
  const tone = stripTone(strip);
  const dash = <span className="text-faint">–</span>;
  const ready = !inSetup && strip !== "start" && strip !== "gone";

  return (
    <DataTableRow
      data-project-card={p.id}
      className={cn(
        "home-list-grid relative",
        target && "cursor-pointer",
        highlighted && "outline outline-1 outline-violet",
      )}
      onClick={() => target && navigate(target)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px]"
        style={{ background: STRIP_COLOR[strip] }}
      />
      <span className="flex min-w-0 items-center gap-3">
        <span
          className="grid size-[34px] shrink-0 place-items-center rounded-[10px] text-xs font-bold text-white"
          style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
        >
          {p.name.slice(0, 2).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-text">{p.name}</span>
          <span className="block truncate text-xs text-muted">
            {strip === "start" ? t("ui.not.an.orch.project.yet") : s?.stack || p.path}
          </span>
        </span>
      </span>
      <span>
        {inSetup ? (
          <StatusChip tone={highlighted ? "violet" : "neutral"}>
            {highlighted ? t("ui.home.badge.recently.added") : t("ui.home.badge.no.cards.yet")}
          </StatusChip>
        ) : strip !== "ok" ? (
          <StatusChip tone={tone}>{stripLabel(p, strip, s, doctorPending)}</StatusChip>
        ) : null}
      </span>
      <span className="truncate text-[13px] text-text-2 tabular-nums">
        {ready && s?.sprint ? (
          t("ui.sprint.day.of.2", {
            id: s.sprint.id,
            d: s.sprint.day,
            n: s.sprint.workingDays,
          })
        ) : ready ? (
          <span className="text-muted">{t("ui.no.sprint.today")}</span>
        ) : (
          dash
        )}
      </span>
      <span className="text-right text-base font-bold tabular-nums">{ready ? (s?.open ?? dash) : dash}</span>
      <span className="text-right text-base font-bold tabular-nums text-you-ink">
        {ready ? (s?.waiting ?? dash) : dash}
      </span>
      <span className="text-right text-sm font-semibold tabular-nums">{ready && s ? money(s.cost) : dash}</span>
      <span>
        <ProjectPeople project={p} />
      </span>
      <span className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {inSetup && setupDone !== null ? (
          <ProjectSetupActions project={p} done={setupDone} className="min-w-[184px] justify-center" />
        ) : (
          <CardCta
            project={p}
            summary={s}
            strip={strip}
            attention={attention}
            className="min-w-[184px] justify-center"
          />
        )}
        <ProjectCardMenu project={p} />
      </span>
    </DataTableRow>
  );
}

function folderPathCrumbs(absPath: string): { name: string; path: string }[] {
  const normalized = absPath.replace(/\/$/, "") || "/";
  if (normalized === "/") return [{ name: "/", path: "/" }];
  const bits = normalized.split("/").filter(Boolean);
  const out: { name: string; path: string }[] = [{ name: "/", path: "/" }];
  let acc = "";
  for (const bit of bits) {
    acc += `/${bit}`;
    out.push({ name: bit, path: acc });
  }
  return out;
}

function OpenProjectFolderRow({
  name,
  up,
  chip,
  selected,
  onClick,
}: {
  name: string;
  up?: boolean;
  chip?: "git" | "orch";
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-9 w-full appearance-none items-center gap-2 rounded-[10px] border-0 bg-transparent p-0 font-inherit text-left text-[13px] font-medium shadow-none transition-colors max-md:min-h-11",
        selected ? selectedClassName : "text-text-2 hover:bg-raised",
        up && !selected && "text-muted",
      )}
    >
      <DsIcon
        name={up ? "chevdown" : "folder"}
        size={16}
        className={cn("shrink-0", selected ? "text-white" : "text-muted", up && !selected && "rotate-180")}
      />
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {chip === "orch" && <span className={inlineChipClassName({ tone: "ok" })}>{t("ui.orch.2")}</span>}
      {chip === "git" && <span className={inlineChipClassName()}>{t("ui.git.2")}</span>}
      <DsIcon name="chev" size={16} className={cn("shrink-0", selected ? "text-white/80" : "text-faint")} />
    </button>
  );
}

type OpenProjectMode = "standard" | "deliverable";

function OpenProject({ onClose, onAdded }: { onClose: () => void; onAdded: (project: Project) => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [mode, setMode] = useState<OpenProjectMode>("standard");
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [path, setPath] = useState("");
  const [error, setError] = useState("");

  const browse = async (to?: string) => {
    try {
      const next = await studio.api.folders(to);
      setListing(next);
      setPath(next.path);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    void browse();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (target: string) => {
    const project = await studio.openProject(target);
    if (!project) return;
    onClose();
    onAdded(project);
  };

  const footerHint = listing?.orch
    ? t("ui.this.folder.already.uses.orch")
    : listing?.git
      ? t("ui.git.repository.without.orch.you.can.2")
      : listing
        ? t("ui.folder.without.git.start.project.runs")
        : t("ui.pick.a.folder");

  const crumbs = path ? folderPathCrumbs(path) : [];

  return (
    <Dialog
      drawer
      scrollFade={false}
      contentClassName="flex min-h-0 flex-1 flex-col gap-0 !overflow-hidden !p-0"
      className="w-[min(560px,calc(100vw-2rem))]"
      title={t("ui.open.project")}
      subtitle={
        mode === "deliverable" ? t("ui.open.project.deliverable.sub") : t("ui.pick.the.repository.folder.nothing.is")
      }
      icon={<DsIcon name="folder" size={20} />}
      onClose={onClose}
      footer={
        mode === "standard" ? (
          <DialogFooter hint={footerHint}>
            <Button type="button" variant="neutral" size={36} onClick={onClose}>
              {t("ui.cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              size={36}
              disabled={!path || busy === "open"}
              onClick={() => open(path)}
            >
              {t("ui.open.this.folder")}
            </Button>
          </DialogFooter>
        ) : undefined
      }
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="shrink-0 border-b border-line px-4 py-3">
          <SegGroup
            value={mode}
            onChange={setMode}
            label={t("ui.open.project.mode.label")}
            items={[
              { k: "standard", label: t("ui.open.project.mode.standard") },
              { k: "deliverable", label: t("ui.open.project.mode.deliverable") },
            ]}
          />
        </div>
        {mode === "deliverable" && path ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4">
            <CreateRagDialog
              embedded
              pinFooter
              target={{
                variant: "global",
                parentPath: path,
                registerProject: true,
                onRegistered: (project) => {
                  onClose();
                  onAdded(project);
                },
              }}
              onClose={onClose}
            />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
            {mode === "deliverable" && !path ? (
              <p className="m-0 mb-2 text-[13px] text-muted">{t("ui.open.project.deliverable.pickParent")}</p>
            ) : null}
            <div className="flex flex-col gap-2">
              <DialogAttachedField
                mono
                value={path}
                onChange={setPath}
                onSubmit={() => void browse(path)}
                actionLabel={t("ui.go")}
                inputAriaLabel={t("ui.folder.path")}
                actionAriaLabel={t("ui.go.to")}
              />
              {crumbs.length > 0 && (
                <nav
                  aria-label={t("ui.folder.path")}
                  className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted"
                >
                  {crumbs.map((c, i) => (
                    <span key={c.path} className="inline-flex items-center gap-1">
                      {i > 0 && <DsIcon name="chev" size={16} className="text-faint" />}
                      <button
                        type="button"
                        className={cn(
                          "inline-flex h-9 min-h-9 appearance-none items-center border-0 bg-transparent p-0 px-1 font-inherit shadow-none max-md:min-h-11",
                          i === crumbs.length - 1 ? "font-semibold text-text" : "text-muted hover:text-text",
                        )}
                        onClick={() => void browse(c.path)}
                      >
                        {c.name}
                      </button>
                    </span>
                  ))}
                </nav>
              )}
              {error && <span className="text-[12.5px] text-bad-ink">{error}</span>}
              <ul
                role="list"
                aria-label={t("ui.folder.2")}
                className={cn(
                  cardListClassName(
                    "m-0 flex max-h-[min(360px,50dvh)] list-none flex-col gap-0.5 overflow-auto p-1 max-md:max-h-[min(396px,42dvh)]",
                  ),
                )}
              >
                {listing?.parent && (
                  <li role="listitem">
                    <OpenProjectFolderRow
                      name={t("ui.folder.above")}
                      up
                      onClick={() => void browse(listing.parent ?? undefined)}
                    />
                  </li>
                )}
                {listing?.folders.map((f) => (
                  <li key={f.path} role="listitem">
                    <OpenProjectFolderRow
                      name={f.name}
                      chip={f.orch ? "orch" : f.git ? "git" : undefined}
                      selected={f.path === path}
                      onClick={() => void browse(f.path)}
                    />
                  </li>
                ))}
                {listing && !listing.folders.length && (
                  <li role="listitem" className="px-3 py-7 text-center text-[13px] text-faint">
                    {t("ui.no.subfolders")}
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
