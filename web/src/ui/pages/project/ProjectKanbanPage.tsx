import {
  boardColumn,
  decisionLabel,
  pendingDecision,
  PHASE_LABEL,
  type CardSummary,
  type CardType,
} from "../../../domain/card.ts";
import {
  kanbanKind,
  KANBAN_STATE_COLUMNS,
  KANBAN_TYPE_COLUMNS,
  type KanbanKind,
  type KanbanOwnerFilter,
  type KanbanSituationFilter,
} from "../../../domain/kanban.ts";
import { pendingCount } from "../../../domain/git.ts";
import type { Project } from "../../../domain/project.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { ClearFiltersButton } from "../../../shared/ui/ds/clear-filters-button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import type { Person } from "../../../shared/ui/ds/people-combo.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { ListToolbar } from "../../../shared/ui/ds/list-toolbar.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { StatusFilter, type StatusFilterKind } from "../../../shared/ui/ds/status-filter.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { ViewMenu } from "../../../shared/ui/ds/view-menu.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { summaryQueryOptions } from "../../../infrastructure/query/options.ts";
import { useBoard, useProfile, useStudio } from "../../context.tsx";
import { NewButton, useWorkBlock } from "../../components/new-menu.tsx";
import { relative } from "../../components/board.tsx";
import { locale, money, t, type I18nKey } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { WORD } from "../../words.ts";
import { GROUP_KEY, KANBAN_LEGEND, OWNER_KEY, VIEW_KEY } from "./constants.ts";
import { KanbanMobileLayout } from "./KanbanMobileLayout.tsx";
import { KanbanColumnCards, kanbanColumnLabel, KANBAN_COLUMN_ICON, ShowMore } from "./KanbanColumnCards.tsx";
import { useCardList, type CardListState } from "./use-card-list.ts";
import { NewCardDialog } from "../new-card/index.ts";
import { ProjectSetupPanel } from "./ProjectSetupPanel.tsx";

type KanbanView = "quadro" | "lista";
type KanbanGroup = "estado" | "tipo";

const SITUATION_LABELS: Record<Exclude<KanbanSituationFilter, "all">, I18nKey> = {
  you: "ui.needs.you",
  bad: "ui.with.errors",
  agent: "ui.agents.2",
  ok: "ui.shipped",
  idle: "ui.idle",
};

const STATUS_ORDER = ["you", "bad", "agent", "ok", "idle"] as const satisfies readonly KanbanKind[];

const LIST_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 250;

/** The value of something typed, once it has been still for a moment, so the API is asked once per pause. */
function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function developerName(email: string, developers: { user: string; name: string }[] | undefined): string {
  const hit = developers?.find((d) => d.user.toLowerCase() === email.toLowerCase());
  return hit?.name || email;
}

export function ProjectKanbanPage({
  project,
  newCard,
  sprint = null,
}: {
  project: Project;
  newCard: boolean;
  sprint?: string | null;
}) {
  const studio = useStudio();
  const pid = project.id;
  const profile = useProfile();
  const blocked = useWorkBlock(pid);
  const { board, loading } = useBoard(pid);
  const created = new URLSearchParams(window.location.search).get("created");

  const summaryQ = useQuery(summaryQueryOptions(studio.api, pid));
  const summary = summaryQ.data;

  const gitQ = useQuery({
    queryKey: ["orch", "git", pid],
    queryFn: () => studio.api.git(pid),
    staleTime: 5_000,
  });
  const gitPending = pendingCount(gitQ.data ?? null);

  const [ownerScope, setOwnerScope] = useState<KanbanOwnerFilter>(() => {
    try {
      return localStorage.getItem(OWNER_KEY) === "all" ? "all" : "mine";
    } catch {
      return "mine";
    }
  });
  const [view, setView] = useState<KanbanView>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "lista" ? "lista" : "quadro";
    } catch {
      return "quadro";
    }
  });
  const [group, setGroup] = useState<KanbanGroup>(() => {
    try {
      return localStorage.getItem(GROUP_KEY) === "tipo" ? "tipo" : "estado";
    } catch {
      return "estado";
    }
  });
  const [situation, setSituation] = useState<KanbanSituationFilter>("all");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | CardType>("all");
  const [owners, setOwners] = useState<string[]>([]);
  const [openDecision, setOpenDecision] = useState<string | null>(null);
  const filterRef = useRef<HTMLInputElement>(null);

  useEffect(() => studio.watch(pid, null), [pid, studio]);

  const pickOwner = (k: KanbanOwnerFilter) => {
    setOwnerScope(k);
    try {
      localStorage.setItem(OWNER_KEY, k === "all" ? "all" : "mine");
    } catch {
      /* storage */
    }
  };
  const pickView = (v: KanbanView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* storage */
    }
  };
  const pickGroup = (g: KanbanGroup) => {
    setGroup(g);
    try {
      localStorage.setItem(GROUP_KEY, g);
    } catch {
      /* storage */
    }
  };

  const profileEmail = profile?.email ?? "";
  const people: Person[] = useMemo(() => {
    const map = new Map<string, Person>();
    if (profileEmail) {
      map.set(profileEmail.toLowerCase(), {
        id: profileEmail.toLowerCase(),
        name: profile?.name || profileEmail,
        me: true,
      });
    }
    for (const d of summary?.developers ?? []) {
      const id = d.user.toLowerCase();
      if (!map.has(id)) map.set(id, { id, name: d.name || d.user });
    }
    for (const c of board) {
      const id = c.facts.createdBy.toLowerCase();
      if (id && !map.has(id)) map.set(id, { id, name: c.facts.createdBy });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, locale()));
  }, [board, profile?.name, profileEmail, summary?.developers]);

  const typedQuery = query.trim();
  const settledQuery = useSettled(typedQuery, SEARCH_DEBOUNCE_MS);
  const filters = useMemo(
    () => ({
      q: settledQuery,
      status: situation === "all" ? [] : [situation],
      types: typeFilter === "all" ? [] : [typeFilter],
      owners,
      scope: ownerScope,
      group: group === "estado" ? ("state" as const) : ("type" as const),
    }),
    [group, owners, ownerScope, settledQuery, situation, typeFilter],
  );
  // One list answers the toolbar (totals, counts of every filter) and, in the list view, the rows; the board view
  // asks for its columns one by one, so each column pages on its own.
  const head = useCardList(pid, { ...filters, pageSize: view === "lista" ? LIST_PAGE_SIZE : 1 });
  const counts = head.counts;
  const statusCounts = counts?.status ?? { all: 0, you: 0, bad: 0, agent: 0, ok: 0, idle: 0 };
  const filterCount =
    (typedQuery !== "" ? 1 : 0) + (typeFilter !== "all" ? 1 : 0) + owners.length + (situation !== "all" ? 1 : 0);
  const filtersActive = filterCount > 0;
  const clearFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setOwners([]);
    setSituation("all");
  };

  const decisions = useMemo(() => board.filter((c) => pendingDecision(c)), [board]);
  const running = board.filter((c) => c.situation === "agent");
  const homolog = board.filter((c) => boardColumn(c) === "homolog");
  const done = board.filter((c) => c.situation === "done");

  const columns = group === "estado" ? KANBAN_STATE_COLUMNS : KANBAN_TYPE_COLUMNS;

  const noMine =
    ownerScope === "mine" &&
    !loading &&
    !head.loading &&
    !filtersActive &&
    head.total === 0 &&
    (counts?.scope.all ?? 0) > 0;
  const peers = counts?.peers ?? { you: 0, bad: 0 };
  const groupLabel = group === "estado" ? t("ui.by.status") : t("ui.by.type");

  const liveAgents = running.slice(0, 8);
  const recent = useMemo(
    () =>
      [...board]
        .filter((c) => c.updatedAt)
        .sort((a, b) => Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? ""))
        .slice(0, 8),
    [board],
  );

  const sprintSub = summary?.sprint
    ? t("ui.sprint.day.of.2", {
        id: summary.sprint.id,
        d: summary.sprint.day,
        n: summary.sprint.workingDays,
      })
    : t("ui.no.sprint.today");
  const sub = [summary?.stack, sprintSub].filter(Boolean).join(" · ");

  const eyebrow = new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });

  const peopleToken =
    owners.length > 0
      ? `${t("ui.owner")}: ${owners.map((id) => people.find((p) => p.id === id)?.name ?? id).join(", ")}`
      : "";

  const onPageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.key === "/") {
      e.preventDefault();
      filterRef.current?.focus();
    }
  };

  return (
    <div
      className="kanban-page flex w-full flex-col gap-5 px-4 pb-10 pt-3 outline-none lg:px-6 lg:pt-1.5"
      tabIndex={0}
      onKeyDown={onPageKey}
    >
      <div className="hidden lg:block">
        <PageHead title={project.name} sub={sub || project.path} eyebrow={eyebrow}>
          <Button variant="neutral" size={36} icon="code" onClick={() => studio.openInEditor(pid)}>
            {t("ui.open.in.editor")}
          </Button>
          <Button
            variant={gitPending ? "you" : "neutral"}
            size={36}
            icon="branch"
            onClick={() => navigate(href.git(pid))}
          >
            {gitPending ? t("ui.commit.2", { n: gitPending }) : t("ui.commit")}
          </Button>
          <NewButton pid={pid} />
        </PageHead>
      </div>

      <ProjectSetupPanel pid={pid} />

      <div className="hidden w-full flex-wrap gap-3 lg:flex">
        {loading ? (
          [0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="min-w-0 flex-[1_1_150px]">
              <Skeleton h={112} />
            </div>
          ))
        ) : (
          <>
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={t(WORD.you)}
              value={String(decisions.length)}
              sub={decisions.length ? t("ui.the.flow.moves.after.each.decision") : t("ui.nothing.needs.you.sub")}
              tone="you"
              icon="hand"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={t(WORD.agents)}
              value={String(running.length)}
              sub={running.map((c) => c.id).join(", ") || t("ui.none.now")}
              tone="agent"
              icon="bot"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={t(WORD.staging)}
              value={String(homolog.length)}
              sub={homolog.map((c) => c.id).join(", ") || t("ui.nothing.in.validation")}
              tone="neutral"
              icon="target"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={t(WORD.shipped)}
              value={String(done.length)}
              sub={t("ui.in.production.2")}
              tone="ok"
              icon="check"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={t(WORD.cost)}
              value={money(board.reduce((s, c) => s + c.cost, 0))}
              sub={t("ui.sum.of.this.project.s.cards")}
              tone="neutral"
              icon="coin"
            />
          </>
        )}
      </div>

      <div className="lg:hidden">
        <KanbanMobileLayout
          pid={pid}
          loading={loading}
          columns={columns}
          group={group}
          pickGroup={pickGroup}
          filters={filters}
          list={head}
          created={created}
          developerName={(email) => developerName(email, summary?.developers)}
          ownerScope={ownerScope}
          pickOwner={pickOwner}
          situation={situation}
          setSituation={setSituation}
          query={query}
          setQuery={setQuery}
          typeFilter={typeFilter}
          setTypeFilter={setTypeFilter}
          owners={owners}
          setOwners={setOwners}
          people={people}
          peopleToken={peopleToken}
          profileEmail={profileEmail}
          studioToast={studio.toast}
          filterRef={filterRef}
          view={view}
          pickView={pickView}
          noMine={noMine}
          pickOwnerAll={() => pickOwner("all")}
          filterCount={filterCount}
          clearFilters={clearFilters}
          boardCount={board.length}
          listPanel={
            <KanbanList
              pid={pid}
              list={head}
              developers={summary?.developers}
              filterCount={filterCount}
              onClear={clearFilters}
            />
          }
        />
      </div>

      <div data-testid="kanban-desktop" className={`home-layout hidden lg:grid ${!loading ? "home-layout--side" : ""}`}>
        <div className="flex min-w-0 flex-col gap-5">
          {decisions.length > 0 && (
            <KanbanAttentionQueue
              pid={pid}
              cards={decisions}
              developers={summary?.developers}
              openId={openDecision}
              onToggle={(id) => setOpenDecision((cur) => (cur === id ? null : id))}
              onReview={() => {
                const first = [...decisions].sort(
                  (a, b) => Date.parse(a.updatedAt ?? "") - Date.parse(b.updatedAt ?? ""),
                )[0];
                if (!first) return;
                const d = pendingDecision(first)!;
                navigate(d.kind !== "blocked" ? href.card(pid, first.id, d.screen) : href.card(pid, first.id));
              }}
            />
          )}

          <section aria-label={t("ui.cards")} className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="m-0 text-[15px] font-semibold text-text">{t("ui.cards")}</h3>
              <span className="text-[13px] text-faint tabular-nums">
                {loading
                  ? ""
                  : filtersActive || ownerScope === "mine"
                    ? t("ui.of", { done: head.total, total: board.length })
                    : board.length}
              </span>
            </div>

            <ListToolbar
              label={t("ui.cards")}
              filters={
                <>
                  <SegGroup
                    label={t("ui.card.owner")}
                    value={ownerScope}
                    onChange={(k) => pickOwner(k)}
                    items={[
                      {
                        k: "mine",
                        label: t("ui.my.cards"),
                        icon: <DsIcon name="user" size={16} />,
                        count: counts?.scope.mine ?? 0,
                        tone: "status",
                      },
                      { k: "all", label: t("ui.all"), count: counts?.scope.all ?? 0, tone: "status" },
                    ]}
                  />
                  <FilterField
                    inputRef={filterRef}
                    value={query}
                    onValue={setQuery}
                    placeholder={t("ui.search.or.filter")}
                    label={t("ui.search.or.filter.cards")}
                    sections={[
                      {
                        id: "kb-tipo",
                        title: t("ui.type"),
                        value: typeFilter,
                        onChange: (k) => setTypeFilter(k as "all" | CardType),
                        options: [
                          { k: "all", label: t("ui.all") },
                          { k: "feature", label: "feature", icon: <DsIcon name="sparkle" size={16} /> },
                          { k: "bug", label: "bug", icon: <DsIcon name="bug" size={16} /> },
                          { k: "hotfix", label: "hotfix", icon: <DsIcon name="bolt" size={16} /> },
                        ],
                      },
                    ]}
                    tokens={[
                      ...(typeFilter !== "all"
                        ? [
                            {
                              id: "tipo",
                              label: `${t("ui.type")}: ${typeFilter}`,
                              onRemove: () => setTypeFilter("all"),
                            },
                          ]
                        : []),
                      ...(owners.length ? [{ id: "dono", label: peopleToken, onRemove: () => setOwners([]) }] : []),
                    ]}
                    onClear={() => {
                      setTypeFilter("all");
                      setOwners([]);
                    }}
                    people={{
                      id: "kb-dono",
                      title: t("ui.owner"),
                      people,
                      selected: owners,
                      onChange: (ids) => {
                        setOwners(ids);
                        if (ownerScope === "mine" && ids.some((id) => id !== profileEmail.toLowerCase())) {
                          pickOwner("all");
                          studio.toast("ok", t("ui.filter.switched.to.everyone.you.picked"));
                        }
                      },
                    }}
                  />
                  <StatusFilter
                    label={t("ui.filter.by.status")}
                    value={situation}
                    onChange={(k: StatusFilterKind) => setSituation(k)}
                    items={[
                      { k: "all", label: t("ui.all"), count: statusCounts.all },
                      ...STATUS_ORDER.map((k) => ({ k, label: t(SITUATION_LABELS[k]), count: statusCounts[k] })),
                    ]}
                  />
                  <ClearFiltersButton count={filterCount} onClear={clearFilters} />
                  <LegendButton
                    items={KANBAN_LEGEND}
                    title={t("ui.color.legend")}
                    foot={t("ui.hover.a.card.s.lane.to")}
                  />
                </>
              }
              view={
                <>
                  {view === "quadro" && (
                    <ViewMenu<KanbanGroup>
                      label={t("ui.group.by")}
                      triggerLabel={t("ui.group.value", { value: groupLabel })}
                      value={group}
                      onChange={pickGroup}
                      items={[
                        { k: "estado", label: t("ui.by.status") },
                        { k: "tipo", label: t("ui.by.type") },
                      ]}
                    />
                  )}
                  <SegGroup
                    label={t("ui.view.2")}
                    value={view}
                    onChange={pickView}
                    items={[
                      { k: "quadro", icon: <DsIcon name="grid" size={16} />, aria: t("ui.board") },
                      { k: "lista", icon: <DsIcon name="list" size={16} />, aria: t("ui.list") },
                    ]}
                  />
                </>
              }
            />

            {ownerScope === "mine" && !loading && !noMine && (peers.bad > 0 || peers.you > 0) && (
              <Banner
                icon="users"
                actions={
                  <button
                    type="button"
                    className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-text-2 underline underline-offset-[3px]"
                    onClick={() => pickOwner("all")}
                  >
                    {t("ui.view.all.2")}
                  </button>
                }
              >
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-normal">
                  {peers.bad > 0 && (
                    <span className="text-bad-ink">
                      <span className="mr-1.5 inline-block size-[7px] rounded-full bg-bad" aria-hidden />
                      {t(peers.bad === 1 ? "ui.peer.card.error.in.sprint" : "ui.peer.cards.error.in.sprint", {
                        n: peers.bad,
                      })}
                    </span>
                  )}
                  {peers.bad > 0 && peers.you > 0 && <span className="text-faint">·</span>}
                  {peers.you > 0 && (
                    <span className="text-you-ink">
                      <span className="mr-1.5 inline-block size-[7px] rounded-full bg-you" aria-hidden />
                      {t(peers.you === 1 ? "ui.peer.card.needs.you" : "ui.peer.cards.need.you", { n: peers.you })}
                    </span>
                  )}
                </span>
              </Banner>
            )}

            {loading ? (
              <div className="kanban-scroll">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} h={390} r={14} className="w-64 shrink-0" />
                ))}
              </div>
            ) : noMine ? (
              <EmptyState
                icon="user"
                title={t("ui.no.cards.assigned.to.you")}
                text={t("ui.you.have.not.created.any.cards")}
              >
                <Button variant="neutral" size={36} onClick={() => pickOwner("all")}>
                  {t("ui.view.all.cards")}
                </Button>
              </EmptyState>
            ) : view === "quadro" ? (
              <div className="kanban-scroll">
                {columns.map((col) => (
                  <section key={String(col.key)} className="kanban-col" aria-label={kanbanColumnLabel(col.title)}>
                    <header className="kanban-col-head">
                      <span style={{ color: col.color, display: "grid" }}>
                        <DsIcon name={KANBAN_COLUMN_ICON[col.icon] ?? "card"} size={16} />
                      </span>
                      <span className="font-semibold">{kanbanColumnLabel(col.title)}</span>
                      <span className="kanban-col-count">{counts?.columns[String(col.key)] ?? 0}</span>
                      {col.wip !== undefined && (counts?.columns[String(col.key)] ?? 0) > col.wip && (
                        <span className="kanban-col-wip" title={t("ui.wip.limit")}>
                          WIP {col.wip}
                        </span>
                      )}
                    </header>
                    <div className="kanban-col-body">
                      <KanbanColumnCards
                        pid={pid}
                        col={col}
                        filters={filters}
                        created={created}
                        developerName={(email) => developerName(email, summary?.developers)}
                      />
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <KanbanList
                pid={pid}
                list={head}
                developers={summary?.developers}
                filterCount={filterCount}
                onClear={clearFilters}
              />
            )}
          </section>
        </div>

        {!loading && (
          <aside className="home-side flex flex-col gap-4">
            <Panel title={t("ui.now.3")}>
              {liveAgents.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-0 p-0">
                  {liveAgents.map((c) => (
                    <li key={c.id} className="flex gap-2.5 border-t border-line py-2 first:border-t-0 first:pt-0">
                      <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-agent" aria-hidden />
                      <button
                        type="button"
                        className="min-w-0 border-0 bg-transparent p-0 text-left text-[13px] text-text hover:underline"
                        onClick={() => navigate(href.live(pid, c.id))}
                      >
                        <span className="font-mono text-agent-ink">{c.id}</span>
                        <div className="text-[12.5px] text-muted">{c.live?.text || c.title}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[13px] text-muted">{t("ui.no.agents.working.when.a.card")}</p>
              )}
            </Panel>
            {summary?.sprint && (
              <Panel title={t("ui.sprint.3", { id: summary.sprint.id })}>
                <ProgressBar
                  pct={(summary.sprint.day / summary.sprint.workingDays) * 100}
                  label={t("ui.sprint.progress")}
                />
                <p className="mb-0 mt-2 text-[12.5px] text-muted">
                  {t("ui.day.of.2", { d: summary.sprint.day, n: summary.sprint.workingDays })}
                </p>
              </Panel>
            )}
            <Panel title={t("ui.recent.activity")}>
              {recent.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-0 p-0 text-[13px]">
                  {recent.map((c) => (
                    <li key={c.id} className="border-t border-line py-2 first:border-t-0 first:pt-0">
                      <button
                        type="button"
                        className="w-full border-0 bg-transparent p-0 text-left hover:underline"
                        onClick={() => navigate(href.card(pid, c.id))}
                      >
                        <span className="font-mono text-text-2">{c.id}</span> · {c.title}
                        <div className="text-[12px] text-faint tabular-nums">{relative(c.updatedAt)}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-[13px] text-muted">{t("ui.no.activity.recorded.yet")}</p>
              )}
            </Panel>
          </aside>
        )}
      </div>

      {newCard && (
        <NewCardDialog pid={pid} sprint={sprint} blocked={blocked} onClose={() => navigate(href.home(pid))} />
      )}
    </div>
  );
}

function KanbanAttentionQueue({
  pid,
  cards,
  openId,
  onToggle,
  onReview,
}: {
  pid: string;
  cards: CardSummary[];
  developers?: { user: string; name: string }[];
  openId: string | null;
  onToggle: (id: string) => void;
  onReview: () => void;
}) {
  const sorted = [...cards].sort((a, b) => Date.parse(a.updatedAt ?? "") - Date.parse(b.updatedAt ?? ""));
  return (
    <section
      aria-label={t("ui.needs.you")}
      className="kanban-attention overflow-hidden rounded-2xl border border-line bg-panel"
      style={{ background: "linear-gradient(180deg,#f5a5240f,var(--panel))" }}
    >
      <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-3.5">
        <span className="size-2 animate-pulse rounded-full bg-you" aria-hidden />
        <b className="text-[15px] font-semibold text-text">{t("ui.needs.you")}</b>
        <span className="text-xs font-medium text-muted tabular-nums">{cards.length}</span>
        <span className="text-[12.5px] text-faint">{t("ui.one.decision.per.line.oldest.first")}</span>
        <Button variant="you" size={36} className="ml-auto" iconRight="arrow" onClick={onReview}>
          {t("ui.review.in.sequence")}
        </Button>
      </div>
      {sorted.map((c) => {
        const open = openId === c.id;
        const d = pendingDecision(c)!;
        const bad = kanbanKind(c) === "bad";
        const strip = bad ? STATUS_TONE.bad.dot : STATUS_TONE.you.dot;
        return (
          <div
            key={c.id}
            className={`kanban-dec ${open ? "kanban-dec--open" : ""}`}
            style={{ boxShadow: `inset 3px 0 0 ${strip}` }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              className="kanban-dec-top"
              onClick={() => onToggle(c.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggle(c.id);
                }
              }}
            >
              <span className={`font-mono text-xs ${bad ? "text-bad-ink" : "text-you-ink"}`}>{c.id}</span>
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                <TypeChip type={c.type} />
                <span className="truncate">{c.title}</span>
              </span>
              <span className="truncate text-xs text-muted">{t(PHASE_LABEL[c.phase])}</span>
              <span className={`truncate text-[13px] font-medium ${bad ? "text-bad-ink" : "text-you-ink"}`}>
                {d.reason ? t(d.reason, d.vars) : t(decisionLabel(d))}
              </span>
              <span className="text-right text-xs text-faint tabular-nums whitespace-nowrap">
                {relative(c.updatedAt)}
              </span>
              <span className="grid place-items-center text-muted" aria-hidden>
                <DsIcon
                  name="chev"
                  size={16}
                  className={open ? "rotate-90 transition-transform" : "transition-transform"}
                />
              </span>
            </div>
            {open && (
              <div className="kanban-dec-detail flex flex-wrap items-center gap-2 px-[18px] py-2">
                <span className="min-w-0 flex-[1_1_260px] text-[13px] leading-5 text-text-2">
                  {d.reason ? t(d.reason, d.vars) : t(decisionLabel(d))}
                </span>
                <Button
                  variant="you"
                  size={32}
                  onClick={() => navigate(d.kind !== "blocked" ? href.card(pid, c.id, d.screen) : href.card(pid, c.id))}
                >
                  {t(decisionLabel(d))}
                </Button>
                <Button variant="ghost" size={32} onClick={() => navigate(href.card(pid, c.id))}>
                  {t("ui.open.card")}
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function KanbanList({
  pid,
  list,
  developers,
  onClear,
  filterCount,
}: {
  pid: string;
  list: CardListState;
  developers: { user: string; name: string }[] | undefined;
  onClear: () => void;
  filterCount: number;
}) {
  const cards = list.items;
  return (
    <DataTable>
      <DataTableHead
        className="kanban-list-head"
        columns={[
          t("ui.card.2"),
          t("ui.status"),
          t("ui.step"),
          t("ui.owner"),
          t("ui.tests"),
          t("ui.cost.2"),
          t("ui.updated"),
        ]}
      />
      {cards.map((c) => {
        const kind = kanbanKind(c);
        const tone =
          kind === "you"
            ? "you"
            : kind === "bad"
              ? "bad"
              : kind === "agent"
                ? "agent"
                : kind === "ok"
                  ? "ok"
                  : "neutral";
        const f = c.facts;
        return (
          <DataTableRow
            key={c.id}
            className="kanban-list-row"
            onClick={() => navigate(c.situation === "agent" ? href.live(pid, c.id) : href.card(pid, c.id))}
          >
            <span className="flex min-w-0 items-center gap-2">
              <TypeChip type={c.type} />
              <span className="font-mono text-xs">{c.id}</span>
              <span className="truncate font-medium">{c.title}</span>
            </span>
            <StatusChip tone={tone}>{t(SITUATION_LABELS[kind as Exclude<KanbanSituationFilter, "all">])}</StatusChip>
            <span className="truncate text-sm text-muted">{t(PHASE_LABEL[c.phase])}</span>
            <span className="truncate text-sm">{developerName(f.createdBy, developers)}</span>
            <span className="tabular-nums text-sm">{f.tests.total ? `${f.tests.passed}/${f.tests.total}` : "–"}</span>
            <span className="tabular-nums text-sm">{money(c.cost)}</span>
            <span className="text-sm text-faint tabular-nums">{relative(c.updatedAt)}</span>
          </DataTableRow>
        );
      })}
      {!list.loading && !cards.length && (
        <div className="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted">
          {t("ui.no.cards.match.these.filters")}
          <ClearFiltersButton count={filterCount} onClear={onClear} />
        </div>
      )}
      {list.hasMore && (
        <div className="p-2">
          <ShowMore onClick={list.loadMore} busy={list.loadingMore} />
        </div>
      )}
    </DataTable>
  );
}
