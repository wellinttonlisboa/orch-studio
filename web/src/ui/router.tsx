// A small history router: the address bar is the state of the screen, so links and reloads keep the place.
import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { PHASE_KEYS, type PhaseKey, type Screen } from "../domain/card.ts";

export type Route =
  | { name: "projects" }
  | { name: "home"; pid: string; newCard: boolean; sprint: string | null }
  | { name: "sprints"; pid: string; sprint: string | null }
  | { name: "files"; pid: string; path: string | null; git: { change: string | null; commit: string | null } | null }
  | { name: "card"; pid: string; card: string; screen: Screen | null; step: PhaseKey | null }
  | { name: "review"; pid: string; card: string; section: string | null; layer: string | null; file: string | null }
  | { name: "live"; pid: string; card: string }
  | { name: "knowledge"; pid: string; tab: string | null }
  | { name: "sessions"; pid: string; session: string | null }
  | { name: "terminal"; journal: boolean; term: string | null };

const SCREENS: Screen[] = ["specify", "plan", "prompts", "implement", "quality", "homolog", "production"];

export function parse(pathname: string, search: string): Route {
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const query = new URLSearchParams(search);
  if (parts[0] === "p" && parts[1]) {
    const pid = parts[1];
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
  if (parts[0] === "terminal")
    return { name: "terminal", journal: query.get("view") === "journal", term: query.get("term") };
  return { name: "projects" };
}

/** The project of the screen, or null on the screens of the studio (projects, terminal). */
export function routePid(route: Route): string | null {
  return "pid" in route ? route.pid : null;
}

export const href = {
  live: (pid: string, card: string) => `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}/live`,
  review: (pid: string, card: string, at: { s?: string; layer?: string; file?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(at).filter(([, v]) => v) as [string, string][]).toString();
    return `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}/review${q ? `?${q}` : ""}`;
  },
  projects: () => "/",
  sessions: (pid: string, session?: string) =>
    `/p/${encodeURIComponent(pid)}/sessions${session ? `/${encodeURIComponent(session)}` : ""}`,
  knowledge: (pid: string, tab?: string) => `/p/${encodeURIComponent(pid)}/knowledge${tab ? `?tab=${tab}` : ""}`,
  home: (pid: string) => `/p/${encodeURIComponent(pid)}`,
  terminal: (at: { journal?: boolean; term?: string } = {}) => {
    const q = new URLSearchParams();
    if (at.journal) q.set("view", "journal");
    if (at.journal && at.term) q.set("term", at.term);
    return `/terminal${q.toString() ? `?${q}` : ""}`;
  },
  newCard: (pid: string, sprint?: string) =>
    `/p/${encodeURIComponent(pid)}/new${sprint ? `?sprint=${encodeURIComponent(sprint)}` : ""}`,
  sprints: (pid: string, sprint?: string) =>
    `/p/${encodeURIComponent(pid)}/sprints${sprint ? `/${encodeURIComponent(sprint)}` : ""}`,
  git: (pid: string, at: { change?: string; commit?: string } = {}) => {
    const q = new URLSearchParams({ panel: "git", ...Object.fromEntries(Object.entries(at).filter(([, v]) => v)) });
    return `/p/${encodeURIComponent(pid)}/files?${q.toString()}`;
  },
  files: (pid: string, path?: string) =>
    `/p/${encodeURIComponent(pid)}/files${path ? `?path=${encodeURIComponent(path)}` : ""}`,
  card: (pid: string, card: string, screen?: Screen, step?: PhaseKey) =>
    `/p/${encodeURIComponent(pid)}/c/${encodeURIComponent(card)}${screen ? `/${screen}` : ""}${screen && step ? `?step=${step}` : ""}`,
};

export function navigate(to: string, replace = false): void {
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.pathname, location.search));
  useEffect(() => {
    const update = () => setRoute(parse(location.pathname, location.search));
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return route;
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={click} {...rest} />;
}
