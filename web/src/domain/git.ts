// The repository as the source control panel shows it. Pure model, no I/O.

export interface GitFile {
  path: string;
  code: string;
} // code: M, A, D, R, U (untracked)
export interface GitCommit {
  sha: string;
  short: string;
  subject: string;
  author: string;
  date: string;
  refs: string[];
}
export interface GitStatus {
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  head: GitCommit | null;
  staged: GitFile[];
  changed: GitFile[];
  untracked: GitFile[];
  log: GitCommit[];
  committed?: string;
}

export const pendingCount = (s: GitStatus | null) =>
  s ? new Set([...s.staged, ...s.changed, ...s.untracked].map((f) => f.path)).size : 0;

/** Ids of the flow a commit message cites (#600 TASK-1, #SESSION-3), to link the commit to its card or session. */
export function citedIn(subject: string): { card: string | null; ids: string[] } {
  const card = /#([A-Za-z0-9][A-Za-z0-9_-]*)/.exec(subject)?.[1] ?? null;
  const ids = [...subject.matchAll(/\b([A-Z][A-Z0-9]*-\d+)\b/g)].map((m) => m[1]!).filter((id) => id !== card);
  return { card, ids: [...new Set(ids)] };
}

/** "agora", "5 min", "3 h", "2 d", or the date. */
export function ago(iso: string, now = Date.now()): { n: number; unit: "now" | "min" | "h" | "d" } | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const s = Math.max(0, (now - t) / 1000);
  if (s < 60) return { n: 0, unit: "now" };
  if (s < 3600) return { n: Math.floor(s / 60), unit: "min" };
  if (s < 86400) return { n: Math.floor(s / 3600), unit: "h" };
  return { n: Math.floor(s / 86400), unit: "d" };
}
