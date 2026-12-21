import type { PhaseKey, Screen } from "../../domain/card.ts";

export type SettingsRouteSection = "profile" | "ui" | "devices" | "notifications" | "models" | "flow";

/** Estado de navegação legível pelo shell e pelas telas (espelha o endereço). */
export type Route =
  | { name: "projects" }
  | { name: "splash" }
  | { name: "connection-error" }
  | { name: "settings"; section: SettingsRouteSection | null }
  | { name: "notifications" }
  | { name: "attention" }
  | { name: "home"; pid: string; newCard: boolean; sprint: string | null }
  | { name: "doctor"; pid: string }
  | { name: "sprints"; pid: string | null; sprint: string | null }
  | { name: "files"; pid: string; path: string | null; git: { change: string | null; commit: string | null } | null }
  | { name: "card"; pid: string; card: string; screen: Screen | null; step: PhaseKey | null }
  | { name: "review"; pid: string; card: string; section: string | null; layer: string | null; file: string | null }
  | { name: "live"; pid: string; card: string }
  | { name: "knowledge"; pid: string; tab: string | null }
  | { name: "sessions"; pid: string; session: string | null }
  | { name: "terminal"; journal: boolean; term: string | null }
  | { name: "mcp"; project: string | null }
  | { name: "more"; pid: string | null }
  | { name: "not-found" };
