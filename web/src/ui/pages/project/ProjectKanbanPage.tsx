import {
  boardColumn,
  decisionLabel,
  pendingDecision,
  PHASE_LABEL,
  type CardSummary,
  type CardType,
} from "../../../domain/card.ts";
import {
  columnForCard,
  filterKanbanCards,
  kanbanIsMine,
  kanbanKind,
  kanbanSituationCounts,
  KANBAN_STATE_COLUMNS,
  KANBAN_TYPE_COLUMNS,
  type KanbanOwnerFilter,
  type KanbanSituationFilter,
} from "../../../domain/kanban.ts";
import { pendingCount } from "../../../domain/git.ts";
import type { Project } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import type { Person } from "../../../shared/ui/ds/people-combo.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { summaryQueryOptions } from "../../../infrastructure/query/options.ts";
import { useBoard, useProfile, useStudio } from "../../context.tsx";
import { ControlBar } from "../../components/control-bar.tsx";
import { NewButton, useWorkBlock } from "../../components/new-menu.tsx";
import { relative } from "../../components/board.tsx";
import { locale, money, t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { WORD } from "../../words.ts";
import { GROUP_KEY, KANBAN_LEGEND, OWNER_KEY, VIEW_KEY } from "./constants.ts";
import { KanbanCard } from "./KanbanCard.tsx";
import { NewCardDialog } from "./new-card-dialog.tsx";
import { ProjectSetupPanel } from "./ProjectSetupPanel.tsx";

type KanbanView = "quadro" | "lista";
type KanbanGroup = "estado" | "tipo";

const SITUATION_LABELS: Record<Exclude<KanbanSituationFilter, "all">, string> = {
  you: "Precisa de você",
  bad: "Com erro",
  agent: "Agentes",
  ok: "Entregue",
  idle: "Parados",
};

const SITUATION_BAR: Record<Exclude<KanbanSituationFilter, "all">, string> = {
  you: STATUS_TONE.you.dot,
  bad: STATUS_TONE.bad.dot,
  agent: STATUS_TONE.agent.dot,
  ok: STATUS_TONE.ok.dot,
  idle: STATUS_TONE.neutral.dot,
};

const SITUATION_INK: Partial<Record<Exclude<KanbanSituationFilter, "all">, string>> = {
  you: STATUS_TONE.you.ink,
  bad: STATUS_TONE.bad.ink,
  agent: STATUS_TONE.agent.ink,
  ok: STATUS_TONE.ok.ink,
};

const COL_ICON: Record<string, DsIconName> = {
  bot: "bot",
  hand: "hand",
  play: "play",
  target: "target",
  check: "check",
  sparkle: "sparkle",
  bug: "bug",
  zap: "bolt",
};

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

  useEffect(() => {
    if (newCard && blocked) {
      studio.toast("error", blocked);
      navigate(href.home(pid), true);
    }
  }, [newCard, blocked, pid, studio]);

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

  const ownerCounts = useMemo(() => {
    const base = board.filter(
      (c) =>
        (typeFilter === "all" || c.type === typeFilter) &&
        (owners.length === 0 || owners.some((o) => o.toLowerCase() === c.facts.createdBy.toLowerCase())) &&
        (query.trim() === "" || `${c.id} ${c.title}`.toLowerCase().includes(query.trim().toLowerCase())),
    );
    return {
      mine: base.filter((c) => kanbanIsMine(c, profileEmail)).length,
      all: base.length,
    };
  }, [board, owners, profileEmail, query, typeFilter]);

  const filtered = useMemo(
    () =>
      filterKanbanCards(board, {
        query,
        type: typeFilter,
        owners,
        ownerScope,
        profileEmail,
        situation,
      }),
    [board, owners, ownerScope, profileEmail, query, situation, typeFilter],
  );

  const counts = useMemo(() => {
    const scopeCards = filterKanbanCards(board, {
      query,
      type: typeFilter,
      owners,
      ownerScope,
      profileEmail,
      situation: "all",
    });
    return kanbanSituationCounts(scopeCards);
  }, [board, owners, ownerScope, profileEmail, query, typeFilter]);

  const decisions = useMemo(() => board.filter((c) => pendingDecision(c)), [board]);
  const running = board.filter((c) => c.situation === "agent");
  const homolog = board.filter((c) => boardColumn(c) === "homolog");
  const done = board.filter((c) => c.situation === "done");

  const columns = group === "estado" ? KANBAN_STATE_COLUMNS : KANBAN_TYPE_COLUMNS;
  const columnCards = (key: string) =>
    filtered.filter((c) => columnForCard(c, group === "estado" ? "state" : "type") === key);

  const noMine =
    ownerScope === "mine" && !loading && board.length > 0 && !board.some((c) => kanbanIsMine(c, profileEmail));
  const colleagueBad = board.filter((c) => !kanbanIsMine(c, profileEmail) && kanbanKind(c) === "bad");
  const colleagueYou = board.filter((c) => !kanbanIsMine(c, profileEmail) && kanbanKind(c) === "you");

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
    ? tr("Sprint {id} · dia {d} de {n}", {
        id: summary.sprint.id,
        d: summary.sprint.day,
        n: summary.sprint.workingDays,
      })
    : tr("sem sprint hoje");
  const sub = [summary?.stack, sprintSub].filter(Boolean).join(" · ");

  const eyebrow = new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });

  const peopleToken =
    owners.length > 0
      ? `${tr("Dono")}: ${owners.map((id) => people.find((p) => p.id === id)?.name ?? id).join(", ")}`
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
    <div className="kanban-page flex flex-col gap-5 px-6 pb-10 pt-1.5 outline-none" tabIndex={0} onKeyDown={onPageKey}>
      <PageHead title={project.name} sub={sub || project.path} eyebrow={eyebrow}>
        <Button variant="ghost" size={36} icon="code" onClick={() => studio.openInEditor(pid)}>
          {tr("Abrir no editor")}
        </Button>
        <Button variant={gitPending ? "you" : "ghost"} size={36} icon="branch" onClick={() => navigate(href.git(pid))}>
          {gitPending ? tr("Commitar ({n})", { n: gitPending }) : tr("Commitar")}
        </Button>
        <NewButton pid={pid} />
      </PageHead>

      <ProjectSetupPanel pid={pid} />

      <div className="flex flex-wrap gap-3">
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
              label={tr(WORD.you)}
              value={String(decisions.length)}
              sub={decisions.length ? tr("o fluxo anda depois de cada decisão") : tr("nada esperando")}
              tone="you"
              icon="hand"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={tr(WORD.agents)}
              value={String(running.length)}
              sub={running.map((c) => c.id).join(", ") || tr("nenhum agora")}
              tone="agent"
              icon="bot"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={tr(WORD.staging)}
              value={String(homolog.length)}
              sub={homolog.map((c) => c.id).join(", ") || tr("nada validando")}
              tone="neutral"
              icon="target"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={tr(WORD.shipped)}
              value={String(done.length)}
              sub={tr("em produção")}
              tone="ok"
              icon="check"
            />
            <KpiCard
              className="min-w-0 flex-[1_1_150px]"
              label={tr(WORD.cost)}
              value={money(board.reduce((s, c) => s + c.cost, 0))}
              sub={tr("soma dos cards deste projeto")}
              tone="neutral"
              icon="coin"
            />
          </>
        )}
      </div>

      <div className={`home-layout ${!loading ? "home-layout--side" : ""}`}>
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

          <section aria-label={tr("Cards")} className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[15px] font-semibold text-text">{tr("Cards")}</b>
              <span className="text-[13px] text-faint tabular-nums">
                {loading
                  ? ""
                  : filtered.length === board.length
                    ? board.length
                    : `${filtered.length} de ${board.length}`}
              </span>
              <span className="ml-auto" />
              {view === "quadro" && (
                <SegGroup
                  label={tr("Agrupar por")}
                  value={group}
                  onChange={pickGroup}
                  items={[
                    { k: "estado", label: tr("Por estado") },
                    { k: "tipo", label: tr("Por tipo") },
                  ]}
                />
              )}
              <SegGroup
                tabs
                label={tr("Visualização")}
                value={view}
                onChange={pickView}
                items={[
                  { k: "quadro", icon: <DsIcon name="grid" size={16} />, aria: tr("Quadro") },
                  { k: "lista", icon: <DsIcon name="list" size={16} />, aria: tr("Lista") },
                ]}
              />
            </div>

            <ControlBar
              filterRow={
                <>
                  <SegGroup
                    label={tr("Dono dos cards")}
                    value={ownerScope}
                    onChange={(k) => pickOwner(k)}
                    items={[
                      {
                        k: "mine",
                        label: tr("Meus cards"),
                        icon: <DsIcon name="user" size={13} />,
                        count: ownerCounts.mine,
                      },
                      { k: "all", label: tr("Todos"), count: ownerCounts.all },
                    ]}
                  />
                  <FilterField
                    inputRef={filterRef}
                    value={query}
                    onValue={setQuery}
                    placeholder={tr("Buscar ou filtrar…")}
                    label={tr("Buscar ou filtrar cards")}
                    sections={[
                      {
                        id: "kb-tipo",
                        title: tr("Tipo"),
                        value: typeFilter,
                        onChange: (k) => setTypeFilter(k as "all" | CardType),
                        options: [
                          { k: "all", label: tr("Todos") },
                          { k: "feature", label: "feature", icon: <DsIcon name="sparkle" size={13} /> },
                          { k: "bug", label: "bug", icon: <DsIcon name="bug" size={13} /> },
                          { k: "hotfix", label: "hotfix", icon: <DsIcon name="bolt" size={13} /> },
                        ],
                      },
                    ]}
                    tokens={[
                      ...(typeFilter !== "all"
                        ? [{ id: "tipo", label: `${tr("Tipo")}: ${typeFilter}`, onRemove: () => setTypeFilter("all") }]
                        : []),
                      ...(owners.length ? [{ id: "dono", label: peopleToken, onRemove: () => setOwners([]) }] : []),
                    ]}
                    onClear={() => {
                      setTypeFilter("all");
                      setOwners([]);
                    }}
                    people={{
                      id: "kb-dono",
                      title: tr("Dono"),
                      people,
                      selected: owners,
                      onChange: (ids) => {
                        setOwners(ids);
                        if (ownerScope === "mine" && ids.some((id) => id !== profileEmail.toLowerCase())) {
                          pickOwner("all");
                          studio.toast("ok", tr("Filtro mudou para Todos: você escolheu cards de colegas"));
                        }
                      },
                    }}
                  />
                  <LegendButton
                    items={KANBAN_LEGEND}
                    title={tr("Legenda das cores")}
                    foot={tr("Passe o mouse sobre a faixa de um card para ver o estado.")}
                  />
                </>
              }
              situationRow={
                <SegGroup
                  scroll
                  label={tr("Filtrar por situação")}
                  value={situation}
                  onChange={setSituation}
                  items={[
                    { k: "all", label: tr("Todos"), count: counts.all },
                    ...(["you", "bad", "agent", "ok", "idle"] as const).map((k) => ({
                      k,
                      label: tr(SITUATION_LABELS[k]),
                      count: counts[k],
                      bar: SITUATION_BAR[k],
                      ink: SITUATION_INK[k],
                    })),
                  ]}
                />
              }
            />

            {ownerScope === "mine" && !loading && !noMine && (colleagueBad.length > 0 || colleagueYou.length > 0) && (
              <div className="kanban-note" role="status">
                <DsIcon name="users" size={14} className="text-faint" />
                {colleagueBad.length > 0 && (
                  <span className="text-bad-ink">
                    <span className="kanban-note-dot kanban-note-dot--bad" aria-hidden />
                    {tr(
                      colleagueBad.length === 1
                        ? "1 card de colega com erro na sprint"
                        : "{n} cards de colegas com erro na sprint",
                      {
                        n: colleagueBad.length,
                      },
                    )}
                  </span>
                )}
                {colleagueBad.length > 0 && colleagueYou.length > 0 && <span className="text-faint">·</span>}
                {colleagueYou.length > 0 && (
                  <span className="text-you-ink">
                    <span className="kanban-note-dot kanban-note-dot--you" aria-hidden />
                    {tr(
                      colleagueYou.length === 1
                        ? "1 card de colega precisa de você"
                        : "{n} cards de colegas precisam de você",
                      { n: colleagueYou.length },
                    )}
                  </span>
                )}
                <button type="button" className="kanban-note-link" onClick={() => pickOwner("all")}>
                  {tr("Ver todos")}
                </button>
              </div>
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
                title={tr("Sem cards seus")}
                text={tr("Nenhum card deste projeto foi criado por você com os filtros atuais.")}
              >
                <Button variant="ghost" size={36} onClick={() => pickOwner("all")}>
                  {tr("Ver todos os cards")}
                </Button>
              </EmptyState>
            ) : view === "quadro" ? (
              <div className="kanban-scroll">
                {columns.map((col) => {
                  const cs = columnCards(col.key);
                  return (
                    <section key={String(col.key)} className="kanban-col" aria-label={tr(col.title)}>
                      <header className="kanban-col-head">
                        <span style={{ color: col.color, display: "grid" }}>
                          <DsIcon name={COL_ICON[col.icon] ?? "card"} size={14} />
                        </span>
                        <span className="font-semibold">{tr(col.title)}</span>
                        <span className="kanban-col-count">{cs.length}</span>
                        {col.wip !== undefined && cs.length > col.wip && (
                          <span className="kanban-col-wip" title={tr("Limite de WIP")}>
                            WIP {col.wip}
                          </span>
                        )}
                      </header>
                      <div className="kanban-col-body">
                        {cs.map((c) => (
                          <KanbanCard
                            key={c.id}
                            pid={pid}
                            card={c}
                            fresh={c.id === created}
                            ownerLabel={developerName(c.facts.createdBy, summary?.developers)}
                          />
                        ))}
                        {!cs.length && (
                          <div className="kanban-col-empty">
                            <span className="kanban-col-empty-icon">
                              <DsIcon name={COL_ICON[col.icon] ?? "card"} size={16} />
                            </span>
                            <span>{tr(col.empty)}</span>
                          </div>
                        )}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <KanbanList pid={pid} cards={filtered} developers={summary?.developers} />
            )}
          </section>
        </div>

        {!loading && (
          <aside className="home-side flex flex-col gap-4">
            <Panel title={tr("Agora")}>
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
                <p className="m-0 text-[13px] text-muted">
                  {tr(
                    "Nenhum agente rodando. Quando um card estiver em andamento, a ação mais recente do agente aparece aqui.",
                  )}
                </p>
              )}
            </Panel>
            {summary?.sprint && (
              <Panel title={tr("Sprint {id}", { id: summary.sprint.id })}>
                <ProgressBar
                  pct={(summary.sprint.day / summary.sprint.workingDays) * 100}
                  label={tr("Progresso da sprint")}
                />
                <p className="mb-0 mt-2 text-[12.5px] text-muted">
                  {tr("Dia {d} de {n}", { d: summary.sprint.day, n: summary.sprint.workingDays })}
                </p>
              </Panel>
            )}
            <Panel title={tr("Atividade recente")}>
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
                <p className="m-0 text-[13px] text-muted">{tr("Nenhuma atividade registrada ainda.")}</p>
              )}
            </Panel>
          </aside>
        )}
      </div>

      {newCard && !blocked && <NewCardDialog pid={pid} sprint={sprint} onClose={() => navigate(href.home(pid))} />}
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
      aria-label={tr("Precisa de você")}
      className="kanban-attention overflow-hidden rounded-2xl border border-line bg-panel"
      style={{ background: "linear-gradient(180deg,#f5a5240f,var(--panel))" }}
    >
      <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-3.5">
        <span className="size-2 animate-pulse rounded-full bg-you" aria-hidden />
        <b className="text-[15px] font-semibold text-text">{tr("Precisa de você")}</b>
        <span className="text-xs font-medium text-muted tabular-nums">{cards.length}</span>
        <span className="text-[12.5px] text-faint">{tr("uma decisão por linha, a mais antiga primeiro")}</span>
        <Button variant="you" size={36} className="ml-auto" iconRight="arrow" onClick={onReview}>
          {tr("Revisar em sequência")}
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
              <span className="truncate text-xs text-muted">{tr(PHASE_LABEL[c.phase])}</span>
              <span className={`truncate text-[13px] font-medium ${bad ? "text-bad-ink" : "text-you-ink"}`}>
                {d.reason ? tr(d.reason, d.vars) : tr(decisionLabel(d))}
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
                  {d.reason ? tr(d.reason, d.vars) : tr(decisionLabel(d))}
                </span>
                <Button
                  variant="you"
                  size={32}
                  onClick={() => navigate(d.kind !== "blocked" ? href.card(pid, c.id, d.screen) : href.card(pid, c.id))}
                >
                  {tr(decisionLabel(d))}
                </Button>
                <Button variant="ghost" size={32} onClick={() => navigate(href.card(pid, c.id))}>
                  {tr("Abrir card")}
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
  cards,
  developers,
}: {
  pid: string;
  cards: CardSummary[];
  developers: { user: string; name: string }[] | undefined;
}) {
  return (
    <DataTable>
      <DataTableHead
        className="kanban-list-head"
        columns={[tr("Card"), tr("Situação"), tr("Etapa"), tr("Dono"), tr("Testes"), tr("Custo"), tr("Atualizado")]}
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
            <StatusChip tone={tone}>{tr(SITUATION_LABELS[kind])}</StatusChip>
            <span className="truncate text-sm text-muted">{tr(PHASE_LABEL[c.phase])}</span>
            <span className="truncate text-sm">{developerName(f.createdBy, developers)}</span>
            <span className="tabular-nums text-sm">{f.tests.total ? `${f.tests.passed}/${f.tests.total}` : "–"}</span>
            <span className="tabular-nums text-sm">{money(c.cost)}</span>
            <span className="text-sm text-faint tabular-nums">{relative(c.updatedAt)}</span>
          </DataTableRow>
        );
      })}
      {!cards.length && (
        <div className="px-4 py-8 text-center text-sm text-muted">{tr("Nenhum card com estes filtros.")}</div>
      )}
    </DataTable>
  );
}
