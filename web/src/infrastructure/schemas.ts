// Anti-corruption layer: the JSON of orch serve, validated and turned into the domain model.
import { z } from "zod";
import { NO_FACTS, PHASE_KEYS, type CardDetail, type CardSummary, NO_TOKENS } from "../domain/card.ts";

const str = z
  .string()
  .nullable()
  .optional()
  .transform((v) => v ?? null);
const text = z
  .string()
  .nullable()
  .optional()
  .transform((v) => v ?? "");
const list = <T extends z.ZodTypeAny>(item: T) =>
  z
    .array(item)
    .nullable()
    .optional()
    .transform((v) => v ?? []);
const phase = z.enum(PHASE_KEYS).catch("specify");

const gate = z.object({
  name: str,
  choice: str,
  reason: text,
  command: str,
  waiting: list(z.object({ target: z.string(), what: text })),
  openQuestions: list(z.string()),
  proposedVerdict: str,
});

const count = z.number().catch(0);
const facts = z.object({
  criteria: count,
  tests: z
    .object({
      total: count,
      passed: count,
      failed: count,
      levels: z
        .record(z.string(), z.object({ total: count, passed: count, failed: count }))
        .optional()
        .catch(undefined)
        .transform((v) => v ?? {}),
    })
    .catch({ total: 0, passed: 0, failed: 0, levels: {} }),
  findingsOpen: count,
  questions: z.object({ total: count, open: count }).catch({ total: 0, open: 0 }),
  task: z
    .object({ id: z.string(), index: count, total: count })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  tasksDone: count,
  tasksTotal: count,
  activities: count,
  models: list(z.string()),
  createdAt: text,
  createdBy: text,
  sprint: text,
  validation: z.object({ done: count, total: count, failed: count }).catch({ done: 0, total: 0, failed: 0 }),
  homolog: str,
  production: str,
  flag: str,
  size: z
    .object({
      set: z.boolean().catch(false),
      by: z.enum(["developer", "agent", "document"]).nullable().catch(null),
      who: text,
      at: text,
      reason: text,
      model: z.string().optional().catch(undefined),
    })
    .catch({ set: false, by: null, who: "", at: "", reason: "" }),
  refined: z.boolean().catch(false),
});

export const cardSummary = z.object({
  id: z.string(),
  dir: z
    .string()
    .optional()
    .catch(undefined)
    .transform((v) => v ?? ""),
  title: z.string().catch(""),
  type: z.enum(["feature", "bug", "hotfix"]).catch("feature"),
  size: z.enum(["small", "medium", "large"]).catch("medium"),
  stage: text,
  phase,
  phaseIndex: z.number().catch(0),
  situation: z.enum(["you", "agent", "ready", "blocked", "done"]).catch("ready"),
  gate: gate
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  blocked: str,
  blockedDetail: str,
  cost: z.number().catch(0),
  tokens: z
    .object({
      in: z.number().catch(0),
      out: z.number().catch(0),
      cacheRead: z.number().catch(0),
      cacheWrite: z.number().catch(0),
    })
    .optional()
    .catch(undefined)
    .transform((v) => v ?? NO_TOKENS),
  runningBy: str,
  updatedAt: str,
  facts: facts
    .nullable()
    .optional()
    .transform((v) => v ?? NO_FACTS),
  live: z
    .object({
      event: z.enum(["tool", "text", "start"]).catch("start"),
      tool: str,
      detail: str,
      text: str,
      skill: str,
      task: str,
      started: z
        .number()
        .nullable()
        .optional()
        .transform((v) => v ?? null),
    })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  owner: text,
  ownerName: text,
  initials: text,
}) satisfies z.ZodType<CardSummary>;

const document = z.object({
  name: z.string(),
  file: text,
  status: str,
  approvedBy: str,
  approvedAt: str,
  skill: str,
  words: z.number().catch(0),
  body: text,
});

const deployment = z
  .object({
    env: z.enum(["homolog", "production"]),
    version: z.string(),
    at: z.string(),
    by: text,
    flag: text,
    rollout: text,
    pipeline: text,
  })
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const statusCounts = z.object({
  all: count,
  you: count,
  bad: count,
  agent: count,
  ok: count,
  idle: count,
});

/** One page of the cards list: the cards, the total and what each filter would show. */
export const cardListPage = z.object({
  items: z.array(cardSummary),
  total: count,
  page: count,
  pageSize: count,
  counts: z.object({
    status: statusCounts,
    scope: z.object({ mine: count, all: count }),
    columns: z.record(z.string(), count),
    peers: z.object({ you: count, bad: count }),
  }),
});

export const cardDetail = cardSummary.extend({
  adrs: z
    .record(z.string(), z.string())
    .optional()
    .catch(undefined)
    .transform((v) => v ?? {}),
  commit: z
    .object({ scope: z.string(), message: text, files: list(z.string()) })
    .nullable()
    .optional()
    .catch(null)
    .transform((v) => v ?? null),
  phases: list(z.object({ key: phase, label: z.string(), state: z.enum(["done", "current", "next", "skipped"]) })),
  documents: list(document),
  prompts: list(document),
  criteria: list(z.object({ id: z.string(), text: text })),
  tasks: list(
    z.object({
      id: z.string(),
      title: text,
      status: str,
      dependsOn: list(z.string()),
      criteria: list(z.string()),
      tests: list(z.string()),
      prompt: str,
      evidence: z.boolean().catch(false),
    }),
  ),
  tests: list(
    z.object({
      id: z.string(),
      criteria: list(z.string()),
      level: str,
      scenario: text,
      automated: z.boolean().catch(true),
      result: str,
    }),
  ),
  findings: list(
    z.object({
      id: z.string(),
      severity: str,
      status: str,
      task: str,
      kind: z.enum(["code", "config", "env"]).catch("code"),
      text: text,
    }),
  ),
  questions: list(
    z.object({
      id: z.string(),
      target: z.string(),
      document: text,
      status: text,
      question: text,
      options: list(z.string()),
      answer: str,
    }),
  ),
  rollout: z
    .object({
      homolog: deployment,
      production: deployment,
      items: list(
        z.object({
          item: z.string(),
          text: text,
          state: z.enum(["pending", "ok", "failed"]).catch("pending"),
          evidence: text,
          note: text,
          by: text,
          at: text,
        }),
      ),
      missing: list(z.string()),
    })
    .catch({ homolog: null, production: null, items: [], missing: [] }),
  workflow: z
    .object({
      status: text,
      message: text,
      runs: z.number().catch(0),
      activities: list(
        z.object({
          ts: str,
          key: str,
          skill: str,
          step: str,
          ok: z
            .boolean()
            .nullable()
            .optional()
            .transform((v) => v ?? null),
          cost: z
            .number()
            .nullable()
            .optional()
            .transform((v) => v ?? null),
          model: str,
          error: str,
        }),
      ),
    })
    .catch({ status: "", message: "", runs: 0, activities: [] }),
  timeline: list(z.object({ ts: str, type: str, artifact: str, skill: str, actor: str, note: str })),
  verdict: str,
  running: z.boolean().catch(false),
}) satisfies z.ZodType<CardDetail>;

export const initStatus = z.object({
  prepared: z.boolean().catch(false),
  claude: z.boolean().catch(false),
  empty: list(z.string()),
  needed: z.boolean().catch(false),
  analyzed: z.boolean().catch(false),
  agent: z.boolean().catch(false),
  running: z.boolean().catch(false),
  log: text,
  ok: z.boolean().optional(),
  alreadyRunning: z.boolean().optional(),
});

export const project = z
  .object({
    id: z.string(),
    name: z.string(),
    path: z.string(),
    exists: z.boolean().catch(true),
    initialized: z.boolean().catch(false),
    git: z.boolean().catch(false),
    branch: z.string().catch(""),
    files_outdated: z.number().catch(0),
    owner: z.string().catch(""),
    owner_name: z.string().catch(""),
  })
  .transform(({ files_outdated, owner_name, ...p }) => ({
    ...p,
    filesOutdated: files_outdated,
    ownerName: owner_name,
  }));

export const locateCandidate = z.object({
  path: z.string(),
  name: z.string(),
  origin: z.string().optional().default(""),
  score: z.number().int(),
  reason: z.string(),
});

export const locateResponse = z.object({ candidates: z.array(locateCandidate) });

export const updateCheck = z.object({
  current: z.string().catch(""),
  latest: z.string().nullable().catch(null),
  available: z.boolean().catch(false),
  reason: z.enum(["", "version", "changes", "remote", "skills"]).catch(""),
  behind: z.number().catch(0),
  changes: z.number().catch(0),
  notes: list(z.string()),
  ts: z.number().catch(0),
  skills: list(z.string()),
  source: z
    .object({ kind: z.enum(["checkout", "index", "unknown"]).catch("unknown"), path: text, index: text })
    .catch({ kind: "unknown", path: "", index: "" }),
  error: z
    .union([
      z.object({
        code: z.string(),
        params: z.record(z.string(), z.union([z.string(), z.number()])).catch({}),
      }),
      z.literal("").transform(() => null),
      z.null(),
    ])
    .catch(null),
});

export const updateJob = z
  .object({
    state: z.enum(["running", "done", "failed"]).catch("running"),
    target: z.string().nullable().catch(null),
    log: text,
    steps: list(
      z.object({
        id: z.enum(["pull", "skills", "install", "app", "mod", "files", "restart"]),
        status: z.enum(["pending", "running", "done", "failed", "skipped"]).catch("pending"),
        seconds: z.number().catch(0),
        detail: text,
      }),
    ),
    projects: list(z.string()),
  })
  .nullable();

export const folderListing = z.object({
  path: z.string(),
  parent: str,
  git: z.boolean(),
  orch: z.boolean(),
  folders: list(z.object({ name: z.string(), path: z.string(), git: z.boolean(), orch: z.boolean() })),
});

export const fileTree = z.object({
  branch: text,
  files: list(z.string()),
  status: z.record(z.string(), z.string()).catch({}),
  truncated: z.boolean().catch(false),
});

export const fileContent = z.object({
  path: z.string(),
  size: z.number(),
  binary: z.boolean(),
  tooLarge: z.boolean(),
  text: text,
});

const op = z.tuple([z.enum(["equal", "replace", "delete", "insert"]), z.number(), z.number(), z.number(), z.number()]);
const num = z
  .number()
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const files = list(
  z
    .object({
      path: z.string(),
      status: z.enum(["added", "modified", "deleted"]).catch("modified"),
      before: str,
      after: str,
      ops: list(op),
      added: z.number().catch(0),
      removed: z.number().catch(0),
      steps: list(z.string()),
      criteria: list(z.string()),
      tests: list(z.object({ id: z.string(), status: text })),
      findings: list(z.string()),
      issues: list(z.object({ tool: text, rule: text, severity: text, line: num, message: text })),
      uncommitted: z.boolean().catch(false),
      in_plan: z.boolean().catch(false),
      commits: list(z.string()),
    })
    .transform(({ in_plan, ...f }) => ({ ...f, inPlan: in_plan })),
);
const n = z
  .number()
  .nullable()
  .optional()
  .transform((v) => v ?? 0);
const bucket = z
  .object({ cost: n, rework: n, runs: n, seconds: n, tokens_in: n, tokens_out: n, phase: text })
  .transform(({ tokens_in, tokens_out, ...b }) => ({ ...b, tokensIn: tokens_in, tokensOut: tokens_out }));
const buckets = z.record(z.string(), bucket).catch({});
const flag = z
  .union([z.string(), z.number(), z.boolean()])
  .nullable()
  .transform((v) => v ?? "");

export const cardReview = z.object({
  how: text,
  base: text,
  head: text,
  binary: list(z.string()),
  uncommitted: list(z.string()),
  files,
  commits: list(
    z.object({
      short: z.string(),
      subject: text,
      date: text,
      author: text,
      files: list(z.string()),
      steps: list(z.string()),
    }),
  ),
  summary: z.object({ delivers: text, problem: text }).catch({ delivers: "", problem: "" }),
  flow: list(
    z
      .object({ artifact: z.string(), file: text, status: text, approved_by: text, approved_at: text, returned: n })
      .transform(({ approved_by, approved_at, ...g }) => ({ ...g, approvedBy: approved_by, approvedAt: approved_at })),
  ),
  verdict: text,
  steps: list(
    z.object({
      id: z.string(),
      title: text,
      status: text,
      criteria: list(z.string()),
      tests: list(z.string()),
      files: list(z.string()),
    }),
  ),
  criteria: list(z.object({ id: z.string(), text: text, tests: list(z.string()) })),
  tests: list(
    z
      .object({
        id: z.string(),
        criterion: text,
        level: text,
        scenario: text,
        automated: z.boolean().catch(true),
        status: text,
        suite: text,
        ran_at: text,
        log: text,
      })
      .transform(({ ran_at, ...t }) => ({ ...t, ranAt: ran_at })),
  ),
  findings: list(
    z.object({ id: z.string(), severity: text, status: text, text: text, file: text, line: num, step: text }),
  ),
  issues: list(z.object({ tool: text, rule: text, severity: text, file: text, line: num, message: text })),
  timeline: list(
    z.object({
      ts: text,
      kind: z.enum(["ok", "fail", "wait", "developer"]).catch("ok"),
      event: text,
      args: z.record(z.string(), flag).catch({}),
    }),
  ),
  prompts: list(z.object({ name: z.string(), step: text, title: text, status: text, text: text })),
  costs: z.object({
    summary: z
      .object({
        cost: n,
        rework_cost: n,
        rework_share: n,
        tokens_in: n,
        tokens_out: n,
        cache_read: n,
        runs: n,
        rework_runs: n,
        first_pass_yield: n,
        lead_seconds: n,
        agent_seconds: n,
        waiting_seconds: n,
        blocked_seconds: n,
        decisions: z.record(z.string(), n).catch({}),
        phases: buckets,
        skills: buckets,
        models: buckets,
        causes: z.record(z.string(), z.object({ cost: n, runs: n })).catch({}),
      })
      .transform((s) => ({
        cost: s.cost,
        reworkCost: s.rework_cost,
        reworkShare: s.rework_share,
        tokensIn: s.tokens_in,
        tokensOut: s.tokens_out,
        cacheRead: s.cache_read,
        runs: s.runs,
        reworkRuns: s.rework_runs,
        firstPassYield: s.first_pass_yield,
        leadSeconds: s.lead_seconds,
        agentSeconds: s.agent_seconds,
        waitingSeconds: s.waiting_seconds,
        blockedSeconds: s.blocked_seconds,
        decisions: s.decisions,
        phases: s.phases,
        skills: s.skills,
        models: s.models,
        causes: s.causes,
      })),
    waits: list(
      z.object({
        kind: z.enum(["gate", "blocked"]).catch("gate"),
        gate: text,
        start: text,
        end: text,
        seconds: n,
        message: text,
      }),
    ),
    terminal: z
      .object({ turns: n, tokens_in: n, tokens_out: n, cache_read: n, cache_write: n, ms: n })
      .transform((u) => ({
        turns: u.turns,
        tokensIn: u.tokens_in,
        tokensOut: u.tokens_out,
        cacheRead: u.cache_read,
        cacheWrite: u.cache_write,
        seconds: Math.round(u.ms / 1000),
      }))
      .catch({ turns: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, seconds: 0 }),
    activities: list(
      z
        .object({
          key: text,
          skill: text,
          step: text,
          phase: text,
          start: text,
          end: text,
          seconds: n,
          ok: z.boolean().catch(true),
          attempt: n,
          cost: n,
          tokens_in: n,
          tokens_out: n,
          rework: z.boolean().catch(false),
          cause: text,
          model: text,
        })
        .transform(({ tokens_in, tokens_out, ...a }) => ({ ...a, tokensIn: tokens_in, tokensOut: tokens_out })),
    ),
  }),
});

const knowledgeEntry = z.object({
  kind: z.enum(["adr", "rule", "memory"]).catch("rule"),
  id: z.string(),
  title: z.string().catch(""),
  body: z.string().catch(""),
  status: z.string().catch(""),
  path: z.string().catch(""),
  paths: z.string().catch(""),
  source: z.string().catch(""),
  reason: z.string().catch(""),
  date: z.string().catch(""),
  extra: z
    .record(z.string(), z.string())
    .optional()
    .catch(undefined)
    .transform((v) => v ?? {}),
});
const entries = z.array(knowledgeEntry).catch([]);
export const knowledge = z.object({
  adrs: entries,
  rules: entries,
  memories: entries,
  proposals: entries,
  running: z.boolean().catch(false),
  log: z.string().catch(""),
});

const mcpTool = z.object({
  name: z.string(),
  description: z.string().catch(""),
  kind: z.enum(["read", "write"]).catch("write"),
  allowed: z.boolean().catch(false),
});
const mcpServer = z.object({
  name: z.string(),
  scope: z.enum(["project", "local", "user", "plugin"]).catch("project"),
  source: z.string().catch(""),
  transport: z.enum(["stdio", "http", "sse"]).catch("stdio"),
  address: z.string().catch(""),
  editable: z.boolean().catch(false),
  enabled: z.boolean().catch(true),
  status: z.enum(["ok", "needs_login", "missing_key", "error", "untested", "off"]).catch("untested"),
  error: z.string().catch(""),
  checkedAt: z.string().catch(""),
  keys: z
    .array(
      z.object({
        name: z.string().catch(""),
        var: z.string(),
        set: z.boolean().catch(false),
        stored: z.boolean().catch(false),
      }),
    )
    .catch([]),
  tools: z.array(mcpTool).catch([]),
  login: z.boolean().catch(false),
  auth: z
    .object({
      by: z.enum(["orch", "claude"]),
      issuer: z.string().catch(""),
      expiresAt: z.number().catch(0),
      signedInAt: z.number().catch(0),
      renews: z.boolean().catch(false),
    })
    .nullish()
    .catch(null),
});
const mcpLogin = z.object({
  name: z.string(),
  mode: z.enum(["browser", "link"]).catch("browser"),
  state: z.enum(["idle", "starting", "waiting", "checking", "done", "failed", "cancelled"]).catch("idle"),
  link: z.string().catch(""),
  error: z.string().catch(""),
  hint: z.string().catch(""),
  by: z.enum(["", "orch", "claude"]).catch(""),
  redirect: z
    .string()
    .catch("")
    .transform((v) => (v.startsWith("http://127.0.0.1:") ? v : "")),
});
export const mcpList = z.object({
  servers: z.array(mcpServer).catch([]),
  counts: z
    .object({ all: z.number(), you: z.number(), bad: z.number(), ok: z.number(), off: z.number() })
    .catch({ all: 0, you: 0, bad: 0, ok: 0, off: 0 }),
  added: z.string().nullish().catch(null),
  next: z.enum(["login", "ready"]).nullish().catch(null),
  login: mcpLogin.nullish().catch(null),
});
const ICON_DATA = /^data:image\/(png|svg\+xml|webp|jpeg|x-icon);base64,/;
export const mcpPlugins = z.object({
  marketplaces: z
    .array(z.object({ name: z.string(), source: z.string().catch(""), plugins: z.number().catch(0) }))
    .catch([]),
  items: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        marketplace: z.string().catch(""),
        description: z.string().catch(""),
        version: z.string().catch(""),
        author: z.string().catch(""),
        category: z.string().catch(""),
        iconData: z
          .string()
          .catch("")
          .transform((v) => (ICON_DATA.test(v) ? v : "")),
        installed: z.boolean().catch(false),
        scope: z.string().catch(""),
        known: z.boolean().catch(false),
        mcp: z
          .array(z.object({ name: z.string(), address: z.string().catch(""), remote: z.boolean().catch(false) }))
          .catch([]),
        skills: z.array(z.string()).catch([]),
        commands: z.array(z.string()).catch([]),
        agents: z.array(z.string()).catch([]),
        hooks: z.array(z.string()).catch([]),
      }),
    )
    .catch([]),
});
export const mcpIcons = z.object({
  icons: z
    .record(z.string(), z.string())
    .catch({})
    .transform((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => ICON_DATA.test(v)))),
});
export const mcpCatalog = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string().catch(""),
        category: z.enum(["code", "tasks", "docs", "data", "design", "monitoring", "browser", "other"]).catch("other"),
        publisher: z.string().catch(""),
        website: z.string().catch(""),
        icon: z.string().catch(""),
        iconData: z
          .string()
          .catch("")
          .transform((v) => (ICON_DATA.test(v) ? v : "")),
        official: z.boolean().catch(false),
        source: z.enum(["catalog", "registry"]).catch("catalog"),
        version: z.string().catch(""),
        transport: z.enum(["stdio", "http", "sse"]).catch("http"),
        address: z.string().catch(""),
        oauth: z.boolean().catch(false),
        oauthClient: z.boolean().catch(false),
        redirect: z
          .string()
          .catch("")
          .transform((v) => (v.startsWith("http://127.0.0.1:") ? v : "")),
        setupUrl: z
          .string()
          .catch("")
          .transform((v) => (v.startsWith("https://") ? v : "")),
        inputs: z
          .array(
            z.object({
              id: z.string(),
              prompt: z.string().catch(""),
              type: z.enum(["secret", "string"]).catch("secret"),
              required: z.boolean().catch(true),
            }),
          )
          .catch([]),
        vars: z.array(z.string()).catch([]),
        added: z.boolean().catch(false),
        status: z.string().catch(""),
      }),
    )
    .catch([]),
  next: z.string().catch(""),
});

const chatItem = z.record(z.string(), z.unknown()).transform((v) => v as Record<string, unknown>);
const sessionBase = {
  id: z.string(),
  title: text,
  card: text,
  task: text,
  status: z.enum(["open", "closed"]).catch("open"),
  created_at: text,
  created_by: text,
  cost: z.number().catch(0),
  turns: z.number().catch(0),
  running: z.boolean().catch(false),
  commits: list(z.string()),
};
export const sessionSummary = z
  .object(sessionBase)
  .transform(({ created_at, created_by, ...s }) => ({ ...s, createdAt: created_at, createdBy: created_by }));
export const sessionList = list(sessionSummary);
export const sessionView = z
  .object({
    ...sessionBase,
    tokens_in: z.number().catch(0),
    tokens_out: z.number().catch(0),
    commits: list(z.string()),
    chat: list(chatItem),
    live: list(chatItem),
    changed: list(z.string()),
  })
  .transform(({ created_at, created_by, tokens_in, tokens_out, ...s }) => ({
    ...s,
    createdAt: created_at,
    createdBy: created_by,
    tokensIn: tokens_in,
    tokensOut: tokens_out,
  }));

export const worktree = z.object({
  files: list(
    z
      .object({
        path: z.string(),
        status: z.enum(["added", "modified", "deleted"]).catch("modified"),
        before: str,
        after: str,
        ops: list(op),
        added: z.number().catch(0),
        removed: z.number().catch(0),
        code: text,
      })
      .transform((f) => ({
        ...f,
        steps: [] as string[],
        criteria: [] as string[],
        tests: [] as { id: string; status: string }[],
        findings: [] as string[],
        issues: [],
        uncommitted: true,
        inPlan: false,
        commits: [] as string[],
      })),
  ),
  binary: list(z.string()),
});

const gitFile = z.object({ path: z.string(), code: text });
const gitCommit = z.object({
  sha: z.string(),
  short: z.string(),
  subject: text,
  author: text,
  date: text,
  refs: list(z.string()),
});
export const gitStatus = z.object({
  branch: text,
  upstream: text,
  ahead: z.number().catch(0),
  behind: z.number().catch(0),
  head: gitCommit.nullable().catch(null),
  staged: list(gitFile),
  changed: list(gitFile),
  untracked: list(gitFile),
  log: list(gitCommit),
  committed: text.optional(),
});
export const commitFiles = worktree.pick({ files: true });

const sprintState = z.enum(["current", "ended", "closed", "planned"]).catch("planned");
const sprint = z.object({
  id: z.string(),
  name: text,
  start: text,
  end: text,
  workingDays: count,
  day: count,
  state: sprintState,
  cards: list(z.string()),
  goal: text,
  off: list(z.string()),
});
const part = z.enum(["define", "plan", "build", "deliver"]).catch("define");
const sprintProject = z.object({
  id: z.string(),
  name: text,
  cards: count,
});

const sprintCard = z.object({
  id: z.string(),
  title: text,
  type: z.enum(["feature", "bug", "hotfix"]).catch("feature"),
  situation: z.enum(["you", "agent", "ready", "blocked", "done"]).catch("ready"),
  part,
  phase: text,
  projectId: text,
  projectName: text,
  gate: text,
  choice: text,
  openQuestions: count,
  blocked: text,
  blockedDetail: text,
  owner: text,
  ownerName: text,
  initials: text,
  createdAt: text,
  doneAt: text,
  from: text,
  cost: z.number().catch(0),
  tokens: count,
  first: count,
  decided: count,
});
const sprintNumbers = z.object({
  id: z.string(),
  name: text,
  start: text,
  end: text,
  goal: text,
  off: list(z.string()),
  closed_at: text,
  workingDays: count,
  day: count,
  state: sprintState,
  cardIds: list(z.string()),
  cards: count,
  shipped: count,
  waiting: count,
  agents: count,
  carried: count,
  firstTime: count,
  decided: count,
  cycleDays: z.number().nullable().catch(null),
  cost: z.number().catch(0),
  tokens: count,
  parts: z
    .object({ define: count, plan: count, build: count, deliver: count })
    .catch({ define: 0, plan: 0, build: 0, deliver: 0 }),
  burndown: z
    .array(z.object({ day: z.string(), ideal: z.number().catch(0), open: z.number().nullable().catch(null) }))
    .optional()
    .catch(undefined),
  developers: z
    .array(
      z.object({
        user: text,
        name: text,
        initials: text,
        cards: count,
        shipped: count,
        cost: z.number().catch(0),
        decisions: count,
      }),
    )
    .optional()
    .catch(undefined),
  items: z.array(sprintCard).optional().catch(undefined),
  projects: z.array(sprintProject).optional().catch(undefined),
});
export const sprintReport = z.object({
  today: text,
  current: str,
  next: z.object({ id: text, start: text, days: count }).catch({ id: "", start: "", days: 10 }),
  sprints: list(sprintNumbers),
  sprint: sprintNumbers.optional(),
});
export const sprints = z.object({
  current: str,
  next: z.object({ id: text, start: text, days: count }).catch({ id: "", start: "", days: 10 }),
  sprints: list(sprint),
});

export const trackerSearchItem = z.object({
  id: z.string(),
  key: z.string(),
  title: z.string(),
  type: z.enum(["feature", "bug", "hotfix"]).catch("feature"),
});
export const trackerSearch = z.object({
  tracker: z.string(),
  items: list(trackerSearchItem),
});

const stepStat = z.object({ runs: count, cost: z.number().catch(0), first: count, decided: count });
const MODEL_NAMES = ["haiku", "sonnet", "opus", "fable"] as const;
type ModelName = (typeof MODEL_NAMES)[number];

export const modelSettings = z.object({
  team: z
    .object({ mode: z.enum(["auto", "fixed", "custom"]).catch("auto"), fixed: text })
    .catch({ mode: "auto", fixed: "" }),
  mine: z
    .object({ mode: z.enum(["auto", "fixed", "custom"]).catch("auto"), fixed: text, changes: count })
    .catch({ mode: "auto", fixed: "", changes: 0 }),
  steps: list(
    z.object({
      skill: z.string(),
      part: z.enum(["Refine", "Plan", "Build", "Ship", "Learn"]).catch("Ship"),
      auto: text,
      team: text,
      teamEffective: text,
      mine: text,
      effective: text,
      rule: text,
      stats: z.record(z.string(), stepStat).catch({}),
    }),
  ),
  // a newer orch may know models this studio doesn't: they are left out instead of breaking the screen
  catalog: list(z.object({ name: z.string(), label: z.string(), cost: count, for: text })).transform((all) =>
    all.filter((m): m is typeof m & { name: ModelName } => (MODEL_NAMES as readonly string[]).includes(m.name)),
  ),
  available: z
    .object({
      checked_at: z.string().optional(),
      models: z.record(z.string(), z.object({ ok: z.boolean().catch(false), error: text })).optional(),
    })
    .catch({}),
});

const healthCheck = z.object({
  key: z.string(),
  name: text,
  ok: z.boolean(),
  required: z.boolean().catch(true),
  detail: text,
  fix: text,
  how: z.enum(["auto", "partial", "manual", ""]).catch("manual"),
  fixed: text,
  scope: z.enum(["machine", "repo"]).catch("repo"),
});

export const health = z.object({
  ok: z.boolean(),
  reasons: list(z.enum(["never", "stale", "pending"])),
  pending: list(healthCheck),
  warnings: list(healthCheck),
  checks: list(healthCheck),
  checked: text,
  version: text,
  sprint: z
    .object({ id: text, name: text, start: text, end: text, days: count })
    .catch({ id: "", name: "", start: "", end: "", days: 0 }),
});

export const profile = z.object({
  user: text,
  name: text,
  email: text,
  login: text,
  host: text,
  client: text,
  since: text,
  fromGit: z.boolean().catch(false),
  avatar: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,/)
    .nullable()
    .catch(null),
});

export const projectSummary = z.object({
  today: text,
  days: list(z.string()),
  cards: count,
  open: count,
  waiting: count,
  agents: count,
  blocked: count,
  openByDay: list(z.number()),
  costByDay: list(z.number()),
  cost: count,
  costBefore: count,
  developers: list(z.object({ user: text, name: text, initials: text })),
  sprint: z.object({ id: text, day: count, workingDays: count }).nullable().catch(null),
  stack: text,
  findingsOpen: count,
  lastActivityAt: text,
  live: z
    .object({ card: z.string(), text: text })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  doctorPending: count,
  contextNeeded: z.boolean().catch(false),
});

export const attentionItem = z.object({
  pid: z.string(),
  projectName: text,
  card: text,
  title: text,
  type: text,
  phase: text,
  kind: z.enum(["decision", "failure", "wait", "workflow", "project", "doctor"]),
  ask: text,
  since: text,
  ageSeconds: z
    .number()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  href: z.string(),
});

export const attentionResponse = z.object({
  projects: z.array(z.object({ pid: z.string(), projectName: text, count: count })),
  items: z.array(attentionItem),
  total: count,
});

export const commandPaletteItem = z.object({
  id: z.string(),
  group: text,
  label: text,
  hint: text,
  icon: text,
  href: text,
  tone: z
    .enum(["you", "agent", "neutral"])
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  pid: text,
});

export const commandPaletteResponse = z.object({
  items: z.array(commandPaletteItem),
});

export const notificationItem = z.object({
  id: z.string(),
  pid: text,
  projectName: text,
  card: text,
  title: text,
  text: text,
  kind: z.enum(["you", "bad", "ok"]),
  type: text,
  since: text,
  ageSeconds: z
    .number()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  day: text,
  groupKey: z.string().nullable(),
  unread: z.boolean(),
  href: z.string(),
});

export const notificationsResponse = z.object({
  items: z.array(notificationItem),
  filter: z.enum(["all", "unread", "needsYou"]),
  group: z.enum(["none", "date", "project"]),
  groups: z.array(z.object({ key: z.string(), label: z.string().nullable(), total: count })),
  total: count,
  counts: z.object({ all: count, unread: count, needsYou: count }),
  actionError: z.boolean(),
  nextCursor: z.string().nullable(),
  unread: count,
  actionUnread: count,
});

export const terminal = z.object({
  id: z.string(),
  project: text,
  cwd: text,
  title: text,
  kind: text,
  card: text,
  started: count,
  running: z.boolean().catch(true),
  exit: z.number().nullable().catch(null),
});
export const terminals = z.object({ available: z.boolean().catch(true), terminals: list(terminal) });
export const terminalRead = z.object({ data: text, next: count, running: z.boolean().catch(true) });
export const journalRow = z.object({
  id: text,
  ts: text,
  who: text,
  name: text,
  command: text,
  where: text,
  terminal: text,
  card: text,
  cardTitle: text,
  result: text,
  seconds: z.number().nullable().catch(null),
  origin: text,
  cost: z.number().nullable().optional().catch(null),
  project: text,
  projectName: text,
  detail: z.record(z.string(), z.unknown()).catch({}),
});
export const journal = z.object({
  rows: list(journalRow),
  total: count,
  offset: count,
  limit: count,
  nextOffset: z.number().nullable().catch(null),
});
export const journalOptions = z.object({
  projects: list(z.object({ id: text, name: text, count })),
  cards: list(z.object({ key: text, project: text, projectName: text, card: text, title: text, count })),
});

const liveItem = z.record(z.string(), z.unknown()).transform((v) => v as Record<string, unknown>);

export const liveFeed = z.object({
  running: z.boolean().catch(false),
  items: list(liveItem),
});

const ragSourceSummary = z.object({
  id: z.string(),
  kind: z.string().catch("internal"),
  name: z.string().catch(""),
  enabled: z.boolean().catch(true),
  path: z.string().catch(""),
  files: z.number().catch(0),
  chunks: z.number().catch(0),
  lastRun: z.record(z.string(), z.unknown()).catch({}),
});
const ragCheck = z.object({
  key: z.string(),
  name: z.string(),
  ok: z.boolean(),
  detail: z.string().catch(""),
  fix: z.string().catch(""),
  required: z.boolean().catch(false),
  nameKey: z.string().catch(""),
  detailKey: z.string().catch(""),
  detailParams: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).catch({}),
});
const ragDoctor = z.object({
  ok: z.boolean().catch(true),
  checks: z.array(ragCheck).catch([]),
  pending: z.number().catch(0),
});
export const ragStatus = z.object({
  enabled: z.boolean().catch(false),
  searchMode: z.enum(["local", "hybrid"]).catch("local"),
  embeddingsProvider: z.string().catch(""),
  rerankerEnabled: z.boolean().catch(false),
  files: z.number().catch(0),
  chunks: z.number().catch(0),
  indexBytes: z.number().catch(0),
  updatedAt: z.string().catch(""),
  sources: z.array(ragSourceSummary).catch([]),
  openGaps: z.number().catch(0),
  lastRun: z.record(z.string(), z.unknown()).catch({}),
  doctor: ragDoctor.nullable().catch(null),
  indexedPaths: z.array(z.string()).catch([]),
});
export const ragSearch = z.object({
  query: z.string(),
  hits: z
    .array(
      z.object({
        text: z.string(),
        score: z.number(),
        source_id: z.string(),
        path: z.string(),
        line_start: z.number(),
        line_end: z.number(),
        title: z.string().catch(""),
        kind: z.string().catch(""),
        chunk_id: z.string().catch(""),
      }),
    )
    .catch([]),
});
export const ragGaps = z.object({
  gaps: z
    .array(
      z.object({
        id: z.string(),
        query: z.string(),
        reason: z.string().catch(""),
        status: z.string(),
        created_at: z.string(),
        resolved_at: z.string().catch(""),
        note: z.string().catch(""),
      }),
    )
    .catch([]),
});

const ragExposeConfig = z.object({
  enabled: z.boolean().catch(false),
  transport: z.enum(["stdio", "http"]).catch("stdio"),
  host: z.string().catch("127.0.0.1"),
  port: z.number().catch(8765),
  tokenEnv: z.string().catch(""),
});

export const ragExpose = z.object({
  internalRagEnabled: z.boolean().catch(true),
  expose: ragExposeConfig,
  tokenEnv: z.string().catch(""),
  tokenStored: z.boolean().catch(false),
  tokenSet: z.boolean().catch(false),
  snippets: z.object({
    claudeDesktopStdio: z.record(z.string(), z.unknown()).catch({}),
    claudeDesktopHttp: z.record(z.string(), z.unknown()).catch({}),
    claudeCodeStdio: z.record(z.string(), z.unknown()).catch({}),
    claudeCodeHttp: z.record(z.string(), z.unknown()).catch({}),
  }),
  doctorCheck: ragCheck.nullable().catch(null),
  rotatedToken: z.string().catch(""),
});

export const ragScaffold = z.object({
  target: z.string(),
  targetPath: z.string(),
  deliverablePath: z.string().catch(""),
  project: z.record(z.string(), z.unknown()).nullable().catch(null),
  files: z.array(z.string()).catch([]),
  lang: z.string(),
  engine: z.string(),
  embeddings: z.string(),
  exposeMcp: z.boolean().catch(true),
  reranker: z.boolean().catch(false),
  sources: z.array(z.string()).catch([]),
  snippets: z.object({
    claudeDesktopStdio: z.record(z.string(), z.unknown()).catch({}),
    claudeDesktopHttp: z.record(z.string(), z.unknown()).catch({}),
    claudeCodeStdio: z.record(z.string(), z.unknown()).catch({}),
    claudeCodeHttp: z.record(z.string(), z.unknown()).catch({}),
  }),
  doctor: ragDoctor,
  cardId: z.string().nullable().catch(null),
});

export const anything = z.unknown();

export const sessionInfo = z
  .object({
    version: z.string(),
    port: z.number().int(),
    editor: z.string().optional().default(""),
    webUi: z
      .object({
        ok: z.boolean(),
        fix: z.string(),
      })
      .optional(),
  })
  .passthrough();
