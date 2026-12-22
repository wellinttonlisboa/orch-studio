// Projects opened in Orch Studio and the files of one of them.

/** The numbers of a project's card on the Projects screen (orch serve: /projects/<id>/summary). */
export interface ProjectSummary {
  today: string;
  days: string[];
  /** Every card of the project, done ones included: the first-run steps end when this is above zero. */
  cards: number;
  open: number;
  waiting: number;
  agents: number;
  blocked: number;
  openByDay: number[];
  costByDay: number[];
  cost: number;
  costBefore: number;
  developers: { user: string; name: string; initials: string }[];
  sprint: { id: string; day: number; workingDays: number } | null;
  stack: string;
  findingsOpen: number;
  lastActivityAt: string;
  live: { card: string; text: string } | null;
  doctorPending: number;
  /** True when AGENTS.md still lacks project/architecture/conventions and the repo has code. */
  contextNeeded: boolean;
}

/** Faixa lateral na home (proposta Mockup). */
export type HomeStrip = "you" | "bad" | "agent" | "ok" | "start" | "nosprint" | "gone";

export type HomeSituationFilter = "all" | "you" | "bad" | "agent" | "ok" | "idle";

export type ProjectState = "you" | "agent" | "health" | "nosprint" | "ok" | "start" | "gone";

/** The most urgent thing about a project, which colors its card: decisions waiting first. A folder without git or
 * without .orch/ still has to be started (git init, orch init and the doctor's fixes, in one click); "ok" has no
 * chip. `pending` is the number of required items of orch doctor that are not solved. */
/** The developers of a project: its owner and whoever has an open card in it. */
export function involves(p: { owner: string }, s: ProjectSummary | undefined | null, user: string): boolean {
  return p.owner === user || (s?.developers ?? []).some((x) => x.user === user);
}

/** For the filter: a project can be in more than one situation at once (a decision waits while agents work);
 * the card shows the most urgent one (projectState), the filter finds it under each. */
export function inState(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s: ProjectSummary | undefined | null,
  pending: number,
  k: ProjectState,
): boolean {
  if (k === "gone") return !p.exists;
  if (!p.exists) return false;
  if (k === "start") return !p.git || !p.initialized;
  if (!p.git || !p.initialized) return false;
  if (k === "you") return !!s?.waiting;
  if (k === "health") return pending > 0;
  if (k === "agent") return !!s?.agents;
  if (k === "nosprint") return !!s && !s.sprint;
  return projectState(p, s, pending) === k;
}

/** Classificação visual da home; prioridade: você → erro → agente → iniciar → sem sprint → em dia. */
export function homeStrip(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s?: ProjectSummary | null,
  doctorPending = 0,
): HomeStrip {
  if (!p.exists) return "gone";
  if (!p.git || !p.initialized) return "start";
  if (s?.waiting) return "you";
  if ((s?.blocked ?? 0) > 0 || doctorPending > 0) return "bad";
  if (s?.agents) return "agent";
  if (s && !s.sprint) return "nosprint";
  return "ok";
}

/** The first-run steps of the home: open the repository folder, start the project, create the first sprint, specify the first card. */
export const FIRST_RUN_STEPS = 4;

/** How many first-run steps are complete for one project: 0–3. The fourth step is the first card. */
export type ProjectSetupDone = 0 | 1 | 2 | 3;

export interface FirstRun<P> {
  /** Welcome-only: null while no repository was opened yet. */
  project: P | null;
  /** How many steps are done on the zero-project welcome (always 0 there). */
  done: ProjectSetupDone;
}

/**
 * Per-project setup on the home: open folder, start, first sprint, first card. Returns null once the project has a card;
 * otherwise returns how many steps are already done (0–3), read from exists/git/initialized, sprint and cards.
 */
export function projectSetupDone(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s: ProjectSummary | undefined | null,
): ProjectSetupDone | null {
  if (!p.exists) return null;
  if ((s?.cards ?? 0) > 0) return null;
  if (!p.git || !p.initialized) return 1;
  if (s?.contextNeeded || (s?.doctorPending ?? 0) > 0) return 2;
  return s?.sprint ? 3 : 2;
}

const HOME_STRIP_RANK: Record<HomeStrip, number> = {
  you: 0,
  bad: 1,
  agent: 2,
  start: 3,
  nosprint: 4,
  gone: 5,
  ok: 6,
};

export function homeStripRank(strip: HomeStrip): number {
  return HOME_STRIP_RANK[strip];
}

export function homeFilterMatch(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s: ProjectSummary | undefined | null,
  doctorPending: number,
  filter: HomeSituationFilter,
): boolean {
  if (filter === "all") return true;
  const strip = homeStrip(p, s, doctorPending);
  if (filter === "you") return !!s?.waiting;
  if (filter === "bad") return (s?.blocked ?? 0) > 0 || doctorPending > 0;
  if (filter === "agent") return !!s?.agents;
  if (filter === "ok") return strip === "ok";
  if (filter === "idle") return strip === "start" || strip === "nosprint" || strip === "gone";
  return true;
}

/** Tags de situação para filtros (um projeto pode entrar em mais de um). */
export function stateTags(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s: ProjectSummary | undefined | null,
  doctorPending: number,
): HomeSituationFilter[] {
  const tags: HomeSituationFilter[] = [];
  if (!p.exists || !p.git || !p.initialized) tags.push("idle");
  if (s?.waiting) tags.push("you");
  if ((s?.blocked ?? 0) > 0 || doctorPending > 0) tags.push("bad");
  if (s?.agents) tags.push("agent");
  if (homeStrip(p, s, doctorPending) === "ok") tags.push("ok");
  if (!tags.length) tags.push("idle");
  return tags;
}

export function projectState(
  p: { exists: boolean; git: boolean; initialized: boolean },
  s?: ProjectSummary | null,
  pending = 0,
): ProjectState {
  if (!p.exists) return "gone";
  if (!p.git || !p.initialized) return "start";
  if (s?.waiting) return "you";
  if (pending) return "health";
  if (s?.agents) return "agent";
  if (s && !s.sprint) return "nosprint";
  return "ok";
}

/** Change of the last 7 days' cost against the 7 before, in percent (null when there is nothing to compare). */
export function costChange(s: ProjectSummary): number | null {
  if (!s.costBefore) return null;
  return Math.round(((s.cost - s.costBefore) / s.costBefore) * 100);
}

export interface Project {
  id: string;
  name: string;
  path: string;
  exists: boolean;
  initialized: boolean;
  git: boolean;
  branch: string;
  filesOutdated: number;
  owner: string; // who opened it in the studio (git e-mail): a project always belongs to someone
  ownerName: string; // Orch Studio files (skills, templates, subagents) older than this orch's
}

/** Is there a newer orch, and where updates come from (how install.sh installed it). */
export interface UpdateCheck {
  current: string;
  latest: string | null;
  available: boolean;
  reason: "" | "version" | "changes" | "remote" | "skills";
  behind: number;
  changes: number;
  notes: string[]; // what the new version brings, the new commits, or the files that changed
  skills: string[]; // Orch Studio skills changed without a release: the update releases them first
  ts: number; // when the check ran (seconds)
  source: { kind: "checkout" | "index" | "unknown"; path: string; index: string };
  error: { code: string; params: Record<string, string | number> } | null;
}

export type UpdateStepId = "pull" | "skills" | "install" | "app" | "mod" | "files" | "restart";
export interface UpdateStep {
  id: UpdateStepId;
  status: "pending" | "running" | "done" | "failed" | "skipped";
  seconds: number;
  detail: string;
}
export interface UpdateJob {
  state: "running" | "done" | "failed";
  target: string | null;
  log: string;
  steps: UpdateStep[];
  projects: string[];
}

export interface Folder {
  name: string;
  path: string;
  git: boolean;
  orch: boolean;
}

export interface FolderListing {
  path: string;
  parent: string | null;
  git: boolean;
  orch: boolean;
  folders: Folder[];
}

export interface FileTree {
  branch: string;
  files: string[];
  status: Record<string, string>;
  truncated: boolean;
}

export interface FileContent {
  path: string;
  size: number;
  binary: boolean;
  tooLarge: boolean;
  text: string;
}

export interface TreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  children: TreeNode[];
  status?: string; // M, A, ?? ... from git; on a folder: something changed inside
}

/** Builds a sorted tree (folders first) from git's flat list of paths. */
export function buildTree(files: string[], status: Record<string, string> = {}): TreeNode {
  const root: TreeNode = { name: "", path: "", kind: "dir", children: [] };
  for (const file of files) {
    const parts = file.split("/");
    let node = root;
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join("/");
      const isFile = i === parts.length - 1;
      let child = node.children.find((c) => c.name === part);
      if (!child) {
        child = { name: part, path, kind: isFile ? "file" : "dir", children: [] };
        node.children.push(child);
      }
      if (status[file]) child.status = isFile ? status[file] : "•";
      node = child;
    });
  }
  const sort = (n: TreeNode) => {
    n.children.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1));
    n.children.forEach(sort);
  };
  sort(root);
  return root;
}

export function languageOf(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const known: Record<string, string> = {
    ts: "TypeScript",
    tsx: "TypeScript",
    js: "JavaScript",
    py: "Python",
    java: "Java",
    kt: "Kotlin",
    md: "Markdown",
    json: "JSON",
    jsonl: "JSON Lines",
    yml: "YAML",
    yaml: "YAML",
    sql: "SQL",
    sh: "Shell",
    css: "CSS",
    html: "HTML",
  };
  return known[ext] ?? ext.toUpperCase();
}
