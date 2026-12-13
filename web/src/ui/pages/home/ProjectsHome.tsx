import { initials } from "../../../domain/profile.ts";
import type { AttentionItem } from "../../../domain/attention.ts";
import { decisionsForHome, formatAttentionAge } from "../../../domain/attention.ts";
import {
  costChange,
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
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { FilterField } from "../../../shared/ui/ds/filter-field.tsx";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import { KpiCard } from "../../../shared/ui/ds/kpi-card.tsx";
import { LegendButton } from "../../../shared/ui/ds/legend-button.tsx";
import { PageHead } from "../../../shared/ui/ds/page-head.tsx";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { ProgressBar } from "../../../shared/ui/ds/progress-bar.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip, type CardType } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { OrchMark } from "../../../shared/ui/icons/index.ts";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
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
import { Dialog } from "../../components/common.tsx";
import { HealthDialog } from "../../components/health.tsx";
import { Spark } from "../../components/spark.tsx";
import { money, t as tr } from "../../i18n/index.ts";
import { href, Link, navigate } from "../../router/index.ts";
import { WORD } from "../../words.ts";
import { HOME_LEGEND, ORDER_KEY, STRIP_COLOR, VIEW_KEY } from "./constants.ts";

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

const ONBOARD_STEPS = [
  {
    title: "Abrir a pasta do repositório",
    detail: "Escolha a pasta git do projeto. Nada é copiado — o orch trabalha nos arquivos dela.",
    cta: "Abrir pasta",
  },
  {
    title: "Iniciar o projeto",
    detail: "Cria o .orch/, agentes e skills e resolve o que o doctor conserta sozinho.",
    cta: "Iniciar projeto",
  },
  {
    title: "Criar a primeira sprint",
    detail: "Organize o trabalho em sprints para os agentes começarem nos cards.",
    cta: "Ir para sprints",
  },
  {
    title: "Especificar o primeiro card",
    detail: "Descreva o que entregar; o orch orquestra especificação, implementação e revisão.",
    cta: "Abrir o quadro",
  },
] as const;

function hue(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}

function greetingName(profileName: string | undefined) {
  const h = new Date().getHours();
  const part = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const name = profileName?.trim() || "você";
  return `${part}, ${name}`;
}

function stripTone(strip: HomeStrip): StatusTone {
  if (strip === "you") return "you";
  if (strip === "bad" || strip === "gone") return "bad";
  if (strip === "agent") return "agent";
  if (strip === "ok") return "ok";
  return "neutral";
}

function asCardType(type: string): CardType | null {
  if (type === "feature" || type === "bug" || type === "hotfix") return type;
  return null;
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
  if (strip === "you")
    return tr("{n} decisão(ões) esperando você", { n: s?.waiting ?? 0 });
  if (strip === "agent") return tr("{n} agente(s) trabalhando", { n: s?.agents ?? 0 });
  if (strip === "bad")
    return doctorPending > 0
      ? tr(doctorPending === 1 ? "1 pendência do doctor" : "{n} pendências do doctor", { n: doctorPending })
      : tr("Erro no agente ou bloqueio");
  if (strip === "nosprint") return tr("Sem sprint: crie a próxima");
  if (strip === "start") return p.git ? tr("Para iniciar") : tr("Para iniciar · sem git");
  if (strip === "gone") return tr("Pasta não encontrada");
  return tr("Em dia");
}

function subline(p: Project, s?: ProjectSummary) {
  if (!p.initialized || !p.exists) return p.path;
  const sprint = s?.sprint
    ? tr("Sprint {id}, dia {d} de {n}", { id: s.sprint.id, d: s.sprint.day, n: s.sprint.workingDays })
    : s
      ? tr("sem sprint hoje")
      : "";
  return [s?.stack, sprint].filter(Boolean).join(" · ") || p.path;
}

/** Subtitle when no errors: match mockup phrasing without over-using missing tr keys. */
function homeSubtitle(badCount: number, waiting: number, youProjects: number, agents: number): string {
  if (badCount > 0) {
    const err = badCount === 1 ? "1 projeto com erro no agente." : `${badCount} projetos com erro no agente.`;
    if (waiting > 0) {
      const dec = waiting === 1 ? "1 decisão espera você." : `${waiting} decisões esperam você.`;
      return `${err} ${dec}`;
    }
    return err;
  }
  if (waiting > 0) {
    return `${waiting} ${waiting === 1 ? "decisão espera" : "decisões esperam"} você em ${youProjects} ${
      youProjects === 1 ? "projeto." : "projetos."
    }.`;
  }
  if (agents > 0) {
    return `${agents} ${agents === 1 ? "agente está trabalhando." : "agentes estão trabalhando."} Nada espera você agora.`;
  }
  return "Tudo em dia. Nenhum agente rodando.";
}

export function ProjectsPage() {
  const studio = useStudio();
  const projectsQuery = useProjectsQuery();
  const projects = projectsQuery.data ?? [];
  const profile = useProfile();
  const attention = useAttention();
  const filterRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  const initIds = useMemo(
    () => projects.filter((p) => p.initialized && p.exists).map((p) => p.id),
    [projects],
  );
  const summaryQueries = useQueries({
    queries: initIds.map((id) => summaryQueryOptions(studio.api, id)),
  });
  const summariesLoading = summaryQueries.some((q) => q.isLoading || q.isFetching);
  const loading = projectsQuery.isLoading || summariesLoading;

  const health = useHealthMap(initIds);
  const summaries = useSummariesMap(initIds);

  const [opening, setOpening] = useState(false);
  const [view, setView] = useState<HomeView>(() =>
    typeof localStorage !== "undefined" && localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid",
  );
  const [situation, setSituation] = useState<HomeSituationFilter>("all");
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState<string[]>([]);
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
  const costDelta =
    costBefore > 0 ? Math.round(((costTotal - costBefore) / costBefore) * 100) : null;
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
    ? tr("Carregando seus projetos…")
    : projects.length === 0
      ? tr("Especifique. Orquestre. Revise. Entregue.")
      : homeSubtitle(badCount, waiting, youProjects, agents);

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
      ? `Time: ${team.map((id) => peopleMap.find((x) => x.id === id)?.name ?? id).join(", ")}`
      : "";

  const hasSide = !loading && projects.length > 0;

  return (
    <div
      ref={pageRef}
      className="page projects-page flex flex-col gap-5 outline-none"
      tabIndex={0}
      onKeyDown={onPageKey}
    >
      <PageHead title={greetingName(profile?.name)} sub={subtitle} />

      <div className={hasSide ? "home-layout home-layout--side" : "home-layout"}>
        <div className="min-w-0 flex flex-col gap-[18px]">
          {loading ? (
            <HomeLoadingSkeleton />
          ) : projects.length === 0 ? (
            <FirstUseOnboarding onOpen={() => setOpening(true)} />
          ) : (
            <>
              <KpiRow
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
                <AttentionQueue
                  items={decisions}
                  openId={openDecision}
                  onToggle={(id) => setOpenDecision((cur) => (cur === id ? null : id))}
                  onReviewSequence={() => {
                    const first = [...decisions].sort(
                      (a, b) => (a.ageSeconds ?? 0) - (b.ageSeconds ?? 0),
                    )[0];
                    if (first?.href.startsWith("/")) navigate(first.href);
                  }}
                />
              )}

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FilterField
                    inputRef={filterRef}
                    value={query}
                    onValue={setQuery}
                    placeholder="Buscar ou filtrar…"
                    label="Buscar ou filtrar projetos"
                    sections={[
                      {
                        id: "h-ord",
                        title: "Prioridade",
                        value: order,
                        onChange: (k) => pickOrder(k as HomeOrder),
                        options: [
                          { k: "priority", label: "Prioridade" },
                          { k: "recent", label: "Mais recentes" },
                          { k: "name", label: "Nome (A–Z)" },
                        ],
                      },
                    ]}
                    tokens={[
                      ...(team.length
                        ? [{ id: "time", label: peopleToken, onRemove: () => setTeam([]) }]
                        : []),
                      ...(order !== "priority"
                        ? [
                            {
                              id: "ord",
                              label: `Ordem: ${order === "recent" ? "Mais recentes" : "Nome (A–Z)"}`,
                              onRemove: () => pickOrder("priority"),
                            },
                          ]
                        : []),
                    ]}
                    onClear={() => {
                      setTeam([]);
                      pickOrder("priority");
                    }}
                    people={{
                      id: "h-time",
                      title: "Time",
                      people: peopleMap,
                      selected: team,
                      onChange: setTeam,
                    }}
                  />
                  <LegendButton
                    items={HOME_LEGEND}
                    title="Legenda das cores"
                    foot="Passe o mouse sobre a faixa de um card para ver o estado."
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SegGroup
                    scroll
                    tabs
                    label="Situação"
                    value={situation}
                    onChange={setSituation}
                    items={[
                      { k: "all", label: "Todos", count: counts.all },
                      {
                        k: "you",
                        label: "Precisa de você",
                        count: counts.you,
                        bar: STRIP_COLOR.you,
                        ink: STATUS_TONE.you.ink,
                      },
                      {
                        k: "bad",
                        label: "Com erro",
                        count: counts.bad,
                        bar: STRIP_COLOR.bad,
                        ink: STATUS_TONE.bad.ink,
                      },
                      {
                        k: "agent",
                        label: "Agentes",
                        count: counts.agent,
                        bar: STRIP_COLOR.agent,
                        ink: STATUS_TONE.agent.ink,
                      },
                      {
                        k: "ok",
                        label: "Em dia",
                        count: counts.ok,
                        bar: STRIP_COLOR.ok,
                        ink: STATUS_TONE.ok.ink,
                      },
                      {
                        k: "idle",
                        label: "Parados",
                        count: counts.idle,
                        bar: STRIP_COLOR.start,
                      },
                    ]}
                  />
                  <div className="ml-auto flex">
                    <SegGroup
                      label="Visualização"
                      value={view}
                      onChange={pickView}
                      items={[
                        {
                          k: "grid",
                          icon: <DsIcon name="grid" size={16} />,
                          aria: tr("Ver em grade"),
                        },
                        {
                          k: "list",
                          icon: <DsIcon name="list" size={16} />,
                          aria: tr("Ver em lista"),
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>

              {shown.length === 0 ? (
                <EmptyState
                  icon="search"
                  title={tr("Nenhum projeto nesta situação")}
                  text={tr("Ajuste os filtros ou limpe a busca para ver mais projetos.")}
                >
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSituation("all");
                      setQuery("");
                      setTeam([]);
                    }}
                  >
                    Limpar filtros
                  </Button>
                </EmptyState>
              ) : view === "grid" ? (
                <div className="home-card-grid">
                  {shown.map((p) => (
                    <ProjectCard
                      key={p.id}
                      project={p}
                      summary={summaries[p.id]}
                      strip={stripOf(p)}
                      attention={attention.items}
                    />
                  ))}
                </div>
              ) : (
                <DataTable className="home-list" aria-label={tr("Projetos")}>
                  <DataTableHead
                    className="home-list-grid"
                    columns={[
                      tr("Projeto"),
                      "Status",
                      "Sprint",
                      tr(WORD.inProgress),
                      tr(WORD.you),
                      tr("{what} · 7 dias", { what: tr(WORD.cost) }),
                      "Equipe",
                      <span key="act" className="sr-only">
                        Ações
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
                    />
                  ))}
                </DataTable>
              )}
            </>
          )}
        </div>

        {hasSide && (
          <aside className="home-side flex flex-col gap-4">
            <Panel title="Agora">
              {liveFeed.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-0 p-0">
                  {liveFeed.map((l) => (
                    <li
                      key={`${l.pid}-${l.card}`}
                      className="flex gap-2.5 border-t border-line py-2 first:border-t-0 first:pt-0"
                    >
                      <span
                        className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-agent"
                        aria-hidden
                      />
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
                <p className="m-0 text-[13px] text-muted">
                  Nenhum agente rodando. Quando um card estiver em andamento, a ação mais recente do agente aparece
                  aqui.
                </p>
              )}
            </Panel>
            <Panel title="Atalhos">
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px] text-muted">
                <li className="flex items-center gap-2.5">
                  <Kbd>/</Kbd>
                  Filtrar projetos
                </li>
                <li className="flex items-center gap-2.5">
                  <Kbd>G</Kbd>
                  Grade ou lista
                </li>
                <li className="flex items-center gap-2.5">
                  <Kbd>N</Kbd>
                  Novo projeto
                </li>
              </ul>
            </Panel>
          </aside>
        )}
      </div>

      {opening && <OpenProject onClose={() => setOpening(false)} />}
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

function FirstUseOnboarding({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex flex-col items-center gap-6 rounded-2xl border border-line bg-panel px-6 py-8">
      <OrchMark size={56} />
      <div className="text-center">
        <h3 className="m-0 text-[22px] font-bold tracking-tight">Comece pelo seu primeiro projeto</h3>
        <p className="mt-2 max-w-[480px] text-muted">
          Quatro passos do repositório à primeira entrega. O orch prepara o que faltar.
        </p>
      </div>
      <Button variant="primary" icon="folder" onClick={onOpen}>
        {tr("Novo projeto")}
      </Button>
      <ol className="m-0 grid w-full max-w-[640px] list-none gap-3 p-0 sm:grid-cols-2">
        {ONBOARD_STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-line-2 bg-raised p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-faint">
              Passo {i + 1}
            </div>
            <div className="mt-1 font-semibold text-text">{s.title}</div>
            <p className="mt-1 mb-0 text-[12.5px] leading-snug text-muted">{s.detail}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function KpiRow({
  waiting,
  youProjects,
  agents,
  openCards,
  readyCount,
  costTotal,
  costDelta,
  costDays,
  onFilterYou,
  onFilterAgent,
}: {
  waiting: number;
  youProjects: number;
  agents: number;
  openCards: number;
  readyCount: number;
  costTotal: number;
  costDelta: number | null;
  costDays: number[];
  onFilterYou: () => void;
  onFilterAgent: () => void;
}) {
  const costSub =
    costDelta === null
      ? costTotal
        ? "sem base de comparação"
        : "nenhum uso de IA"
      : `${costDelta > 0 ? "+" : ""}${costDelta}% vs. semana anterior`;

  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        className="min-w-0 flex-[1_1_180px] cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterYou}
      >
        <KpiCard
          label={tr(WORD.you)}
          value={String(waiting)}
          sub={waiting ? `em ${youProjects} projeto${youProjects === 1 ? "" : "s"}` : "nada pendente"}
          tone="you"
          icon="hand"
        />
      </button>
      <button
        type="button"
        className="min-w-0 flex-[1_1_180px] cursor-pointer border-0 bg-transparent p-0 text-left"
        onClick={onFilterAgent}
      >
        <KpiCard
          label={tr(WORD.agents)}
          value={String(agents)}
          sub={agents ? "ao vivo agora" : "nenhum rodando"}
          tone="agent"
          icon="bot"
        />
      </button>
      <KpiCard
        className="min-w-0 flex-[1_1_180px]"
        label={tr(WORD.inProgress)}
        value={String(openCards)}
        sub={`em ${readyCount} projeto${readyCount === 1 ? "" : "s"}`}
        tone="neutral"
        icon="card"
      />
      <div className="relative min-w-0 flex-[1_1_180px]">
        <KpiCard
          label={tr("{what} · 7 dias", { what: tr(WORD.cost) })}
          value={money(costTotal)}
          sub={costSub}
          tone="neutral"
          icon="coin"
        />
        <div className="pointer-events-none absolute top-11 right-4 w-[70px]">
          <Spark values={costDays} color="var(--faint)" height={30} />
        </div>
      </div>
    </div>
  );
}

function AttentionQueue({
  items,
  openId,
  onToggle,
  onReviewSequence,
}: {
  items: AttentionItem[];
  openId: string | null;
  onToggle: (cardId: string) => void;
  onReviewSequence: () => void;
}) {
  const sorted = [...items].sort((a, b) => (b.ageSeconds ?? 0) - (a.ageSeconds ?? 0));
  return (
    <section
      aria-label="Fila de decisões"
      className="home-attention overflow-hidden rounded-2xl border border-[#3a2f18] bg-panel"
      style={{ background: "linear-gradient(180deg,#f5a5240f,var(--panel))" }}
    >
      <div className="flex flex-wrap items-center gap-2.5 px-[18px] py-3.5">
        <span className="size-2 animate-pulse rounded-full bg-you" aria-hidden />
        <b className="text-[15px] font-semibold text-text">Esperando você</b>
        <span className="text-xs font-medium text-muted">
          {items.length} decisões · da mais antiga para a mais nova
        </span>
        <Button variant="you" size={36} className="ml-auto" iconRight="arrow" onClick={onReviewSequence}>
          Revisar em sequência
        </Button>
      </div>
      {sorted.map((d) => {
        const open = openId === d.card;
        const cardType = asCardType(d.type);
        return (
          <div
            key={`${d.pid}-${d.card}`}
            className={`home-dec ${open ? "home-dec--open" : ""}`}
            style={{ boxShadow: `inset 3px 0 0 ${STRIP_COLOR.you}` }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              className="home-dec-top"
              onClick={() => onToggle(d.card)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggle(d.card);
                }
              }}
            >
              <span className="font-mono text-xs text-you-ink">{d.card}</span>
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                {cardType ? <TypeChip type={cardType} /> : null}
                <span className="truncate">{d.title}</span>
              </span>
              <span className="truncate rounded-md border border-line-2 bg-raised px-2 py-0.5 text-xs text-text-2">
                {d.projectName}
              </span>
              <span className="truncate text-[12.5px] text-muted">
                {d.phase} · {d.ask}
              </span>
              <span className="text-right text-xs text-faint tabular-nums whitespace-nowrap">
                {formatAttentionAge(d.ageSeconds)}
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
              <div className="home-dec-detail flex flex-wrap items-center gap-2 px-[18px] py-2">
                <span className="min-w-0 flex-[1_1_260px] text-[13px] leading-5 text-text-2">
                  {d.ask}
                </span>
                <Button
                  variant="you"
                  size={32}
                  onClick={() => d.href.startsWith("/") && navigate(d.href)}
                >
                  Abrir revisão
                </Button>
                <Button
                  variant="ghost"
                  size={32}
                  onClick={() => navigate(href.card(d.pid, d.card))}
                >
                  Abrir card
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function ProjectPeople({
  project,
  list,
}: {
  project: Project;
  list: ProjectSummary["developers"];
}) {
  const others = list.filter((x) => x.user !== project.owner);
  return (
    <span className="inline-flex">
      {project.owner && (
        <span
          className="avatar initials owner z-[1]"
          title={project.ownerName || project.owner}
        >
          {initials(project.ownerName, project.owner)}
        </span>
      )}
      {others.map((x, i) => (
        <span
          key={x.user}
          className="avatar initials"
          style={{ marginLeft: project.owner || i ? -7 : 0 }}
          title={x.name || x.user}
        >
          {x.initials}
        </span>
      ))}
    </span>
  );
}

function ProjectMenu({ project: p }: { project: Project }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    }
  };

  const run = (fn: () => Promise<unknown>) => {
    setOpen(false);
    void act(fn);
  };

  return (
    <div className="menu-anchor relative" ref={box} onClick={(e) => e.stopPropagation()}>
      <IconButton
        icon="more"
        label={tr("Mais ações de {name}", { name: p.name })}
        open={open}
        size={32}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div className="menu" role="menu" style={{ right: 0, left: "auto", minWidth: 280 }}>
          {p.exists && (
            <button type="button" role="menuitem" className="menu-item" onClick={() => run(() => studio.openInEditor(p.id))}>
              <span className="menu-mark">
                <DsIcon name="edit" size={14} />
              </span>
              {tr("Abrir no editor")}
            </button>
          )}
          {p.exists && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => run(() => studio.api.revealProject(p.id))}
            >
              <span className="menu-mark">
                <DsIcon name="eye" size={14} />
              </span>
              {tr("Mostrar a pasta")}
            </button>
          )}
          {p.initialized && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setOpen(false);
                void act(async () => {
                  setUpdating(true);
                  try {
                    await studio.api.updateProjectFiles(p.id);
                    await studio.loadProjects();
                    studio.toast("ok", "Arquivos do Orch Studio de {name} atualizados", undefined, {
                      name: p.name,
                    });
                  } finally {
                    setUpdating(false);
                  }
                });
              }}
            >
              <span className="menu-mark">
                <DsIcon name="refresh" size={14} />
              </span>
              {updating ? tr("Atualizando…") : tr("Atualizar os arquivos do Orch Studio neste projeto")}
            </button>
          )}
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-item bad" onClick={() => run(() => studio.forgetProject(p.id))}>
            <span className="menu-mark">
              <DsIcon name="x" size={14} />
            </span>
            {tr("Remover da lista (não apaga nada)")}
          </button>
        </div>
      )}
    </div>
  );
}

function StartButton({ project: p }: { project: Project }) {
  const studio = useStudio();
  const busy = useStudioState((x) => x.busy);
  return (
    <Button
      variant="primary"
      size={36}
      icon="sparkle"
      disabled={busy === "prepare"}
      title={tr("git init (se faltar), orch init e o que o doctor resolve sozinho")}
      onClick={async (e) => {
        e.stopPropagation();
        if (await studio.prepareProject(p.id)) void studio.loadHealth(p.id);
      }}
    >
      {busy === "prepare" ? tr("Iniciando…") : tr("Iniciar projeto")}
    </Button>
  );
}

function ProjectCard({
  project: p,
  summary: s,
  strip,
  attention,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
}) {
  const health = useProjectHealth(p.id);
  const [doctor, setDoctor] = useState(false);
  const [c1, c2] = hue(p.name);
  const doctorPending = health?.pending.length ?? 0;
  const change = s ? costChange(s) : null;
  const target = projectTargetHref(p, s, strip, attention);
  const tone = stripTone(strip);
  const dashed = strip === "start";

  const go = () => {
    if (target) navigate(target);
  };

  return (
    <article
      className={`home-card flex flex-col gap-3.5 overflow-hidden rounded-2xl border bg-panel px-5 py-[18px] pl-[22px] transition-[border-color,transform] ${
        target ? "cursor-pointer hover:-translate-y-px hover:border-[#4a5688]" : ""
      } ${dashed ? "border-dashed border-[#4a5688]" : "border-line"}`}
      style={{ boxShadow: `inset 3px 0 0 ${STRIP_COLOR[strip]}` }}
      title={`Faixa: ${stripLabel(p, strip, s, doctorPending)}`}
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
            {strip === "start" ? "Ainda não é um projeto do orch" : subline(p, s)}
          </div>
        </div>
        <ProjectMenu project={p} />
      </div>

      <div className="flex min-h-[26px] flex-nowrap items-center gap-2">
        {strip !== "ok" && (
          <StatusChip tone={tone}>{stripLabel(p, strip, s, doctorPending)}</StatusChip>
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
              {tr(doctorPending === 1 ? "1 pendência do doctor" : "{n} pendências do doctor", {
                n: doctorPending,
              })}
            </StatusChip>
          </button>
        )}
        <span className="flex-1" />
        <ProjectPeople project={p} list={s?.developers ?? []} />
      </div>

      {strip === "start" ? (
        <div className="flex flex-1 flex-col gap-3">
          <span className="text-xs text-faint">{p.path}</span>
          <p className="m-0 text-[13px] text-muted">
            {p.git
              ? tr(
                  "Iniciar cria o .orch/, os agentes e as skills, lê a stack e resolve o que o doctor resolve sozinho.",
                )
              : tr(
                  "A pasta ainda não tem git. Iniciar roda o git init, cria o .orch/, os agentes e as skills e resolve o que o doctor resolve sozinho.",
                )}
          </p>
          <div onClick={(e) => e.stopPropagation()}>
            <StartButton project={p} />
          </div>
        </div>
      ) : strip === "gone" ? (
        <p className="m-0 text-[13px] text-muted">
          {tr("A pasta não está mais neste caminho. Tire da lista pelo menu ⋯.")}
        </p>
      ) : (
        <>
          {s?.sprint ? (
            <div className="min-h-[44px]">
              <div className="mb-1.5 flex justify-between text-[11.5px] font-semibold tracking-wide text-faint uppercase">
                <span>
                  {tr("Sprint {id}", { id: s.sprint.id })}
                </span>
                <span className="tabular-nums">
                  dia {s.sprint.day} de {s.sprint.workingDays}
                </span>
              </div>
              <ProgressBar
                pct={(s.sprint.day / s.sprint.workingDays) * 100}
                tone="neutral"
                label={tr("Sprint {id}", { id: s.sprint.id })}
              />
            </div>
          ) : (
            <div className="flex min-h-[44px] items-center rounded-[10px] border border-dashed border-line-2 px-2.5 text-[11.5px] font-semibold tracking-wide text-faint uppercase">
              Nenhuma sprint ativa. Crie a próxima para os agentes começarem.
            </div>
          )}
          <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-3.5">
            <Metric
              label={tr(WORD.inProgress)}
              value={String(s?.open ?? "–")}
              extra={
                s ? (
                  <Spark values={s.openByDay} color="var(--faint)" width={56} height={32} />
                ) : undefined
              }
            />
            <Metric
              label={tr(WORD.you)}
              value={String(s?.waiting ?? "–")}
              valueClass={s?.waiting ? "text-you" : undefined}
              foot={s && s.agents > 0 ? tr("{n} com agentes", { n: s.agents }) : undefined}
            />
            <Metric
              label={tr("{what} · 7 dias", { what: tr(WORD.cost) })}
              value={s ? money(s.cost) : "–"}
              valueSize="text-lg"
              extra={s ? <Spark values={s.costByDay} color="var(--faint)" width={44} height={32} /> : undefined}
              foot={
                change === null
                  ? s?.cost
                    ? "sem base de comparação"
                    : s
                      ? "nenhum uso de IA"
                      : undefined
                  : `${change > 0 ? "+" : ""}${change}% vs. semana anterior`
              }
            />
          </div>
          <div className="mt-auto flex flex-wrap gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
            <CardCta project={p} summary={s} strip={strip} attention={attention} />
          </div>
        </>
      )}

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
      <div className="truncate text-[11.5px] font-semibold tracking-wide text-faint uppercase whitespace-nowrap">
        {label}
      </div>
      <div className="flex h-8 items-center gap-2">
        <b className={`font-bold tabular-nums ${valueSize} ${valueClass ?? "text-text"}`}>{value}</b>
        {extra}
      </div>
      <div className="h-[18px] truncate text-xs text-faint">{foot}</div>
    </div>
  );
}

function CardCta({
  project: p,
  summary: s,
  strip,
  attention,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
}) {
  const target = projectTargetHref(p, s, strip, attention);
  if (strip === "start") return <StartButton project={p} />;
  if (!target) return null;
  const variant = strip === "you" ? "you" : strip === "agent" ? "neutral" : "neutral";
  const label =
    strip === "you"
      ? "Revisar decisões"
      : strip === "agent"
        ? "Ver ao vivo"
        : strip === "nosprint"
          ? "Criar sprint"
          : strip === "bad"
            ? "Resolver"
            : "Abrir projeto";
  return (
    <Button
      variant={variant}
      size={32}
      iconRight="arrow"
      onClick={() => navigate(target)}
    >
      {strip === "agent" && (
        <span className="mr-1 inline-block size-2 animate-pulse rounded-full bg-agent" aria-hidden />
      )}
      {label}
    </Button>
  );
}

function ProjectListRow({
  project: p,
  summary: s,
  strip,
  attention,
}: {
  project: Project;
  summary?: ProjectSummary;
  strip: HomeStrip;
  attention: AttentionItem[];
}) {
  const health = useProjectHealth(p.id);
  const doctorPending = health?.pending.length ?? 0;
  const [c1, c2] = hue(p.name);
  const target = projectTargetHref(p, s, strip, attention);
  const tone = stripTone(strip);
  const dash = <span className="text-faint">–</span>;
  const ready = strip !== "start" && strip !== "gone";

  return (
    <DataTableRow
      className="home-list-grid relative cursor-pointer"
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
            {strip === "start" ? "Ainda não é um projeto do orch" : s?.stack || p.path}
          </span>
        </span>
      </span>
      <span>
        {strip !== "ok" ? (
          <StatusChip tone={tone}>{stripLabel(p, strip, s, doctorPending)}</StatusChip>
        ) : null}
      </span>
      <span className="truncate text-[13px] text-text-2 tabular-nums">
        {ready && s?.sprint ? (
          <>
            {tr("Sprint {id}", { id: s.sprint.id })}{" "}
            <span className="text-muted">
              · dia {s.sprint.day}/{s.sprint.workingDays}
            </span>
          </>
        ) : ready ? (
          <span className="text-muted">Sem sprint</span>
        ) : (
          dash
        )}
      </span>
      <span className="text-right text-base font-bold tabular-nums">{ready ? s?.open ?? dash : dash}</span>
      <span className="text-right text-base font-bold tabular-nums text-you">
        {ready ? s?.waiting ?? dash : dash}
      </span>
      <span className="text-right text-sm font-semibold tabular-nums">
        {ready && s ? money(s.cost) : dash}
      </span>
      <span>
        <ProjectPeople project={p} list={s?.developers ?? []} />
      </span>
      <span className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {strip === "start" && <StartButton project={p} />}
        <ProjectMenu project={p} />
        {target && (
          <Link to={target} className="icon-btn" aria-label={tr("Abrir {name}", { name: p.name })}>
            <DsIcon name="arrow" size={17} />
          </Link>
        )}
      </span>
    </DataTableRow>
  );
}

function OpenProject({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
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
    if (project.initialized) navigate(href.home(project.id));
  };

  return (
    <Dialog
      title={tr("Abrir projeto")}
      subtitle={tr("Escolha a pasta do repositório. Nada é copiado: o orch trabalha nos arquivos dela.")}
      icon={<DsIcon name="folder" size={20} />}
      onClose={onClose}
      footer={
        <>
          <span className="faint text-xs">
            {listing?.orch
              ? tr("Esta pasta já usa o orch")
              : listing?.git
                ? tr("Repositório git sem orch: dá para iniciar depois")
                : listing
                  ? tr("Pasta sem git: o Iniciar projeto roda o git init")
                  : tr("Escolha uma pasta")}
          </span>
          <button type="button" className="btn ghost spacer" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button type="button" className="btn primary" disabled={!path || busy === "open"} onClick={() => open(path)}>
            {tr("Abrir esta pasta")}
          </button>
        </>
      }
    >
      <form
        className="row flex-nowrap"
        onSubmit={(e) => {
          e.preventDefault();
          void browse(path);
        }}
      >
        <input
          className="input mono flex-1 text-[12.5px]"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          aria-label={tr("Caminho da pasta")}
        />
        <button className="btn" type="submit">
          {tr("Ir")}
        </button>
      </form>
      {error && <span className="bad text-[12.5px]">{error}</span>}
      <div className="card list max-h-[360px] overflow-auto">
        {listing?.parent && (
          <button type="button" className="tree-row h-9" onClick={() => browse(listing.parent ?? undefined)}>
            <DsIcon name="chevdown" size={14} className="rotate-180" />
            ..
          </button>
        )}
        {listing?.folders.map((f) => (
          <div key={f.path} className="row flex-nowrap pr-2">
            <button type="button" className="tree-row h-9 flex-1" onClick={() => browse(f.path)}>
              <DsIcon name="folder" size={14} />
              {f.name}
              {f.orch && (
                <span className="chip ok ml-2">
                  {tr("orch")}
                </span>
              )}
              {!f.orch && f.git && (
                <span className="chip ml-2">
                  {tr("git")}
                </span>
              )}
            </button>
            {f.git && (
              <button type="button" className="btn sm" onClick={() => open(f.path)}>
                {tr("Abrir")}
              </button>
            )}
          </div>
        ))}
        {listing && !listing.folders.length && <div className="empty">{tr("Sem subpastas")}</div>}
      </div>
    </Dialog>
  );
}