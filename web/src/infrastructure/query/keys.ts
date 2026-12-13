export const queryKeys = {
  session: ["orch", "session"] as const,
  attention: ["orch", "attention"] as const,
  projects: ["orch", "projects"] as const,
  profile: (pid: string | null) => ["orch", "profile", pid] as const,
  health: (pid: string) => ["orch", "health", pid] as const,
  summary: (pid: string) => ["orch", "summary", pid] as const,
  board: (pid: string) => ["orch", "board", pid] as const,
  card: (pid: string, card: string) => ["orch", "card", pid, card] as const,
  review: (pid: string, card: string) => ["orch", "review", pid, card] as const,
  live: (pid: string, card: string) => ["orch", "live", pid, card] as const,
  knowledge: (pid: string) => ["orch", "knowledge", pid] as const,
};
