// The code of a card: each changed file before and after, and the rows of its diff. Pure model, no I/O.

export type Op = ["equal" | "replace" | "delete" | "insert", number, number, number, number];

export interface ChangedFile {
  path: string;
  status: "added" | "modified" | "deleted";
  before: string | null;
  after: string | null;
  ops: Op[];
  added: number;
  removed: number;
  steps: string[];
  criteria: string[];
  tests: { id: string; status: string }[];
  findings: string[];
  issues: { tool: string; rule: string; severity: string; line: number | null; message: string }[];
  uncommitted: boolean;
  inPlan: boolean;
  commits: string[];
}

export type DiffRow =
  | { kind: "same" | "add" | "del"; old: number | null; new: number | null }
  | { kind: "gap"; id: string; old: number; new: number; count: number };

/**
 * The rows of a unified diff: changed lines with `context` unchanged lines around them; longer unchanged runs fold
 * into a gap row, unless their id is in `open`. Line numbers start at 1; `old`/`new` index the before/after lines.
 */
export function diffRows(ops: Op[], context = 3, open: ReadonlySet<string> = new Set()): DiffRow[] {
  const rows: DiffRow[] = [];
  ops.forEach(([tag, i1, i2, j1, j2], n) => {
    if (tag === "equal") {
      const len = i2 - i1;
      const head = n === 0 ? 0 : context;
      const tail = n === ops.length - 1 ? 0 : context;
      const id = `${i1}:${j1}`;
      if (len <= head + tail + 1 || open.has(id)) {
        for (let k = 0; k < len; k++) rows.push({ kind: "same", old: i1 + k + 1, new: j1 + k + 1 });
        return;
      }
      for (let k = 0; k < head; k++) rows.push({ kind: "same", old: i1 + k + 1, new: j1 + k + 1 });
      rows.push({ kind: "gap", id, old: i1 + head + 1, new: j1 + head + 1, count: len - head - tail });
      for (let k = len - tail; k < len; k++) rows.push({ kind: "same", old: i1 + k + 1, new: j1 + k + 1 });
      return;
    }
    for (let i = i1; i < i2; i++) rows.push({ kind: "del", old: i + 1, new: null });
    for (let j = j1; j < j2; j++) rows.push({ kind: "add", old: null, new: j + 1 });
  });
  return rows;
}

/** Files grouped by folder, folders sorted, for the list beside the diff. */
export function byFolder(files: ChangedFile[]): { folder: string; files: ChangedFile[] }[] {
  const groups = new Map<string, ChangedFile[]>();
  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    const folder = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
    groups.set(folder, [...(groups.get(folder) ?? []), f]);
  }
  return [...groups].map(([folder, list]) => ({ folder, files: list }));
}
