import { PHASE_KEYS, type PhaseKey, type Screen } from "../../domain/card.ts";
import type { Route, SettingsRouteSection } from "./types.ts";

export const href = {
  live: (pid: string, card: string) => `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}/live`,
  review: (pid: string, card: string, at: { s?: string; layer?: string; file?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(at).filter(([, v]) => v) as [string, string][]).toString();
    return `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}/review${q ? `?${q}` : ""}`;
  },
  projects: () => "/",
  splash: () => "/splash",
  connectionError: () => "/connection-error",
  settings: (section?: string) => `/settings${section ? `?section=${encodeURIComponent(section)}` : ""}`,
  notifications: () => "/notifications",
  attention: () => "/attention",
  more: (pid?: string | null) => (pid ? `/p/${encodeURIComponent(pid)}/more` : "/more"),
  doctor: (pid: string) => `/p/${encodeURIComponent(pid)}/doctor`,
  sessions: (pid: string, session?: string) =>
    `/p/${encodeURIComponent(pid)}/sessions${session ? `/${encodeURIComponent(session)}` : ""}`,
  knowledge: (pid: string, tab?: string) => `/p/${encodeURIComponent(pid)}/knowledge${tab ? `?tab=${tab}` : ""}`,
  home: (pid: string) => `/p/${encodeURIComponent(pid)}`,
  mcp: (pid?: string | null) => `/mcp${pid ? `?project=${encodeURIComponent(pid)}` : ""}`,
  terminal: (at: { journal?: boolean; term?: string } = {}) => {
    const q = new URLSearchParams();
    if (at.journal) q.set("view", "journal");
    if (at.journal && at.term) q.set("term", at.term);
    return `/terminal${q.toString() ? `?${q}` : ""}`;
  },
  newCard: (pid: string, sprint?: string) =>
    `/p/${encodeURIComponent(pid)}/new${sprint ? `?sprint=${encodeURIComponent(sprint)}` : ""}`,
  /** Sprints are global (machine-wide): one address with or without a project. The old project addresses still open. */
  sprints: (_pid?: string | null, sprint?: string) => `/sprints${sprint ? `/${encodeURIComponent(sprint)}` : ""}`,
  git: (pid: string, at: { change?: string; commit?: string } = {}) => {
    const q = new URLSearchParams({ panel: "git", ...Object.fromEntries(Object.entries(at).filter(([, v]) => v)) });
    return `/p/${encodeURIComponent(pid)}/files?${q.toString()}`;
  },
  files: (pid: string, path?: string) =>
    `/p/${encodeURIComponent(pid)}/files${path ? `?path=${encodeURIComponent(path)}` : ""}`,
  card: (pid: string, card: string, screen?: Screen, step?: PhaseKey) =>
    `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}${screen ? `/${screen}` : ""}${screen && step ? `?step=${step}` : ""}`,
};

const SCREENS: Screen[] = ["specify", "plan", "prompts", "implement", "quality", "homolog", "production"];

/** Converte pathname + search no modelo Route usado pelo shell. */
export function parseRoute(pathname: string, search: string): Route {
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(search);

  if (parts[0] === "splash") return { name: "splash" };
  if (parts[0] === "connection-error") return { name: "connection-error" };
  if (parts[0] === "settings") {
    const section = query.get("section");
    const allowed: SettingsRouteSection[] = ["profile", "ui", "devices", "notifications", "models", "flow"];
    return {
      name: "settings",
      section: section && allowed.includes(section as SettingsRouteSection) ? (section as SettingsRouteSection) : null,
    };
  }
  if (parts[0] === "notifications") return { name: "notifications" };
  if (parts[0] === "attention") return { name: "attention" };
  if (parts[0] === "more") return { name: "more", pid: null };
  if (parts[0] === "sprints" && parts.length <= 2) return { name: "sprints", pid: null, sprint: parts[1] ?? null };

  if (parts[0] === "p" && parts[1]) {
    const pid = parts[1];
    if (parts[2] === "more") return { name: "more", pid };
    if (parts[2] === "doctor") return { name: "doctor", pid };
    if (parts[2] === "files") {
      const git = query.get("panel") === "git" ? { change: query.get("change"), commit: query.get("commit") } : null;
      return { name: "files", pid, path: query.get("path"), git };
    }
    if (parts[2] === "knowledge") return { name: "knowledge", pid, tab: query.get("tab") };
    if (parts[2] === "sprints") return { name: "sprints", pid, sprint: parts[3] ?? null };
    if (parts[2] === "sessions") return { name: "sessions", pid, session: parts[3] ?? null };
    if (parts[2] === "c" && parts[3]) {
      if (parts[4] === "live") return { name: "live", pid, card: parts[3] };
      if (parts[4] === "review")
        return {
          name: "review",
          pid,
          card: parts[3],
          section: query.get("s"),
          layer: query.get("layer"),
          file: query.get("file"),
        };
      const screen = SCREENS.includes(parts[4] as Screen) ? (parts[4] as Screen) : null;
      const step = PHASE_KEYS.find((k) => k === query.get("step")) ?? null;
      return { name: "card", pid, card: parts[3], screen, step };
    }
    return { name: "home", pid, newCard: parts[2] === "new", sprint: parts[2] === "new" ? query.get("sprint") : null };
  }
  if (parts[0] === "mcp") return { name: "mcp", project: query.get("project") };
  if (parts[0] === "terminal")
    return { name: "terminal", journal: query.get("view") === "journal", term: query.get("term") };
  if (parts.length === 0) return { name: "projects" };
  return { name: "not-found" };
}

/** O projeto da tela, ou null nas telas globais do studio. */
export function routePid(route: Route): string | null {
  return "pid" in route ? route.pid : null;
}
