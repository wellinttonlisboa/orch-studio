// Use cases of Orch Studio. Mutações e SSE; leituras HTTP ficam no TanStack Query.
import type { QueryClient } from "@tanstack/react-query";
import { TerminalHub } from "./terminals.ts";
import type { CardSummary } from "../domain/card.ts";
import type { Project, ProjectSummary } from "../domain/project.ts";
import type { KnowledgeAction } from "../domain/knowledge.ts";
import type { McpAction, McpAddInput, McpLogin } from "../domain/mcp.ts";
import {
  ApiError,
  type CardAction,
  type Deploy,
  type LiveEvents,
  type LiveItem,
  type NewCard,
  type StudioApi,
} from "./ports.ts";
import { Store } from "./store.ts";
import type { Health } from "../domain/health.ts";
import type { Profile } from "../domain/profile.ts";
import { queryKeys } from "../infrastructure/query/keys.ts";
import { resolveApiError } from "../ui/i18n/resolve-api-message.ts";
import {
  boardQueryOptions,
  cardQueryOptions,
  healthQueryOptions,
  knowledgeQueryOptions,
  ragQueryOptions,
  liveQueryOptions,
  profileQueryOptions,
  projectsQueryOptions,
  sessionQueryOptions,
  summaryQueryOptions,
} from "../infrastructure/query/options.ts";

export interface Toast {
  id: number;
  tone: "ok" | "error" | "info";
  text: string;
  vars?: Record<string, string | number>;
  detail?: string[];
}

export interface StudioState {
  live: Record<string, LiveItem[]>; // agent output per card, newest last
  connected: boolean;
  busy: string | null; // the action in flight, to disable its button
  toasts: Toast[];
  locked: number; // when the server last refused an action for pending items (423)
}

const MAX_LIVE = 800;

export class Studio {
  readonly store = new Store<StudioState>({
    live: {},
    connected: false,
    busy: null,
    toasts: [],
    locked: 0,
  });
  private toastId = 0;
  private refreshTimers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly terminals: TerminalHub;
  constructor(
    readonly api: StudioApi,
    private readonly events: LiveEvents,
    private readonly queryClient: QueryClient,
  ) {
    this.terminals = new TerminalHub(api);
  }

  // ------------------------------------------------------------------------------------------- projects
  async loadSession(): Promise<void> {
    try {
      await this.queryClient.fetchQuery(sessionQueryOptions(this.api));
    } catch {
      /* shown as unknown */
    }
  }

  async loadProjects(): Promise<void> {
    await this.queryClient.fetchQuery({ ...projectsQueryOptions(this.api), staleTime: 0 });
  }

  async openProject(path: string): Promise<Project | null> {
    return this.attempt("open", async () => {
      const project = await this.api.openProject(path);
      await this.loadProjects();
      return project;
    });
  }

  async prepareProject(pid: string): Promise<boolean> {
    return !!(await this.attempt("prepare", async () => {
      const status = await this.api.prepareProject(pid);
      await this.loadProjects();
      this.toast(
        "ok",
        status.running ? "ui.project.prepared.claude.is.reading.the" : "ui.project.prepared",
      );
      return true;
    }));
  }

  async forgetProject(pid: string): Promise<void> {
    await this.api.forgetProject(pid);
    await this.loadProjects();
  }

  async locateProject(pid: string) {
    return this.api.locateProject(pid);
  }

  async relocateProject(pid: string, path: string): Promise<Project | null> {
    return this.attempt("relocate", async () => {
      const updated = await this.api.relocateProject(pid, path);
      await this.loadProjects();
      this.toast("ok", "ui.project.relocated");
      return updated;
    });
  }

  async openInEditor(pid: string, path?: string, line?: number): Promise<void> {
    await this.attempt("editor", async () => {
      const editor = await this.api.openInEditor(pid, path, line);
      this.toast("info", "ui.opened.in", undefined, { editor });
    });
  }

  // ------------------------------------------------------------------------------------------- board and cards
  async loadBoard(pid: string): Promise<void> {
    try {
      await this.queryClient.fetchQuery(boardQueryOptions(this.api, pid));
    } catch (error) {
      this.fail(error);
    }
  }

  async loadCard(pid: string, card: string): Promise<void> {
    try {
      await this.queryClient.fetchQuery(cardQueryOptions(this.api, pid, card));
    } catch (error) {
      this.fail(error);
    }
  }

  /** The agent's current activity from its start, for a screen that opens mid-run; live items continue it. */
  async loadLive(pid: string, card: string): Promise<void> {
    try {
      const { items } = await this.queryClient.fetchQuery(liveQueryOptions(this.api, pid, card));
      this.store.set((s) => ({ live: { ...s.live, [card]: items.slice(-MAX_LIVE) as LiveItem[] } }));
    } catch {
      /* the stream still brings what comes next */
    }
  }

  /** Board and card stay current: every journal line the server pushes schedules one refresh. */
  watch(pid: string, card: string | null): () => void {
    return this.events.subscribe(
      pid,
      card,
      (item) => {
        if (item.kind === "agent") {
          this.store.set((s) => ({
            live: { ...s.live, [item.card]: [...(s.live[item.card] ?? []), item].slice(-MAX_LIVE) },
          }));
          if (item.event !== "result" && item.event !== "start") return;
        }
        this.scheduleRefresh(pid, card ?? null, item.card);
      },
      (connected) => this.store.set({ connected }),
    );
  }

  private scheduleRefresh(pid: string, watching: string | null, changed: string): void {
    const key = watching ?? "board";
    clearTimeout(this.refreshTimers.get(key));
    this.refreshTimers.set(
      key,
      setTimeout(() => {
        if (watching) void this.queryClient.invalidateQueries({ queryKey: queryKeys.card(pid, watching) });
        else void this.queryClient.invalidateQueries({ queryKey: queryKeys.board(pid) });
        void changed;
      }, 400),
    );
  }

  async createCard(pid: string, card: NewCard): Promise<CardSummary | null> {
    return this.attempt("create", async () => {
      const created = await this.api.createCard(pid, card);
      await this.loadBoard(pid);
      this.toast(
        "ok",
        card.start ? "ui.created.refinement.started" : "ui.card.created",
        undefined,
        { id: card.id },
      );
      return created;
    });
  }

  // ------------------------------------------------------------------------------------------- decisions
  /** Every decision goes through here; with `andRun` the agents continue right after it. */
  async act(
    pid: string,
    card: string,
    action: CardAction,
    body: Record<string, unknown> = {},
    andRun = false,
    message?: string,
    vars?: Record<string, string | number>,
  ): Promise<boolean> {
    const ok = await this.attempt(action, async () => {
      await this.api.act(pid, card, action, body);
      if (andRun) await this.api.act(pid, card, "run");
      if (message) this.toast("ok", message, undefined, vars);
      return true;
    });
    await this.loadCard(pid, card);
    return ok ?? false;
  }

  answer(pid: string, card: string, question: string, artifact: string, text: string) {
    return this.act(pid, card, "answer", { question, artifact, text });
  }

  /** The developer commits what the build left for a task (or a fix round); the agents go on if asked. */
  commit(pid: string, card: string, message: string, andRun: boolean) {
    return this.act(
      pid,
      card,
      "commit",
      { message },
      andRun,
      andRun ? "ui.committed.the.agents.go.on" : "ui.committed",
    );
  }

  approve(pid: string, card: string, targets: string[], andRun: boolean) {
    return this.act(
      pid,
      card,
      "approve",
      { targets },
      andRun,
      andRun ? "ui.approved.agents.carry.on" : "ui.approved",
    );
  }

  reject(pid: string, card: string, target: string, reason: string, andRun: boolean) {
    return this.act(pid, card, "reject", { target, reason }, andRun, "ui.returned.with.your.reason");
  }

  reassignOwner(pid: string, card: string, email: string, reason = "") {
    return this.act(pid, card, "reassign-owner", { email, reason }, false, "ui.card.owner.updated");
  }

  verdict(pid: string, card: string, verdict: string, reason: string) {
    return this.act(pid, card, "verdict", { verdict, reason }).then(async (ok) =>
      ok ? this.approve(pid, card, ["signoff"], true) : false,
    );
  }

  decideFinding(pid: string, card: string, finding: string, decision: "fix" | "accept", reason: string) {
    return this.act(
      pid,
      card,
      decision,
      { findings: [finding], reason },
      decision === "fix",
      decision === "fix" ? "ui.finding.sent.to.build" : "ui.finding.accepted.without.a.fix",
      { finding },
    );
  }

  deploy(pid: string, card: string, deploy: Deploy) {
    return this.act(
      pid,
      card,
      "deploy",
      { ...deploy },
      deploy.env === "production",
      deploy.env === "homolog" ? "ui.deployed.to.staging" : "ui.deployed.to.production",
      { version: deploy.version },
    );
  }

  validate(pid: string, card: string, items: string[], ok: boolean, evidence: string, note: string) {
    return this.act(
      pid,
      card,
      "validate",
      { items, ok, evidence, note },
      false,
      ok ? "ui.item.validated.items.validated" : "ui.failure.recorded",
      { n: items.length },
    );
  }

  /** Starts the agents; the model of each step follows Settings › Models. */
  run(pid: string, card: string) {
    return this.act(pid, card, "run", {}, false, "ui.agents.started");
  }

  async changeModels(pid: string | null, change: Record<string, unknown>) {
    return this.attempt("models", async () => {
      return await this.api.changeModels(pid, change);
    });
  }

  async checkModels(pid: string | null) {
    return this.attempt("models-check", async () => {
      const view = await this.api.checkModels(pid);
      this.toast("ok", "ui.models.tested");
      return view;
    });
  }

  cancel(pid: string, card: string) {
    return this.act(pid, card, "cancel", {}, false, "ui.agents.stopped");
  }

  /** After a block (failures, a limit), a developer looked: the failure count resets and the agents start again. */
  retry(pid: string, card: string) {
    return this.act(pid, card, "retry", {}, false, "ui.the.agents.started.again");
  }

  /** Takes an answer back so the question can be answered again. */
  reopen(pid: string, card: string, question: string, artifact: string) {
    return this.act(pid, card, "reopen", { question, artifact }, false, "ui.question.reopened", { id: question });
  }

  // ------------------------------------------------------------------------------------------- feedback
  toast(tone: Toast["tone"], text: string, detail?: string[], vars?: Record<string, string | number>): void {
    const id = ++this.toastId;
    this.store.set((s) => ({ toasts: [...s.toasts, { id, tone, text, vars, detail }] }));
    setTimeout(() => this.dismiss(id), tone === "error" ? 9000 : 4000);
  }

  // ------------------------------------------------------------------------------------------- knowledge
  async loadKnowledge(pid: string): Promise<void> {
    try {
      await this.queryClient.fetchQuery(knowledgeQueryOptions(this.api, pid));
    } catch (error) {
      this.fail(error);
    }
  }

  async knowledgeAct(
    pid: string,
    action: KnowledgeAction,
    body: Record<string, unknown> = {},
    message?: string,
    vars?: Record<string, string | number>,
  ): Promise<boolean> {
    const done = await this.attempt(`knowledge:${action}`, async () => {
      const knowledge = await this.api.knowledgeAction(pid, action, body);
      this.queryClient.setQueryData(queryKeys.knowledge(pid), knowledge);
      if (message) this.toast("ok", message, undefined, vars);
      return true;
    });
    return !!done;
  }

  async loadRag(pid: string): Promise<void> {
    try {
      await this.queryClient.fetchQuery(ragQueryOptions(this.api, pid));
    } catch (error) {
      this.fail(error);
    }
  }

  async ragIndex(pid: string): Promise<boolean> {
    return !!(await this.attempt("rag:index", async () => {
      const rag = await this.api.ragIndex(pid);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.reindexed");
      return true;
    }));
  }

  async ragSync(pid: string): Promise<boolean> {
    return !!(await this.attempt("rag:sync", async () => {
      const rag = await this.api.ragSync(pid);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.synced");
      return true;
    }));
  }

  ragSearch(pid: string, q: string) {
    return this.attempt("rag:search", () => this.api.ragSearch(pid, q.trim(), 12));
  }

  async ragAddSource(pid: string, body: Record<string, unknown>): Promise<boolean> {
    return !!(await this.attempt("rag:source", async () => {
      const rag = await this.api.ragAddSource(pid, body);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.source_added");
      return true;
    }));
  }

  async ragUploadDocument(pid: string, body: Record<string, unknown>): Promise<boolean> {
    return !!(await this.attempt("rag:upload", async () => {
      const rag = await this.api.ragUploadDocument(pid, body);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.uploaded");
      return true;
    }));
  }

  ragExpose(pid: string) {
    return this.attempt("rag:expose", () => this.api.ragExpose(pid));
  }

  ragExposeUpdate(pid: string, body: Record<string, unknown>) {
    return this.attempt("rag:expose", () => this.api.ragExposeUpdate(pid, body));
  }

  async ragResolveGap(pid: string, id: string): Promise<boolean> {
    return !!(await this.attempt("rag:gap", async () => {
      await this.api.ragGapAction(pid, { id, status: "resolved" });
      return true;
    }));
  }

  ragScaffold(pid: string, body: Record<string, unknown>) {
    return this.attempt("rag:scaffold", () => this.api.ragScaffold(pid, body));
  }

  ragScaffoldGlobal(body: Record<string, unknown>) {
    return this.attempt("rag:scaffold", async () => {
      const result = await this.api.ragScaffoldGlobal(body);
      if (result.project) {
        await this.loadProjects();
      }
      return result;
    });
  }

  async ragEnable(pid: string): Promise<boolean> {
    return !!(await this.attempt("rag:enable", async () => {
      const rag = await this.api.ragEnable(pid);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.enabled");
      return true;
    }));
  }

  async ragDisable(pid: string): Promise<boolean> {
    return !!(await this.attempt("rag:disable", async () => {
      const rag = await this.api.ragDisable(pid);
      this.queryClient.setQueryData(queryKeys.rag(pid), rag);
      this.toast("ok", "rag.toast.disabled");
      return true;
    }));
  }

  // ------------------------------------------------------------------------------------------- MCP
  /** Adds a server and tests it. Returns its name and what comes next (a sign-in, or ready); null when it failed. */
  async mcpAdd(pid: string | null, input: McpAddInput): Promise<{ name: string; next: "login" | "ready" } | null> {
    const done = await this.attempt("mcp:add", async () => {
      const list = await this.api.mcpAdd(pid, input);
      this.queryClient.setQueryData(queryKeys.mcp(pid), list);
      void this.queryClient.invalidateQueries({ queryKey: queryKeys.mcpCatalog(pid) });
      const name = list.added || input.name;
      const next = list.next === "login" ? "login" : "ready";
      this.toast("ok", next === "login" ? "ui.mcp.added.login" : "ui.mcp.added", undefined, { name });
      return { name, next } as const;
    });
    return done ?? null;
  }

  /** Installs a plugin or adds a marketplace through Claude Code; returns what comes next, null when it failed. */
  async mcpPlugin(
    pid: string | null,
    action: "install" | "uninstall" | "marketplace",
    body: Record<string, unknown>,
  ): Promise<{ name: string | null; next: "login" | "ready" } | null> {
    const done = await this.attempt(`mcp:plugin:${action}`, async () => {
      const list = await this.api.mcpPluginAction(pid, action, body);
      this.queryClient.setQueryData(queryKeys.mcp(pid), list);
      void this.queryClient.invalidateQueries({ queryKey: [...queryKeys.mcpCatalog(pid), "plugins"] });
      const label =
        action === "install"
          ? "ui.mcp.plugin.installed"
          : action === "uninstall"
            ? "ui.mcp.plugin.removed"
            : "ui.mcp.market.added";
      this.toast("ok", label, undefined, { name: String(body.plugin ?? body.source ?? "") });
      return { name: list.added ?? null, next: list.next === "login" ? "login" : "ready" } as const;
    });
    return done ?? null;
  }

  /** A sign-in through Claude Code: start it, finish it from another computer, cancel it or read its state. */
  async mcpLogin(
    pid: string | null,
    name: string,
    step: "" | "paste" | "cancel" | "state",
    body: Record<string, unknown> = {},
  ): Promise<McpLogin | null> {
    try {
      const list = await this.api.mcpLogin(pid, name, step, body);
      this.queryClient.setQueryData(queryKeys.mcp(pid), list);
      return list.login ?? null;
    } catch (error) {
      this.toast("error", error instanceof Error ? error.message : String(error));
      return null;
    }
  }

  async mcpAct(
    pid: string | null,
    name: string,
    action: McpAction,
    body: Record<string, unknown> = {},
    message?: string,
  ): Promise<boolean> {
    const done = await this.attempt(`mcp:${action}:${name}`, async () => {
      const list = await this.api.mcpAction(pid, name, action, body);
      this.queryClient.setQueryData(queryKeys.mcp(pid), list);
      if (action === "remove") void this.queryClient.invalidateQueries({ queryKey: queryKeys.mcpCatalog(pid) });
      if (message) this.toast("ok", message, undefined, { name });
      return true;
    });
    return !!done;
  }

  /** A decision of a card becomes an ADR of the project. */
  async promote(pid: string, card: string, decision: string): Promise<void> {
    if (await this.knowledgeAct(pid, "promote", { card, decision }, "{id} virou ADR do projeto", { id: decision })) {
      await this.loadCard(pid, card);
    }
  }

  dismiss(id: number): void {
    this.store.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  }

  // ------------------------------------------------------------------------------------------- health and profile
  async loadSummary(pid: string): Promise<ProjectSummary | null> {
    try {
      return await this.queryClient.fetchQuery(summaryQueryOptions(this.api, pid));
    } catch {
      return null;
    }
  }

  async loadHealth(pid: string): Promise<Health | null> {
    try {
      return await this.queryClient.fetchQuery(healthQueryOptions(this.api, pid));
    } catch {
      return null;
    }
  }

  /** Runs orch doctor (fix: also what it can solve; only: just these items; accept: suggestions the developer took). */
  async checkHealth(pid: string, fix = false, only?: string[], accept?: string[]): Promise<Health | null> {
    return this.attempt(fix ? `health-fix:${(only ?? []).join(",")}` : "health-check", async () => {
      const health = await this.api.checkHealth(pid, { fix, only, accept });
      this.queryClient.setQueryData(queryKeys.health(pid), health);
      if (health.ok) this.toast("ok", "ui.nothing.pending.orch.runs.again");
      return health;
    });
  }

  async loadProfile(pid: string | null): Promise<Profile | null> {
    try {
      return await this.queryClient.fetchQuery(profileQueryOptions(this.api, pid));
    } catch {
      return null;
    }
  }

  async saveProfile(body: Record<string, unknown>): Promise<Profile | null> {
    return this.attempt("profile", async () => {
      const profile = await this.api.changeProfile(body);
      this.queryClient.setQueryData(queryKeys.profile(null), profile);
      this.toast("ok", "ui.profile.saved");
      return profile;
    });
  }

  private fail(error: unknown): void {
    if (error instanceof ApiError && error.status === 423) {
      this.store.set({ locked: Date.now() }); // the app reloads the pending items and shows them
      return;
    }
    if (error instanceof ApiError) this.toast("error", resolveApiError(error), error.detail);
    else this.toast("error", resolveApiError(error));
  }

  private async attempt<T>(busy: string, work: () => Promise<T>): Promise<T | null> {
    this.store.set({ busy });
    try {
      return await work();
    } catch (error) {
      this.fail(error);
      return null;
    } finally {
      this.store.set({ busy: null });
    }
  }
}
