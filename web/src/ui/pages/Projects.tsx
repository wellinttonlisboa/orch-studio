import { initials } from "../../domain/profile.ts";
import { t as tr } from "../i18n/index.ts";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { WORD } from "../words.ts";
import { Segmented } from "../components/segmented.tsx";
import { money } from "../i18n/index.ts";
import { Spark } from "../components/spark.tsx";
import {
  involves,
  inState,
  costChange,
  projectState,
  type FolderListing,
  type Project,
  type ProjectState,
  type ProjectSummary,
} from "../../domain/project.ts";
import { UpdateBanner } from "../components/update.tsx";
import { Dialog, Empty } from "../components/common.tsx";
import { HealthDialog } from "../components/health.tsx";
import type { Health } from "../../domain/health.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { href, Link, navigate } from "../router.tsx";

export const OPEN_PROJECT_EVENT = "orch:open-project";

export function ProjectsPage() {
  const studio = useStudio();
  const projects = useStudioState((s) => s.projects);
  const summaries = useStudioState((s) => s.summaries);
  const health = useStudioState((s) => s.health);
  const profile = useStudioState((s) => s.profile);
  const [opening, setOpening] = useState(false);
  const [view, setView] = useState<"grid" | "list">(() =>
    localStorage.getItem("orch:projects-view") === "list" ? "list" : "grid",
  );
  const [filter, setFilter] = useState<"" | ProjectState>("");
  const [developer, setDeveloper] = useState("");
  const [order, setOrder] = useState<"recent" | "urgent" | "name">("recent");
  // the project menu's "Open another project…": an event when this page is already showing, ?open=1 when it isn't
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("open")) {
      setOpening(true);
      navigate(href.projects(), true);
    }
    const ask = () => setOpening(true); // also the top bar's New project
    window.addEventListener(OPEN_PROJECT_EVENT, ask);
    return () => window.removeEventListener(OPEN_PROJECT_EVENT, ask);
  }, []);
  useEffect(() => {
    void studio.loadProjects();
  }, [studio]);
  const ids = projects
    .filter((p) => p.initialized && p.exists)
    .map((p) => p.id)
    .join(",");
  useEffect(() => {
    for (const pid of ids ? ids.split(",") : []) {
      void studio.loadSummary(pid);
      void studio.loadHealth(pid);
    }
  }, [ids, studio]);
  useEffect(() => {
    void studio.loadProfile(null);
  }, [studio]);
  const pickView = (v: "grid" | "list") => {
    setView(v);
    try {
      localStorage.setItem("orch:projects-view", v);
    } catch {
      /* per browser only */
    }
  };

  const developers = new Map<string, string>();
  if (profile?.email) developers.set(profile.email.toLowerCase(), profile.name || profile.email); // you, even with no open card
  for (const p of projects) if (p.owner && !developers.has(p.owner)) developers.set(p.owner, p.ownerName || p.owner);
  for (const x of Object.values(summaries))
    for (const p of x.developers) if (!developers.has(p.user)) developers.set(p.user, p.name || p.user);
  const state = (p: Project) => projectState(p, summaries[p.id], health[p.id]?.pending.length ?? 0);
  const shown = projects
    .filter((p) => !filter || inState(p, summaries[p.id], health[p.id]?.pending.length ?? 0, filter))
    .filter((p) => !developer || involves(p, summaries[p.id], developer))
    .sort((a, b) =>
      order === "name"
        ? a.name.localeCompare(b.name)
        : order === "urgent"
          ? URGENCY.indexOf(state(a)) - URGENCY.indexOf(state(b))
          : 0,
    );

  return (
    <div className="page projects-page">
      <div className="projects-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h1>{tr("Projetos")}</h1>
          <span className="muted projects-tagline">{tr("Especifique. Orquestre. Revise. Entregue.")}</span>
        </div>
      </div>

      <UpdateBanner projects={projects} />

      {projects.length > 0 && (
        <div className="projects-bar">
          <label className={`pill-select ${filter ? "active" : ""}`}>
            <span className="sr-only">{tr("Situação")}</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value as "" | ProjectState)}>
              <option value="">{tr("Todas as situações")}</option>
              {URGENCY.map((k) => (
                <option key={k} value={k}>
                  {tr(STATE_LABEL[k])}
                </option>
              ))}
            </select>
            <Icon name="down" size={14} />
          </label>
          <label className={`pill-select ${developer ? "active" : ""}`}>
            <span className="sr-only">{tr("Desenvolvedor")}</span>
            <select value={developer} onChange={(e) => setDeveloper(e.target.value)}>
              <option value="">{tr("Todo o time")}</option>
              {[...developers].map(([user, name]) => (
                <option key={user} value={user}>
                  {name}
                </option>
              ))}
            </select>
            <Icon name="down" size={14} />
          </label>
          {(filter || developer) && (
            <button
              type="button"
              className="btn ghost clear-filters"
              onClick={() => {
                setFilter("");
                setDeveloper("");
              }}
              data-hint={tr("Limpar filtros")}
              data-hint-sub={tr("Volta a mostrar todos os projetos")}
            >
              <Icon name="close" size={13} />
              {tr("Limpar filtros")}
            </button>
          )}
          <span className="spacer" />
          <label
            className="pill-select sort"
            data-hint={tr("Ordenar os projetos")}
            data-hint-sub={tr("Muda só a ordem: nenhum projeto fica de fora")}
          >
            <Icon name="sort" size={15} />
            <span className="sr-only">{tr("Ordenar por")}</span>
            <select value={order} onChange={(e) => setOrder(e.target.value as "recent" | "urgent" | "name")}>
              <option value="recent">{tr("Mais recentes primeiro")}</option>
              <option value="urgent">{tr("Mais urgentes primeiro")}</option>
              <option value="name">{tr("Nome (A–Z)")}</option>
            </select>
            <Icon name="down" size={14} />
          </label>
          <Segmented
            size="lg"
            label={tr("Ver como")}
            value={view}
            onChange={pickView}
            options={[
              { value: "grid", icon: "grid", label: tr("Grade"), hint: tr("Ver em grade") },
              { value: "list", icon: "list", label: tr("Lista"), hint: tr("Ver em lista") },
            ]}
          />
        </div>
      )}

      {projects.length === 0 ? (
        <div className="card">
          <Empty
            icon="folder"
            title={tr("Nenhum projeto aberto ainda")}
            text={tr("Abra a pasta de um repositório git. Se ele ainda não usa o orch, a gente prepara.")}
            action={
              <button className="btn primary" onClick={() => setOpening(true)}>
                {tr("Novo projeto")}
              </button>
            }
          />
        </div>
      ) : !shown.length ? (
        <div className="card">
          <Empty icon="search" title={tr("Nenhum projeto nesta situação")} />
        </div>
      ) : view === "grid" ? (
        <div className="pgrid">
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} summary={summaries[p.id]} state={state(p)} />
          ))}
        </div>
      ) : (
        <div className="plist" role="table" aria-label={tr("Projetos")}>
          <div className="plist-row plist-head" role="row">
            <span role="columnheader">{tr("Projeto")}</span>
            <span role="columnheader">{tr("Situação")}</span>
            <span role="columnheader">{tr(WORD.inProgress)}</span>
            <span role="columnheader">{tr(WORD.you)}</span>
            <span role="columnheader">{tr("{what} · 7 dias", { what: tr(WORD.cost) })}</span>
            <span role="columnheader">{tr("Time")}</span>
            <span role="columnheader" />
          </div>
          {shown.map((p) => (
            <ProjectRow key={p.id} project={p} summary={summaries[p.id]} state={state(p)} />
          ))}
        </div>
      )}
      {opening && <OpenProject onClose={() => setOpening(false)} />}
    </div>
  );
}

// the states the filter offers; "ok" has no chip and no filter. Same names as Home and the board.
const URGENCY: ProjectState[] = ["you", "health", "agent", "nosprint", "start", "gone"];
const STATE_LABEL: Record<ProjectState, string> = {
  you: WORD.you,
  agent: WORD.agents,
  health: "Pendências do doctor",
  nosprint: "Sem sprint hoje",
  ok: "",
  start: "Para iniciar",
  gone: "Pasta não encontrada",
};
const STATE_COLOR: Record<ProjectState, string> = {
  you: "var(--you)",
  agent: "var(--agent)",
  health: "var(--bad)",
  nosprint: "var(--faint)",
  ok: "var(--ok)",
  start: "#c4b5fd",
  gone: "var(--bad)",
};
const HUES = [
  ["#8b7bff", "#5b6cff"],
  ["#60a5fa", "#2563eb"],
  ["#4ade80", "#16a34a"],
  ["#f472b6", "#db2777"],
  ["#22d3ee", "#0891b2"],
  ["#fbbf24", "#d97706"],
] as const;

function hue(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}

function initialsOf(name: string) {
  const parts = name.split(/[-_ .]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : name.slice(0, 1)).toUpperCase();
}

function stateText(p: Project, k: ProjectState, s?: ProjectSummary, pending = 0) {
  if (k === "you")
    return tr(s!.waiting === 1 ? "1 decisão esperando você" : "{n} decisões esperando você", { n: s!.waiting });
  if (k === "agent") return tr("{n} agente(s) trabalhando", { n: s!.agents });
  if (k === "health") return tr(pending === 1 ? "1 pendência do doctor" : "{n} pendências do doctor", { n: pending });
  if (k === "nosprint") return tr("Sem sprint: crie a próxima");
  if (k === "start") return p.git ? tr("Para iniciar") : tr("Para iniciar · sem git");
  return tr(STATE_LABEL[k]);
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

function Chip({ k, children, on }: { k: ProjectState; children: ReactNode; on?: boolean }) {
  return (
    <span className="pchip" style={{ "--c": on ? "#1a1206" : STATE_COLOR[k] } as CSSProperties}>
      <span className="dot" />
      {children}
    </span>
  );
}

/** Who the project belongs to (who opened it in the studio, first) and who else has open cards in it. */
function Developers({ project, list }: { project: Project; list: ProjectSummary["developers"] }) {
  const others = list.filter((x) => x.user !== project.owner);
  return (
    <span className="ppeople">
      {project.owner && (
        <span
          className="avatar initials owner"
          data-hint={project.ownerName || project.owner}
          data-hint-sub={tr("Dono do projeto: abriu no studio")}
        >
          {initials(project.ownerName, project.owner)}
        </span>
      )}
      {others.map((x) => (
        <span
          key={x.user}
          className="avatar initials"
          data-hint={x.name || x.user}
          data-hint-sub={tr("Tem cards abertos aqui")}
        >
          {x.initials}
        </span>
      ))}
    </span>
  );
}

function useProjectActions(p: Project) {
  const studio = useStudio();
  const [updating, setUpdating] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    }
  };
  const updateProjectFiles = () =>
    act(async () => {
      setUpdating(true);
      try {
        await studio.api.updateProjectFiles(p.id);
        await studio.loadProjects();
        studio.toast("ok", "Arquivos do Orch Studio de {name} atualizados", undefined, { name: p.name });
      } finally {
        setUpdating(false);
      }
    });
  return { act, updateProjectFiles, updating };
}

function ProjectMenu({ project: p }: { project: Project }) {
  const studio = useStudio();
  const { act, updateProjectFiles } = useProjectActions(p);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const run = (fn: () => Promise<unknown>) => {
    setOpen(false);
    void act(fn);
  };
  return (
    <div className="menu-anchor pmenu" ref={box}>
      <button
        className={`icon-btn ${open ? "on" : ""}`}
        aria-label={tr("Mais ações de {name}", { name: p.name })}
        aria-haspopup="menu"
        aria-expanded={open}
        data-hint={tr("Mais ações")}
        data-hint-sub={tr("Abrir no editor, mostrar a pasta, atualizar os arquivos do Orch Studio, tirar da lista")}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        <Icon name="more" size={18} />
      </button>
      {open && (
        <div
          className="menu"
          role="menu"
          style={{ right: 0, left: "auto", minWidth: 280 }}
          onClick={(e) => e.stopPropagation()}
        >
          {p.exists && (
            <button role="menuitem" className="menu-item" onClick={() => run(() => studio.openInEditor(p.id))}>
              <span className="menu-mark">
                <Icon name="editor" size={14} />
              </span>
              {tr("Abrir no editor")}
            </button>
          )}
          {p.exists && (
            <button role="menuitem" className="menu-item" onClick={() => run(() => studio.api.revealProject(p.id))}>
              <span className="menu-mark">
                <Icon name="reveal" size={14} />
              </span>
              {tr("Mostrar a pasta")}
            </button>
          )}
          {p.initialized && (
            <button
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setOpen(false);
                void updateProjectFiles();
              }}
            >
              <span className="menu-mark">
                <Icon name="refresh" size={14} />
              </span>
              {tr("Atualizar os arquivos do Orch Studio neste projeto")}
            </button>
          )}
          <div className="menu-sep" />
          <button role="menuitem" className="menu-item bad" onClick={() => run(() => studio.forgetProject(p.id))}>
            <span className="menu-mark">
              <Icon name="close" size={14} />
            </span>
            {tr("Remover da lista (não apaga nada)")}
          </button>
        </div>
      )}
    </div>
  );
}

/** The card's outline: a rounded rectangle with a notch at the top right for the round open button. */
function notch(w: number, h: number, r = 22, nw = 78, nh = 70, r2 = 18) {
  return (
    `M${r},0 H${w - nw - r2} A${r2},${r2} 0 0 1 ${w - nw},${r2} V${nh - r2} A${r2},${r2} 0 0 0 ${w - nw + r2},${nh} H${w - r} ` +
    `A${r},${r} 0 0 1 ${w},${nh + r} V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} V${r} A${r},${r} 0 0 1 ${r},0 Z`
  );
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function StartButton({ project: p, small = false }: { project: Project; small?: boolean }) {
  const studio = useStudio();
  const busy = useStudioState((x) => x.busy);
  return (
    <button
      className={`btn primary glow ${small ? "sm" : ""}`}
      style={small ? undefined : { alignSelf: "flex-start" }}
      disabled={busy === "prepare"}
      title={tr("git init (se faltar), orch init e o que o doctor resolve sozinho")}
      onClick={async (e) => {
        e.stopPropagation();
        if (await studio.prepareProject(p.id)) void studio.loadHealth(p.id);
      }}
    >
      <Icon name="sparkles" size={small ? 13 : 15} />
      {busy === "prepare" ? tr("Iniciando…") : tr("Iniciar projeto")}
    </button>
  );
}

function ProjectCard({
  project: p,
  summary: s,
  state: k,
}: {
  project: Project;
  summary?: ProjectSummary;
  state: ProjectState;
}) {
  const health = useStudioState((x) => x.health[p.id]);
  const [ref, size] = useSize<HTMLElement>();
  const [doctor, setDoctor] = useState(false);
  const hot = k === "you";
  const [c1, c2] = hue(p.name);
  const canOpen = p.initialized && p.exists && p.git;
  const change = s ? costChange(s) : null;
  const pending = health?.pending.length ?? 0;
  return (
    <article ref={ref} className={`pcard ${hot ? "hot" : ""}`} style={{ "--c1": c1 } as CSSProperties}>
      {size.w > 0 && (
        <svg className="pcard-shape" width={size.w} height={size.h} aria-hidden="true">
          <path d={notch(size.w, size.h)} />
        </svg>
      )}
      {canOpen ? (
        <Link
          to={href.home(p.id)}
          className="pcard-open"
          aria-label={tr("Abrir {name}", { name: p.name })}
          data-hint={tr("Abrir o projeto")}
        >
          <Icon name="ne" size={22} />
        </Link>
      ) : (
        <span
          className="pcard-open off"
          role="img"
          aria-label={tr("Inicie o projeto para abrir")}
          data-hint={tr("Inicie o projeto para abrir")}
        >
          <Icon name="ne" size={22} />
        </span>
      )}
      <div className="pcard-body">
        <div className="pcard-top">
          <span className="pmark" style={{ background: hot ? undefined : `linear-gradient(135deg, ${c1}, ${c2})` }}>
            {initialsOf(p.name)}
          </span>
          <div className="col" style={{ minWidth: 0, flex: 1 }}>
            <h2 className="pname">{p.name}</h2>
            <span className="psub" title={p.path}>
              {subline(p, s)}
            </span>
          </div>
          <ProjectMenu project={p} />
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "nowrap", minHeight: 26 }}>
          {k !== "ok" &&
            (k === "health" ? (
              <button type="button" className="pchip-btn" onClick={() => setDoctor(true)}>
                <Chip k={k}>{stateText(p, k, s, pending)}</Chip>
              </button>
            ) : (
              <Chip k={k} on={hot}>
                {stateText(p, k, s, pending)}
              </Chip>
            ))}
          {k !== "health" && pending > 0 && (
            <button type="button" className="pchip-btn" onClick={() => setDoctor(true)}>
              <Chip k="health" on={hot}>
                {tr(pending === 1 ? "1 pendência do doctor" : "{n} pendências do doctor", { n: pending })}
              </Chip>
            </button>
          )}
          <span className="spacer" />
          <Developers project={p} list={s?.developers ?? []} />
        </div>
        {k === "start" ? (
          <div className="col" style={{ gap: 12, paddingTop: 2 }}>
            <span className="muted">
              {p.git
                ? tr(
                    "Iniciar cria o .orch/, os agentes e as skills, lê a stack e resolve o que o doctor resolve sozinho.",
                  )
                : tr(
                    "A pasta ainda não tem git. Iniciar roda o git init, cria o .orch/, os agentes e as skills e resolve o que o doctor resolve sozinho.",
                  )}
            </span>
            <StartButton project={p} />
          </div>
        ) : k === "gone" ? (
          <span className="muted">{tr("A pasta não está mais neste caminho. Tire da lista pelo menu ⋯.")}</span>
        ) : (
          <>
            <div className="pmetrics">
              <div>
                <span className="plabel">{tr(WORD.inProgress)}</span>
                <div className="pnum">
                  <b>{s ? s.open : "–"}</b>
                  {s && <Spark values={s.openByDay} color={hot ? "#1a1206" : "var(--violet)"} fill={!hot} />}
                </div>
              </div>
              <div>
                <span className="plabel">{tr(WORD.you)}</span>
                <div className="pnum">
                  <b className={s?.waiting && !hot ? "you" : ""}>{s ? s.waiting : "–"}</b>
                  {s && s.agents > 0 && <span className="pnote">{tr("{n} com agentes", { n: s.agents })}</span>}
                </div>
              </div>
            </div>
            <div className="pcost">
              <span className="pcoin">
                <Icon name="coin" size={16} />
              </span>
              <div className="col" style={{ lineHeight: 1.25, minWidth: 0 }}>
                <span className="plabel">{tr("{what} · 7 dias", { what: tr(WORD.cost) })}</span>
                <span style={{ whiteSpace: "nowrap" }}>
                  <b className="pmoney">{s ? money(s.cost) : "–"}</b>
                  {change !== null && (
                    <span className={`pdelta ${change > 0 ? "up" : "down"}`}>
                      {" "}
                      {change > 0 ? "+" : ""}
                      {change}% {tr("vs anterior")}
                    </span>
                  )}
                </span>
              </div>
              <span className="spacer" />
              {s && <Spark values={s.costByDay} color={hot ? "#1a1206" : c1} width={92} height={36} fill={!hot} />}
            </div>
          </>
        )}
      </div>
      {doctor && health && <HealthDialog project={p} health={health} onClose={() => setDoctor(false)} />}
    </article>
  );
}

function ProjectRow({
  project: p,
  summary: s,
  state: k,
}: {
  project: Project;
  summary?: ProjectSummary;
  state: ProjectState;
}) {
  const health = useStudioState((x) => x.health[p.id]);
  const [doctor, setDoctor] = useState(false);
  const [c1, c2] = hue(p.name);
  const canOpen = p.initialized && p.exists && p.git;
  const change = s ? costChange(s) : null;
  const pending = health?.pending.length ?? 0;
  return (
    <div className={`plist-row ${k === "you" ? "hot" : ""}`} role="row">
      <span className="row" role="cell" style={{ gap: 12, flexWrap: "nowrap", minWidth: 0 }}>
        <span className="pmark sm" style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}>
          {initialsOf(p.name)}
        </span>
        <span className="col" style={{ minWidth: 0, lineHeight: 1.3 }}>
          {canOpen ? (
            <Link to={href.home(p.id)} className="pname sm">
              {p.name}
            </Link>
          ) : (
            <b className="pname sm">{p.name}</b>
          )}
          <span className="psub">{subline(p, s)}</span>
        </span>
      </span>
      <span role="cell">
        {k !== "ok" &&
          (k === "health" ? (
            <button type="button" className="pchip-btn" onClick={() => setDoctor(true)}>
              <Chip k={k}>{stateText(p, k, s, pending)}</Chip>
            </button>
          ) : (
            <Chip k={k}>{stateText(p, k, s, pending)}</Chip>
          ))}
      </span>
      {k === "start" || k === "gone" ? (
        <span role="cell" className="faint" style={{ gridColumn: "span 4" }}>
          {k === "start"
            ? p.git
              ? tr("Ainda não é um projeto do orch")
              : tr("A pasta ainda não tem git")
            : tr(STATE_LABEL[k])}
        </span>
      ) : (
        <>
          <span role="cell" className="pnum">
            <b>{s ? s.open : "–"}</b>
            {s && <Spark values={s.openByDay} color="var(--violet)" width={80} height={26} />}
          </span>
          <span role="cell" className="pnum">
            <b className={s?.waiting ? "you" : ""}>{s ? s.waiting : "–"}</b>
          </span>
          <span role="cell">
            <b className="pmoney" style={{ color: c1 }}>
              {s ? money(s.cost) : "–"}
            </b>
            {change !== null && (
              <span className="faint" style={{ fontSize: 12 }}>
                {" "}
                {change > 0 ? "+" : ""}
                {change}%
              </span>
            )}
          </span>
          <span role="cell">
            <Developers project={p} list={s?.developers ?? []} />
          </span>
        </>
      )}
      <span role="cell" className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
        {k === "start" && <StartButton project={p} small />}
        <ProjectMenu project={p} />
        {canOpen ? (
          <Link
            to={href.home(p.id)}
            className="pround"
            aria-label={tr("Abrir {name}", { name: p.name })}
            data-hint={tr("Abrir o projeto")}
          >
            <Icon name="ne" size={17} />
          </Link>
        ) : (
          <span
            className="pround off"
            role="img"
            aria-label={tr("Inicie o projeto para abrir")}
            data-hint={tr("Inicie o projeto para abrir")}
          >
            <Icon name="ne" size={17} />
          </span>
        )}
      </span>
      {doctor && health && <HealthDialog project={p} health={health} onClose={() => setDoctor(false)} />}
    </div>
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
      icon={<Icon name="folder" />}
      onClose={onClose}
      footer={
        <>
          <span className="faint" style={{ fontSize: 12 }}>
            {listing?.orch
              ? tr("Esta pasta já usa o orch")
              : listing?.git
                ? tr("Repositório git sem orch: dá para iniciar depois")
                : listing
                  ? tr("Pasta sem git: o Iniciar projeto roda o git init")
                  : tr("Escolha uma pasta")}
          </span>
          <button className="btn ghost spacer" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button className="btn primary" disabled={!path || busy === "open"} onClick={() => open(path)}>
            {tr("Abrir esta pasta")}
          </button>
        </>
      }
    >
      <form
        className="row"
        style={{ flexWrap: "nowrap" }}
        onSubmit={(e) => {
          e.preventDefault();
          void browse(path);
        }}
      >
        <input
          className="input mono"
          style={{ flex: 1, fontSize: 12.5 }}
          value={path}
          onChange={(e) => setPath(e.target.value)}
          aria-label={tr("Caminho da pasta")}
        />
        <button className="btn" type="submit">
          {tr("Ir")}
        </button>
      </form>
      {error && (
        <span className="bad" style={{ fontSize: 12.5 }}>
          {error}
        </span>
      )}
      <div className="card list" style={{ maxHeight: 360, overflow: "auto" }}>
        {listing?.parent && (
          <button className="tree-row" style={{ height: 36 }} onClick={() => browse(listing.parent ?? undefined)}>
            <Icon name="up1" size={14} />
            ..
          </button>
        )}
        {listing?.folders.map((f) => (
          <div key={f.path} className="row" style={{ padding: "0 8px 0 0", flexWrap: "nowrap" }}>
            <button className="tree-row" style={{ height: 36, flex: 1 }} onClick={() => browse(f.path)}>
              <Icon name="folder" size={14} />
              {f.name}
              {f.orch && (
                <span className="chip ok" style={{ marginLeft: 8 }}>
                  {tr("orch")}
                </span>
              )}
              {!f.orch && f.git && (
                <span className="chip" style={{ marginLeft: 8 }}>
                  {tr("git")}
                </span>
              )}
            </button>
            {f.git && (
              <button className="btn sm" onClick={() => open(f.path)}>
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

/** orch doctor of one project (and this machine), opened from its card or from the project's top bar. */
