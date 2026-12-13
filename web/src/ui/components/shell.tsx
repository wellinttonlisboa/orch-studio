import { LANGS, t as tr, type Lang } from "../i18n/index.ts";
import { CODE_THEMES, prefs, usePrefs, type CodeTheme } from "../prefs.ts";
import { healthTone, workBlock } from "../../domain/health.ts";
import { Segmented } from "./segmented.tsx";
import { Dialog } from "./common.tsx";
import { Children, Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { PHASE_LABEL, pendingDecision, type CardSummary } from "../../domain/card.ts";
import type { Project } from "../../domain/project.ts";
import {
  useBoard,
  useProfile,
  useProjectHealth,
  useProjects,
  useSessionVersion,
  useStudio,
  useStudioState,
  useSummariesMap,
} from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { RailTip } from "./rail-tip.tsx";
import { href, Link, navigate, routePid, useRoute, type Route } from "../router/index.ts";
import { OPEN_PROJECT_EVENT } from "../pages/Projects.tsx";
import { HealthDialog } from "./health.tsx";
import { Notifications } from "./notifications.tsx";
import { useTerminals } from "../pages/Terminal.tsx";
import { useUpdateCheck } from "./update.tsx";
import { NewRailButton, useWorkBlock, startNew } from "./new-menu.tsx";
import { ModelsSettings } from "./models.tsx";
import { Avatar, ProfileSettings } from "./profile.tsx";

const TABS_KEY = "orch-studio-tabs";
const LAST_PROJECT = "orch:last-project";

export function useOpenTabs(route: Route): [string[], (card: string) => void] {
  const pid = routePid(route);
  const [tabs, setTabs] = useState<string[]>(() =>
    pid ? JSON.parse(localStorage.getItem(`${TABS_KEY}:${pid}`) ?? "[]") : [],
  );
  useEffect(() => {
    if (pid) setTabs(JSON.parse(localStorage.getItem(`${TABS_KEY}:${pid}`) ?? "[]"));
  }, [pid]);
  const save = (next: string[]) => {
    setTabs(next);
    if (pid) localStorage.setItem(`${TABS_KEY}:${pid}`, JSON.stringify(next));
  };
  useEffect(() => {
    if ((route.name === "card" || route.name === "review" || route.name === "live") && !tabs.includes(route.card))
      save([...tabs, route.card].slice(-8));
  }, [route]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tabs, (card) => save(tabs.filter((t) => t !== card))];
}

export function Rail({
  route,
  onSettings,
  onAbout,
}: {
  route: Route;
  onSettings: (section?: SettingsSection) => void;
  onAbout: () => void;
}) {
  const [update] = useUpdateCheck();
  const projects = useProjects();
  // On the terminal (a screen of the studio, not of a project) the rail keeps the sections of the last project.
  const here = routePid(route);
  // Projects closes the project: the terminal opened from there keeps the rail without project sections.
  try {
    if (here) sessionStorage.setItem(LAST_PROJECT, here);
    else if (route.name === "projects" || route.name === "splash") sessionStorage.removeItem(LAST_PROJECT);
  } catch {
    /* per tab only */
  }
  const last =
    route.name === "terminal"
      ? (() => {
          try {
            return sessionStorage.getItem(LAST_PROJECT);
          } catch {
            return null;
          }
        })()
      : null;
  const pid = here ?? (last && projects.some((p) => p.id === last && p.initialized) ? last : null);
  const { board } = useBoard(pid ?? undefined);
  const waiting = board.filter((c) => pendingDecision(c)).length; // the same count as "Precisa de você" on Home
  const item = (to: string, label: string, icon: IconName, on: boolean, sub: string, badge?: number) => (
    <Link to={to} className={`rail-btn ${on ? "on" : ""}`} aria-label={label} aria-current={on ? "page" : undefined}>
      <Icon name={icon} size={21} stroke={1.6} />
      <RailTip label={label} sub={badge ? tr("{n} decisão(ões) esperando você", { n: badge }) : sub} />
      {!!badge && <span className="rail-badge">{badge}</span>}
    </Link>
  );
  return (
    <nav className="rail" aria-label={tr("Navegação principal")}>
      <Link to={pid ? href.home(pid) : "/"} className="rail-logo" aria-label={tr("Orch Studio")}>
        <img src="/mark.svg" alt="" width={42} height={42} />
      </Link>
      <span className="rail-sep" aria-hidden="true" />
      {item(
        "/",
        tr("Projetos"),
        "nav-projects",
        route.name === "projects" || route.name === "splash",
        tr("Todos os projetos desta máquina"),
      )}
      {pid &&
        item(
          href.home(pid),
          tr("Início e cards"),
          "nav-home",
          route.name === "home" || route.name === "card" || route.name === "review" || route.name === "live",
          tr("O quadro do projeto e o que espera você"),
          waiting,
        )}
      {pid &&
        item(
          href.sprints(pid),
          tr("Sprints"),
          "nav-sprints",
          route.name === "sprints",
          tr("A sprint de hoje e as anteriores"),
        )}
      {pid &&
        item(
          href.files(pid),
          tr("Arquivos do projeto"),
          "nav-files",
          route.name === "files",
          tr("O código, as mudanças e o git"),
        )}
      {pid &&
        item(
          href.sessions(pid),
          tr("Sessões com o agente"),
          "nav-sessions",
          route.name === "sessions",
          tr("Conversas com o Claude Code fora de um card"),
        )}
      {pid &&
        item(
          href.knowledge(pid),
          tr("Conhecimento do projeto"),
          "nav-knowledge",
          route.name === "knowledge",
          tr("ADRs, regras e memórias"),
        )}
      {pid && <NewRailButton pid={pid} on={route.name === "home" && route.newCard} />}
      <span className="rail-sep" aria-hidden="true" />
      <TerminalRailButton on={route.name === "terminal"} />
      <div className="rail-spacer" />
      <button type="button" className="rail-btn" aria-label={tr("Sobre o Orch Studio")} onClick={onAbout}>
        <Icon name="nav-about" size={21} stroke={1.6} />
        <RailTip
          label={tr("Sobre o Orch Studio")}
          sub={update?.available ? tr("Há versão nova para instalar") : tr("Versão, novidades e atualização")}
        />
        {update?.available && <span className="rail-dot" aria-hidden="true" />}
      </button>
      <button type="button" className="rail-btn" aria-label={tr("Configurações")} onClick={() => onSettings("ui")}>
        <Icon name="nav-settings" size={21} stroke={1.6} />
        <RailTip label={tr("Configurações")} sub={tr("Perfil, interface, modelos e fluxo")} />
      </button>
    </nav>
  );
}

/** The terminals have a section of their own in the rail, with how many are open. */
function TerminalRailButton({ on }: { on: boolean }) {
  const hub = useTerminals();
  useEffect(() => {
    void hub.load();
  }, [hub]);
  const n = hub.count();
  return (
    <Link
      to={href.terminal()}
      className={`rail-btn ${on ? "on" : ""}`}
      aria-label={tr("Terminal")}
      aria-current={on ? "page" : undefined}
    >
      <Icon name="nav-terminal" size={21} stroke={1.6} />
      <RailTip
        label={tr("Terminal")}
        sub={n ? tr("{n} aberto(s) · shells e Claude Code", { n }) : tr("Shells e Claude Code, em abas")}
      />
      {n > 0 && <span className="rail-badge term-count">{n}</span>}
    </Link>
  );
}

export function TopBar({
  route,
  project,
  tabs,
  closeTab,
  onPalette,
  onProfile,
}: {
  route: Route;
  project: Project | null;
  tabs: string[];
  closeTab: (c: string) => void;
  onPalette: () => void;
  onProfile: () => void;
}) {
  const { board } = useBoard(project?.id);
  const profile = useProfile();
  const health = useProjectHealth(project?.id);
  const [doctor, setDoctor] = useState(false);
  const pending = health?.pending.length ?? 0;
  const tone = healthTone(health);
  const stoppedHere = !!health && !health.ok; // pending items, or the doctor still has to run
  const blockedWork = workBlock(health);
  const warnings = health?.checks.filter((c) => !c.ok && !c.required).length ?? 0;
  const healthText = pending
    ? tr("{n} pendência(s): o orch está parado", { n: pending })
    : blockedWork
      ? tr("Falta o contexto do projeto: cards e sessões esperam a análise")
      : tone === "warn"
        ? tr("{n} aviso(s), nada bloqueado", { n: warnings })
        : tone === "ok"
          ? tr("Tudo em dia")
          : tr("Ainda não verificado");
  const pid = project?.id;
  const color = (card: CardSummary | undefined) =>
    !card
      ? "#52525b"
      : card.situation === "you"
        ? "var(--you)"
        : card.situation === "agent"
          ? "var(--agent)"
          : card.situation === "done"
            ? "var(--ok)"
            : card.situation === "blocked"
              ? "var(--bad)"
              : "#71717a";
  return (
    <header className="topbar">
      <Link to="/" className="brand" aria-label={tr("Orch Studio · Projetos")}>
        <img src="/orch-logo.png" alt="Orch Studio" height={22} />
      </Link>
      {project && <span className="sep" />}
      {project && <ProjectMenu project={project} />}
      {pid && (
        <>
          <span className="sep" />
          <Link to={href.home(pid)} className={`tab ${route.name === "home" ? "on" : ""}`}>
            <Icon name="home" size={13} />
            {tr("Início")}
          </Link>
          {route.name === "sprints" && (
            <Link to={href.sprints(pid)} className={`tab ${route.sprint ? "" : "on"}`}>
              <Icon name="flag" size={13} />
              {tr("Sprints")}
            </Link>
          )}
          {route.name === "sprints" && route.sprint && (
            <span className="tab on">
              <Icon name="flag" size={13} />
              {tr("Sprint {id}", { id: route.sprint })}
            </span>
          )}
          {tabs.map((id) => {
            const card = board.find((c) => c.id === id);
            const on = (route.name === "card" || route.name === "review" || route.name === "live") && route.card === id;
            return (
              <span key={id} className={`tab ${on ? "on" : ""}`}>
                <Link to={href.card(pid, id)} className="row" style={{ gap: 8 }}>
                  <span className="dot" style={{ background: color(card) }} />
                  <span className="mono" style={{ fontSize: 12 }}>
                    {id}
                  </span>
                  {card && (
                    <span style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }}>{card.title}</span>
                  )}
                </Link>
                <button
                  className="tab-x btn ghost"
                  style={{ height: 16, padding: 0, border: 0 }}
                  aria-label={tr("Fechar {id}", { id })}
                  onClick={() => {
                    closeTab(id);
                    if (on) navigate(href.home(pid));
                  }}
                >
                  <Icon name="close" size={11} />
                </button>
              </span>
            );
          })}
        </>
      )}
      <div className="spacer row" style={{ gap: 10, flexWrap: "nowrap" }}>
        <button className="top-search" onClick={onPalette}>
          <Icon name="search" size={15} />
          {tr("Buscar card, arquivo ou ação")}
          <span className="kbd" style={{ marginLeft: "auto" }}>
            {tr("⌘K")}
          </span>
        </button>
        {route.name === "projects" && (
          <button
            type="button"
            className="btn primary lg glow top-new"
            data-hint={tr("Novo projeto")}
            data-hint-sub={tr("Abrir uma pasta desta máquina ou criar uma do zero")}
            onClick={() => window.dispatchEvent(new Event(OPEN_PROJECT_EVENT))}
          >
            <Icon name="plus" size={18} stroke={2.2} />
            {tr("Novo projeto")}
            <Icon name="spark-line" size={17} stroke={1.7} />
          </button>
        )}
        {project && (
          <button
            type="button"
            className={`top-round health-btn ${tone} ${stoppedHere ? "attn" : ""}`}
            onClick={() => setDoctor(true)}
            aria-label={healthText}
            data-hint={tr("Saúde do projeto")}
            data-hint-sub={healthText}
          >
            <Icon name="pulse" size={18} />
            {(tone === "warn" || tone === "bad" || stoppedHere) && (
              <span className={`top-dot ${tone === "unknown" ? "warn" : tone}`} />
            )}
          </button>
        )}
        <Notifications project={project} />
        <button
          type="button"
          className="top-me"
          aria-label={tr("Perfil")}
          data-hint={profile?.name || tr("Perfil")}
          data-hint-sub={profile ? `${profile.email} · ${tr("Abrir o perfil")}` : tr("Abrir o perfil")}
          onClick={onProfile}
        >
          {profile?.avatar ? (
            <Avatar profile={profile} size={38} />
          ) : (
            <span className="top-me-empty">
              <Icon name="user" size={20} />
            </span>
          )}
        </button>
        {doctor && project && health && (
          <HealthDialog project={project} health={health} onClose={() => setDoctor(false)} />
        )}
      </div>
    </header>
  );
}

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: IconName;
  run: () => void;
  blocked?: string | null;
}

export function Palette({
  project,
  onClose,
  onSettings,
}: {
  project: Project | null;
  onClose: () => void;
  onSettings: () => void;
}) {
  const studio = useStudio();
  const projects = useProjects();
  const { board } = useBoard(project?.id);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const workBlock = useWorkBlock(project?.id ?? null); // nothing new starts while the project is blocked
  useEffect(() => input.current?.focus(), []);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => {
      navigate(to);
      onClose();
    };
    const out: Command[] = [];
    if (project) {
      const pid = project.id;
      out.push({
        id: "new",
        label: tr("Novo card"),
        hint: "C",
        icon: "card",
        blocked: workBlock,
        run: () => {
          onClose();
          startNew(pid, "card");
        },
      });
      out.push({
        id: "session",
        label: tr("Nova sessão"),
        hint: "S",
        icon: "chat",
        blocked: workBlock,
        run: () => {
          onClose();
          startNew(pid, "session");
        },
      });
      out.push({ id: "files", label: tr("Arquivos do projeto"), icon: "tree", run: go(href.files(pid)) });
      out.push({
        id: "editor",
        label: tr("Abrir o projeto no editor"),
        icon: "editor",
        run: () => {
          void studio.openInEditor(pid);
          onClose();
        },
      });
      for (const c of board) {
        const d = pendingDecision(c);
        out.push({
          id: `card-${c.id}`,
          label: `${c.id} · ${c.title}`,
          hint: d ? tr("espera você") : tr(PHASE_LABEL[c.phase]),
          icon: "dot",
          run: go(href.card(pid, c.id)),
        });
      }
    }
    // only projects that open: one still to be started (no git, no .orch/) or gone is started from its card
    for (const p of projects.filter((x) => x.exists && x.git && x.initialized))
      out.push({
        id: `p-${p.id}`,
        label: tr("Projeto {name}", { name: p.name }),
        hint: p.path,
        icon: "folder",
        run: go(href.home(p.id)),
      });
    out.push({ id: "projects", label: tr("Abrir outro projeto"), icon: "folder", run: go("/?open=1") });
    out.push({
      id: "settings",
      label: tr("Configurações"),
      hint: tr("idioma, tema do código, fluxo"),
      icon: "gear",
      run: onSettings,
    });
    const q = query.trim().toLowerCase();
    return q ? out.filter((c) => `${c.label} ${c.hint ?? ""}`.toLowerCase().includes(q)) : out;
  }, [query, board, projects, project, studio, onClose, workBlock]);

  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => Math.min(i + 1, commands.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => Math.max(i - 1, 0));
    }
    if (e.key === "Enter" && !commands[index]?.blocked) commands[index]?.run();
    if (e.key === "Escape") onClose();
  };
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog palette" role="dialog" aria-label={tr("Paleta de comandos")}>
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={key}
          placeholder={tr("Buscar card, projeto ou ação…")}
          aria-label={tr("Buscar")}
        />
        <div style={{ maxHeight: 380, overflow: "auto", padding: "6px 0" }}>
          {commands.map((c, i) => (
            <button
              key={c.id}
              className={`palette-item ${i === index ? "on" : ""}`}
              onMouseEnter={() => setIndex(i)}
              aria-disabled={c.blocked ? true : undefined}
              onClick={c.blocked ? undefined : c.run}
            >
              <Icon name={c.blocked ? "lock" : c.icon} size={14} />
              <span>{c.label}</span>
              <span className={c.blocked ? "palette-why" : "faint"} style={{ marginLeft: "auto", fontSize: 12 }}>
                {c.blocked ?? c.hint}
              </span>
            </button>
          ))}
          {!commands.length && <div className="empty">{tr("Nada encontrado")}</div>}
        </div>
        <div className="dialog-foot faint" style={{ fontSize: 11.5, gap: 14 }}>
          <span>
            <span className="kbd">↑↓</span> {tr("mover")}
          </span>
          <span>
            <span className="kbd">↵</span> {tr("abrir")}
          </span>
          <span>
            <span className="kbd">{tr("esc")}</span> {tr("fechar")}
          </span>
        </div>
      </div>
    </div>
  );
}

/** The project name opens a menu: the projects already open, and a way to open another. */
function ProjectMenu({ project }: { project: Project | null }) {
  const projects = useProjects();
  const route = useRoute();
  const [open, setOpen] = useState(false);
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
  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };
  return (
    <div className="menu-anchor" ref={box}>
      <button
        type="button"
        className="tab project-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="folder" size={14} />
        {project?.name ?? tr("Projetos")}
        <Icon name="down" size={12} />
      </button>
      {open && (
        <div className="menu" role="menu">
          <span className="menu-label">{tr("Projetos abertos")}</span>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              className={`menu-item ${p.id === project?.id ? "on" : ""}`}
              disabled={!p.exists}
              onClick={() => go(p.initialized ? href.home(p.id) : "/")}
            >
              <span className="menu-mark">
                {p.id === project?.id ? <Icon name="check" size={13} stroke={2.6} /> : <Icon name="folder" size={13} />}
              </span>
              <span className="col" style={{ gap: 1, minWidth: 0 }}>
                <span>{p.name}</span>
                <span
                  className="faint mono"
                  style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {p.path}
                </span>
              </span>
              {p.branch && (
                <span className="menu-branch mono">
                  <Icon name="branch" size={11} />
                  {p.branch}
                </span>
              )}
            </button>
          ))}
          {!projects.length && (
            <span className="faint" style={{ padding: "6px 10px", fontSize: 12.5 }}>
              {tr("Nenhum projeto aberto ainda")}
            </span>
          )}
          <div className="menu-sep" />
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => {
              setOpen(false);
              if (route.name === "projects") window.dispatchEvent(new Event(OPEN_PROJECT_EVENT));
              else navigate("/?open=1");
            }}
          >
            <span className="menu-mark">
              <Icon name="plus" size={13} />
            </span>
            {tr("Abrir outro projeto…")}
          </button>
          {route.name !== "projects" && ( // on the projects page this is where you already are
            <button type="button" role="menuitem" className="menu-item" onClick={() => go("/")}>
              <span className="menu-mark">
                <Icon name="gear" size={13} />
              </span>
              {tr("Gerenciar projetos")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A thin bar at the bottom: connection, branch, what the agents do, what waits for you (the version is in About). */
export function StatusBar({ project, onAbout }: { project: Project | null; onAbout: () => void }) {
  const pid = project?.id;
  const { board } = useBoard(pid);
  const connected = useStudioState((s) => s.connected);
  const [update] = useUpdateCheck();
  const working = board.filter((c) => c.situation === "agent");
  const waiting = board.filter((c) => c.situation === "you");
  const blocked = board.filter((c) => c.situation === "blocked");
  const health = useProjectHealth(pid);
  const stopped = pid ? health?.ok === false : false;
  const projects = useProjects();
  const summaries = Object.values(useSummariesMap(projects.filter((p) => p.initialized && p.exists).map((p) => p.id)));
  if (!pid) {
    // Projects: every project at once
    const agents = summaries.reduce((n, x) => n + x.agents, 0);
    const you = summaries.reduce((n, x) => n + x.waiting, 0);
    return (
      <footer className="statusbar" aria-label={tr("Barra de status")}>
        <Separated>
          <span className="sb-item">
            <b>{tr(projects.length === 1 ? "{n} projeto" : "{n} projetos", { n: projects.length })}</b>
          </span>
          <span className={`sb-item ${agents ? "agent" : ""}`}>
            <span className={`dot ${agents ? "pulse" : ""}`} />
            {agents ? tr("{n} agente(s) trabalhando", { n: agents }) : tr("Nenhum agente rodando")}
          </span>
          {you > 0 && (
            <span className="sb-item you">
              <span className="dot" />
              {tr("{n} decisão(ões) esperando você", { n: you })}
            </span>
          )}
        </Separated>
        <span className="spacer" />
        {update?.available && (
          <button type="button" className="sb-item sb-btn sb-update" onClick={onAbout}>
            {tr("Nova versão do orch")}
          </button>
        )}
      </footer>
    );
  }
  return (
    <footer className="statusbar" aria-label={tr("Barra de status")}>
      <Separated>
        {pid && ( // the live connection is per project: on Projects there is none to show
          <span
            className={`sb-item ${connected ? "ok" : "off"}`}
            title={connected ? tr("Recebendo atualizações ao vivo") : tr("Sem conexão ao vivo")}
          >
            <span className={`dot ${connected ? "pulse" : ""}`} />
            {connected ? tr("ao vivo") : tr("offline")}
          </span>
        )}
        {project?.branch && (
          <span className="sb-item" title={project.path}>
            <Icon name="branch" size={12} />
            {project.branch}
          </span>
        )}
        {pid && stopped && (
          <span className="sb-item bad">
            <Icon name="lock" size={12} />
            {tr("orch parado")}
          </span>
        )}
        {pid &&
          !stopped &&
          (working.length ? (
            <Link
              className="sb-item agent"
              to={href.live(pid, working[0]!.id)}
              title={working.map((c) => c.id).join(", ")}
            >
              <Icon name="spinner" size={12} className="spin" />
              {tr("{n} agente(s) trabalhando", { n: working.length })}
            </Link>
          ) : (
            <span className="sb-item">{tr("Nenhum agente rodando")}</span>
          ))}
        {pid && waiting.length > 0 && (
          <Link className="sb-item you" to={href.home(pid)}>
            <Icon name="question" size={12} />
            {tr("{n} card(s) esperam você", { n: waiting.length })}
          </Link>
        )}
        {pid && blocked.length > 0 && (
          <Link className="sb-item bad" to={href.card(pid, blocked[0]!.id)}>
            <Icon name="alert" size={12} />
            {tr("{n} bloqueado(s)", { n: blocked.length })}
          </Link>
        )}
      </Separated>
      <span className="spacer" />
      <TerminalsItem />
      {update?.available && (
        <button type="button" className="sb-item sb-btn sb-update" onClick={onAbout}>
          {tr("Nova versão do orch")}
        </button>
      )}
    </footer>
  );
}

/** The items of the status bar with a thin line between them, whichever of them show. */
function Separated({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="sb-sep" aria-hidden="true" />}
          {item}
        </Fragment>
      ))}
    </>
  );
}

function TerminalsItem() {
  const n = useTerminals().count();
  if (!n) return null;
  return (
    <Link className="sb-item sb-term" to={href.terminal()}>
      <Icon name="terminal" size={13} />
      {tr(n === 1 ? "1 terminal" : "{n} terminais", { n })}
    </Link>
  );
}

/** Settings of this browser (or of the Orch Studio app): the interface, and how the agents move through a card. */
export type SettingsSection = "profile" | "ui" | "models" | "flow";

export function SettingsDialog({
  onClose,
  section = "profile",
}: {
  onClose: () => void;
  pid?: string | null;
  projectName?: string;
  section?: SettingsSection;
}) {
  const { lang, codeTheme, autoContinue, startOnCreate } = usePrefs();
  const [open, setOpen] = useState<SettingsSection>(section);
  const profile = useProfile();
  const version = useSessionVersion();
  const nav: { key: SettingsSection; icon: IconName; label: string; badge?: number }[] = [
    { key: "profile", icon: "user", label: tr("Perfil") },
    { key: "ui", icon: "palette", label: tr("Interface") },
    { key: "models", icon: "sparkle", label: tr("Modelos") },
    { key: "flow", icon: "play", label: tr("Fluxo dos agentes") },
  ];
  return (
    <Dialog
      title={tr("Configurações")}
      subtitle={tr("Valem para todos os projetos, neste navegador ou no Orch Studio")}
      icon={<Icon name="gear" />}
      onClose={onClose}
      wide
    >
      <div className="settings-layout">
        <nav className="settings-nav" aria-label={tr("Seções")}>
          {nav.map((n) => (
            <button
              key={n.key}
              type="button"
              className={open === n.key ? "on" : ""}
              aria-current={open === n.key ? "page" : undefined}
              onClick={() => setOpen(n.key)}
            >
              <Icon name={n.icon} size={15} />
              {n.label}
              {!!n.badge && <span className="nav-badge">{n.badge}</span>}
            </button>
          ))}
          <div className="settings-me">
            <Avatar profile={profile} size={34} />
            <div className="col" style={{ minWidth: 0, gap: 1, justifyContent: "center" }}>
              <b>{profile?.name || "—"}</b>
              <span className="faint">orch {version}</span>
            </div>
          </div>
        </nav>
        <div className="settings-body">
          {open === "profile" && <ProfileSettings />}
          {open === "models" && <ModelsSettings pid={null} />}
          {open === "ui" && (
            <div className="settings">
              <h2 style={{ fontSize: 18 }}>{tr("Interface")}</h2>
              <section className="settings-row settings-card">
                <span className="settings-icon">
                  <Icon name="globe" size={16} />
                </span>
                <div className="col" style={{ gap: 2, flex: 1 }}>
                  <b>{tr("Idioma")}</b>
                  <span className="faint">
                    {tr("A interface muda na hora. Os documentos dos cards continuam no idioma do projeto.")}
                  </span>
                </div>
                <Segmented
                  label={tr("Idioma")}
                  value={lang}
                  onChange={(v) => prefs.setLang(v as Lang)}
                  options={LANGS.map((l) => ({ value: l.key, label: l.label }))}
                />
              </section>
              <section className="settings-row settings-card">
                <span className="settings-icon">
                  <Icon name="palette" size={16} />
                </span>
                <div className="col" style={{ gap: 2, flex: 1 }}>
                  <b>{tr("Tema do código")}</b>
                  <span className="faint">
                    {tr("Cores do código em Arquivos, Revisão e nos blocos dos documentos.")}
                  </span>
                </div>
                <select
                  className="select"
                  value={codeTheme}
                  onChange={(e) => prefs.setCodeTheme(e.target.value as CodeTheme)}
                  aria-label={tr("Tema do código")}
                >
                  {CODE_THEMES.map((th) => (
                    <option key={th.key} value={th.key}>
                      {th.label}
                    </option>
                  ))}
                </select>
              </section>
            </div>
          )}
          {open === "flow" && (
            <div className="settings">
              <h2 style={{ fontSize: 18 }}>{tr("Fluxo dos agentes")}</h2>
              <section className="settings-row settings-card">
                <span className="settings-icon">
                  <Icon name="card" size={16} />
                </span>
                <label className="col" style={{ gap: 4, flex: 1 }} htmlFor="start-on-create">
                  <b>{tr("Começar o refinamento ao criar um card")}</b>
                  <span className="faint">
                    {tr(
                      "Ligado: assim que você cria o card, os agentes leem o pedido e escrevem a spec, e o card vai direto para o acompanhamento ao vivo.",
                    )}
                  </span>
                  <span className="faint">
                    {tr(
                      "Desligado: o card fica criado no Início, esperando. Você começa quando quiser, pelo botão Começar o refinamento no card. Útil para criar vários cards antes de pôr os agentes para trabalhar ou para revisar o pedido primeiro.",
                    )}
                  </span>
                </label>
                <button
                  id="start-on-create"
                  type="button"
                  role="switch"
                  aria-checked={startOnCreate}
                  className={`switch ${startOnCreate ? "on" : ""}`}
                  onClick={() => prefs.setStartOnCreate(!startOnCreate)}
                >
                  <span />
                </button>
              </section>
              <section className="settings-row settings-card">
                <span className="settings-icon">
                  <Icon name="play" size={16} />
                </span>
                <label className="col" style={{ gap: 4, flex: 1 }} htmlFor="auto-continue">
                  <b>{tr("Seguir com os agentes depois de aprovar")}</b>
                  <span className="faint">
                    {tr(
                      "Ligado: ao aprovar uma etapa, os agentes começam a próxima sozinhos. Desligado: o card espera você clicar em Continuar com os agentes.",
                    )}
                  </span>
                </label>
                <button
                  id="auto-continue"
                  type="button"
                  role="switch"
                  aria-checked={autoContinue}
                  className={`switch ${autoContinue ? "on" : ""}`}
                  onClick={() => prefs.setAutoContinue(!autoContinue)}
                >
                  <span />
                </button>
              </section>
              <span className="faint" style={{ fontSize: 12 }}>
                {tr("Nenhuma das duas aprova nada por você: cada etapa continua esperando a sua decisão.")}
              </span>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
