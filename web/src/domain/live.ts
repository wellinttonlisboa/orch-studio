// What an agent is doing, as the developer watches it: the live items grouped into activities. Pure model, no I/O.

export interface LiveEvent {
  event?: string;
  [key: string]: unknown;
}

export interface Activity {
  skill: string;
  task: string;
  model: string;
  mode: string;
  started: number | null; // epoch ms
  events: LiveEvent[]; // everything after the start line
  result: { ok: boolean; cost: number | null; turns: number | null; text: string } | null;
}

/** Splits the stream at each activity start; items before any start form an untitled activity. */
export function activities(items: LiveEvent[]): Activity[] {
  const out: Activity[] = [];
  for (const item of items) {
    if (item.event === "start" || !out.length) {
      out.push({
        skill: item.event === "start" ? String(item.skill ?? "") : "",
        task: item.event === "start" ? String(item.task ?? "") : "",
        model: item.event === "start" ? String(item.model ?? "") : "",
        mode: item.event === "start" ? String(item.mode ?? "") : "",
        started: item.event === "start" && typeof item.started === "number" ? item.started * 1000 : null,
        events: [],
        result: null,
      });
      if (item.event === "start") continue;
    }
    const current = out[out.length - 1]!;
    if (item.event === "init" && item.model && !current.model) current.model = String(item.model);
    if (item.event === "result") {
      current.result = {
        ok: !!item.ok,
        cost: typeof item.cost === "number" ? item.cost : null,
        turns: typeof item.turns === "number" ? item.turns : null,
        text: String(item.text ?? ""),
      };
    }
    current.events.push(item);
  }
  return out;
}

export type ToolKind = "read" | "edit" | "run" | "search" | "web" | "plan" | "other";

const TOOL_KIND: Record<string, ToolKind> = {
  Read: "read",
  NotebookRead: "read",
  LS: "read",
  Edit: "edit",
  MultiEdit: "edit",
  Write: "edit",
  NotebookEdit: "edit",
  Bash: "run",
  BashOutput: "run",
  KillShell: "run",
  Grep: "search",
  Glob: "search",
  WebFetch: "web",
  WebSearch: "web",
  TodoWrite: "plan",
  Task: "plan",
};

export function toolKind(tool: string): ToolKind {
  return TOOL_KIND[tool] ?? "other";
}

/** Files the agent read or changed in an activity, most recent first, each once. */
export function touchedFiles(events: LiveEvent[], root = ""): { path: string; kind: "read" | "edit" }[] {
  const seen = new Map<string, "read" | "edit">();
  for (const e of events) {
    if (e.event !== "tool") continue;
    const kind = toolKind(String(e.tool ?? ""));
    if (kind !== "read" && kind !== "edit") continue;
    let path = String(e.detail ?? "");
    if (!path || path.includes(" ")) continue;
    if (root && path.startsWith(`${root}/`)) path = path.slice(root.length + 1);
    const before = seen.get(path);
    seen.delete(path);
    seen.set(path, before === "edit" || kind === "edit" ? "edit" : "read");
  }
  return [...seen].reverse().map(([path, kind]) => ({ path, kind }));
}

export function elapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(sec).padStart(2, "0")}s` : `${sec}s`;
}

/** One item of the agent's own task list, as it stands after the events seen so far. */
export interface AgentTodo {
  text: string;
  status: "pending" | "in_progress" | "completed";
}

/** The agent's task list in an activity: TodoWrite replaces it; TaskCreate adds; TaskUpdate changes one item. */
export function agentTodos(events: LiveEvent[]): AgentTodo[] {
  let list: (AgentTodo & { deleted?: boolean })[] = [];
  const norm = (s: unknown): AgentTodo["status"] =>
    s === "completed" || s === "done" ? "completed" : s === "in_progress" ? "in_progress" : "pending";
  for (const e of events) {
    if (e.event !== "todo") continue;
    if (e.op === "set") {
      list = (Array.isArray(e.items) ? e.items : []).map((i: { text?: unknown; status?: unknown }) => ({
        text: String(i.text ?? ""),
        status: norm(i.status),
      }));
    } else if (e.op === "add") {
      list.push({ text: String(e.text ?? ""), status: "pending" });
    } else if (e.op === "update") {
      const item = list[Number(e.id) - 1];
      if (!item) continue;
      if (e.status === "deleted") item.deleted = true;
      else if (e.status) item.status = norm(e.status);
      if (e.text) item.text = String(e.text);
    }
  }
  return list.filter((i) => !i.deleted && i.text).map(({ text, status }) => ({ text, status }));
}
