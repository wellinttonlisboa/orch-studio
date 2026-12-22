import type { Route } from "../router/types.ts";

export type MobileTabId = "home" | "attention" | "board" | "sprints" | "more";

/** Detail routes hide the bottom tab bar and use the compact top bar with back. */
export function isMobileDetailRoute(route: Route): boolean {
  switch (route.name) {
    case "card":
    case "review":
    case "live":
    case "doctor":
    case "terminal":
    case "mcp":
    case "notifications":
    case "settings":
    case "connection-error":
    case "splash":
    case "not-found":
      return true;
    case "attention":
      return false;
    case "sprints":
      return route.sprint !== null;
    case "files":
      return route.path !== null || route.git !== null;
    case "sessions":
      return route.session !== null;
    case "home":
      return route.newCard;
    case "projects":
    case "knowledge":
    case "more":
      return false;
    default:
      return false;
  }
}

export function mobileTabForRoute(route: Route): MobileTabId | null {
  if (route.name === "projects") return "home";
  if (route.name === "attention") return "attention";
  if (route.name === "home" && !route.newCard) return "board";
  if (route.name === "sprints" && !route.sprint) return "sprints";
  if (route.name === "more") return "more";
  return null;
}

export function showMobileFab(route: Route, pid: string | null): boolean {
  return !!pid && route.name === "home" && !route.newCard;
}
