/** Fila global do que precisa do desenvolvedor (GET /api/attention). */

export type AttentionKind = "decision" | "failure" | "wait" | "workflow" | "project" | "doctor";

export interface AttentionItem {
  pid: string;
  projectName: string;
  card: string;
  title: string;
  type: string;
  phase: string;
  kind: AttentionKind;
  ask: string;
  since: string;
  ageSeconds: number | null;
  href: string;
}

export interface AttentionResponse {
  projects: { pid: string; projectName: string; count: number }[];
  items: AttentionItem[];
  total: number;
}

export function failuresByProject(items: AttentionItem[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    if (it.kind !== "failure") continue;
    m.set(it.pid, (m.get(it.pid) ?? 0) + 1);
  }
  return m;
}

export function decisionsForHome(items: AttentionItem[]): AttentionItem[] {
  return items.filter((it) => it.kind === "decision");
}

/** Short relative age for the attention queue (locale-aware). */
export function formatAttentionAge(seconds: number | null, loc = "pt-BR"): string {
  if (seconds === null || seconds < 0) return "";
  const fmt = new Intl.RelativeTimeFormat(loc, { numeric: "auto", style: "short" });
  if (seconds < 60) return fmt.format(0, "second");
  if (seconds < 3600) return fmt.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return fmt.format(-Math.floor(seconds / 3600), "hour");
  return fmt.format(-Math.floor(seconds / 86_400), "day");
}
