// orch serve over HTTP (JSON) and server-sent events. The token comes from the link printed in the terminal.
import type { SprintForm } from "../application/ports.ts";
import type { z } from "zod";
import {
  ApiError,
  type CardAction,
  type LiveEvents,
  type LiveItem,
  type NewCard,
  type StudioApi,
} from "../application/ports.ts";
import * as schema from "./schemas.ts";
import {
  devicesListSchema,
  devicesRevokeSchema,
  pairingClaimSchema,
  pairingStartSchema,
} from "./device-pairing-schemas.ts";
import { okPushSchema, pushPreferencesSchema, vapidPublicSchema } from "./push-schemas.ts";
import type { KnowledgeAction } from "../domain/knowledge.ts";
import type { McpAction, McpAddInput } from "../domain/mcp.ts";
import { journalOptionsSearch, journalSearch, type JournalQuery } from "../domain/terminal.ts";
import type { NotificationFilter, NotificationGroup } from "../domain/notifications.ts";
import type { CardListParams } from "../domain/kanban.ts";

const DEVICE_PAIRED_KEY = "orch-device-paired";

export function markDevicePaired(): void {
  localStorage.setItem(DEVICE_PAIRED_KEY, "1");
}

export function clearDevicePaired(): void {
  localStorage.removeItem(DEVICE_PAIRED_KEY);
}

export function hadDeviceSession(): boolean {
  return localStorage.getItem(DEVICE_PAIRED_KEY) === "1";
}

const TOKEN_KEY = "orch-studio-token";

// biome-ignore lint/complexity/noStaticOnlyClass: browser token persistence with a stable import path
export class TokenStore {
  /** Reads #token=... once, keeps it for this browser and cleans the address bar. */
  static take(): string | null {
    const match = /(?:^#|&)token=([^&]+)/.exec(window.location.hash);
    if (match?.[1]) {
      localStorage.setItem(TOKEN_KEY, decodeURIComponent(match[1]));
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    return localStorage.getItem(TOKEN_KEY);
  }

  static forget(): void {
    localStorage.removeItem(TOKEN_KEY);
  }

  static has(): boolean {
    return !!localStorage.getItem(TOKEN_KEY);
  }
}

export type HttpAuthMode = "studio" | "device";

export class HttpStudioApi implements StudioApi {
  /** `language` tells the server which language the developer reads, so a run started from here narrates in it. */
  constructor(
    private readonly token: string | null,
    private readonly base = "",
    private readonly language: () => string = () => "",
    private readonly auth: HttpAuthMode = token ? "studio" : "device",
  ) {}

  /** Remote phones: cookie session without a studio token. */
  static async probeSession(language: () => string, token?: string | null): Promise<"ok" | "forbidden" | "error"> {
    const headers: Record<string, string> = { "X-Orch-Lang": language() };
    if (token) headers["X-Orch-Token"] = token;
    try {
      const response = await fetch("/api/session", { headers, credentials: "include" });
      if (response.ok) return "ok";
      if (response.status === 403) return "forbidden";
      return "error";
    } catch {
      return "error";
    }
  }

  private async request<T extends z.ZodTypeAny>(
    method: string,
    path: string,
    parse: T | null,
    body?: unknown,
  ): Promise<z.output<T>> {
    const headers: Record<string, string> = {
      "X-Orch-Lang": this.language(),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    };
    if (this.auth === "studio" && this.token) headers["X-Orch-Token"] = this.token;
    const response = await fetch(this.base + path, {
      method,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (data ?? {}) as {
        error?: string | { code: string; params?: Record<string, string | number> };
        detail?: string[];
      };
      if (response.status === 403 && this.token) TokenStore.forget();
      let code: string | undefined;
      let params: Record<string, string | number> = {};
      let message = `HTTP ${response.status}`;
      const raw = error.error;
      if (typeof raw === "object" && raw?.code) {
        code = raw.code;
        params = raw.params ?? {};
        message = code;
      } else if (typeof raw === "string" && raw) {
        message = raw;
      }
      throw new ApiError(message, error.detail ?? [], response.status, data, code, params);
    }
    return parse ? parse.parse(data) : (data as z.output<T>);
  }

  private p(pid: string) {
    return `/api/projects/${encodeURIComponent(pid)}`;
  }

  pairingStart(body: { publicHost?: string } = {}) {
    return this.request("POST", "/api/pairing/start", pairingStartSchema, body);
  }

  pairingClaim(body: { pairingId: string; code: string; label?: string }) {
    return this.request("POST", "/api/pairing/claim", pairingClaimSchema, body);
  }

  devices() {
    return this.request("GET", "/api/devices", devicesListSchema);
  }

  devicesRevoke(deviceId: string) {
    return this.request("POST", "/api/devices/revoke", devicesRevokeSchema, { deviceId });
  }

  devicesSignOut() {
    return this.request("POST", "/api/devices/sign-out", devicesRevokeSchema, {});
  }

  pushVapidPublic() {
    return this.request("GET", "/api/push/vapid-public", vapidPublicSchema);
  }

  pushSubscribe(body: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    return this.request("POST", "/api/push/subscribe", okPushSchema, body);
  }

  pushUnsubscribe(body: { endpoint: string }) {
    return this.request("POST", "/api/push/unsubscribe", okPushSchema, body);
  }

  pushPreferences() {
    return this.request("GET", "/api/push/preferences", pushPreferencesSchema);
  }

  pushPreferencesUpdate(
    body: Partial<{ enabled: boolean; notifyYou: boolean; notifyBad: boolean; notifyOk: boolean }>,
  ) {
    return this.request("POST", "/api/push/preferences", pushPreferencesSchema, body);
  }

  projects() {
    return this.request("GET", "/api/projects", schema.project.array());
  }
  attention() {
    return this.request("GET", "/api/attention", schema.attentionResponse);
  }
  commandPaletteSearch(q: string, pid: string | null) {
    const params = new URLSearchParams({ q });
    if (pid) params.set("pid", pid);
    return this.request("GET", `/api/command-palette?${params}`, schema.commandPaletteResponse);
  }
  notifications(params: {
    filter: NotificationFilter;
    group: NotificationGroup;
    cursor?: string | null;
    limit?: number;
  }) {
    const query = new URLSearchParams({ filter: params.filter, group: params.group });
    if (params.cursor) query.set("cursor", params.cursor);
    if (params.limit) query.set("limit", String(params.limit));
    return this.request("GET", "/api/notifications?" + query, schema.notificationsResponse);
  }
  markNotificationsRead(body: { id?: string; all?: boolean }) {
    return this.request("POST", "/api/notifications/read", schema.notificationsResponse, body);
  }
  session() {
    return this.request("GET", "/api/session", schema.sessionInfo);
  }
  openProject(path: string) {
    return this.request("POST", "/api/projects", schema.project, { path });
  }
  async forgetProject(pid: string) {
    await this.request("POST", `${this.p(pid)}/forget`, null, {});
  }
  locateProject(pid: string) {
    return this.request("GET", `${this.p(pid)}/locate`, schema.locateResponse);
  }
  relocateProject(pid: string, path: string) {
    return this.request("POST", `${this.p(pid)}/relocate`, schema.project, { path });
  }
  updateProjectFiles(pid: string) {
    return this.request("POST", `${this.p(pid)}/files`, schema.project, {});
  }
  async revealProject(pid: string) {
    await this.request("POST", `${this.p(pid)}/reveal`, null, {});
  }
  checkUpdate(refresh = false) {
    return this.request("GET", `/api/update${refresh ? "?refresh=1" : ""}`, schema.updateCheck);
  }
  startUpdate(projects: string[]) {
    return this.request("POST", "/api/update", schema.updateJob, { projects });
  }
  updateJob() {
    return this.request("GET", "/api/update/job", schema.updateJob);
  }
  prepareProject(pid: string) {
    return this.request("POST", `${this.p(pid)}/init`, schema.initStatus, {});
  }
  initStatus(pid: string) {
    return this.request("GET", `${this.p(pid)}/init`, schema.initStatus);
  }
  analyzeProject(pid: string) {
    return this.request("POST", `${this.p(pid)}/init/analyze`, schema.initStatus, {});
  }
  stopAnalysis(pid: string) {
    return this.request("POST", `${this.p(pid)}/init/stop`, schema.initStatus, {});
  }
  folders(path?: string) {
    return this.request("GET", `/api/folders${path ? `?path=${encodeURIComponent(path)}` : ""}`, schema.folderListing);
  }
  tree(pid: string) {
    return this.request("GET", `${this.p(pid)}/tree`, schema.fileTree);
  }
  file(pid: string, path: string) {
    return this.request("GET", `${this.p(pid)}/file?path=${encodeURIComponent(path)}`, schema.fileContent);
  }
  async openInEditor(pid: string, path?: string, line?: number) {
    const out = (await this.request("POST", `${this.p(pid)}/editor`, null, { path, line })) as { editor?: string };
    return out.editor ?? "editor";
  }

  board(pid: string) {
    return this.request("GET", `${this.p(pid)}/board`, schema.cardSummary.array());
  }
  cardList(pid: string, params: CardListParams) {
    const query = new URLSearchParams({
      q: params.q,
      status: params.status.join(","),
      type: params.types.join(","),
      owner: params.owners.join(","),
      scope: params.scope,
      group: params.group,
      sort: params.sort ?? "id",
      order: params.order ?? "asc",
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.column) query.set("column", params.column);
    return this.request("GET", `${this.p(pid)}/cards?${query}`, schema.cardListPage);
  }
  card(pid: string, card: string) {
    return this.request("GET", `${this.p(pid)}/cards/${encodeURIComponent(card)}`, schema.cardDetail);
  }
  async runLog(pid: string, card: string) {
    const out = (await this.request("GET", `${this.p(pid)}/cards/${encodeURIComponent(card)}/log`, null)) as {
      text?: string;
    };
    return out.text ?? "";
  }
  trackerSearch(pid: string, q: string, state: "open" | "all" = "open") {
    const params = new URLSearchParams({ q, state });
    return this.request("GET", `${this.p(pid)}/tracker?${params}`, schema.trackerSearch);
  }
  async trackerCard(pid: string, card: string) {
    const out = (await this.request("GET", `${this.p(pid)}/tracker/${encodeURIComponent(card)}`, null)) as Record<
      string,
      unknown
    >;
    const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    return {
      tracker: String(out.tracker ?? "none"),
      found: !!out.found,
      title: str(out.title),
      type: str(out.type),
      description: str(out.description),
    };
  }
  /** pid null: the developer's choice on this machine, for every project (Settings). */
  models(pid: string | null, light = false) {
    return this.request("GET", `${pid ? this.p(pid) : "/api"}/models${light ? "?light=1" : ""}`, schema.modelSettings);
  }
  changeModels(pid: string | null, change: Record<string, unknown>) {
    return this.request("POST", `${pid ? this.p(pid) : "/api"}/models`, schema.modelSettings, change);
  }
  terminals() {
    return this.request("GET", "/api/terminals", schema.terminals);
  }
  openTerminal(body: { project?: string; where: string; card?: string; run?: string; cols: number; rows: number }) {
    return this.request("POST", "/api/terminals", schema.terminal, body);
  }
  readTerminal(id: string, from: number, wait = 15) {
    return this.request("GET", `/api/terminals/${id}/read?from=${from}&wait=${wait}`, schema.terminalRead);
  }
  async terminalDo(id: string, action: "input" | "resize" | "interrupt" | "close", body: Record<string, unknown> = {}) {
    await this.request("POST", `/api/terminals/${id}/${action}`, null, body);
  }
  journal(query: JournalQuery) {
    return this.request("GET", `/api/terminals/journal?${journalSearch(query)}`, schema.journal);
  }
  journalOptions(projects: string[]) {
    const search = journalOptionsSearch(projects);
    return this.request("GET", `/api/terminals/journal/options${search ? `?${search}` : ""}`, schema.journalOptions);
  }
  summary(pid: string) {
    return this.request("GET", `${this.p(pid)}/summary`, schema.projectSummary);
  }
  health(pid: string) {
    return this.request("GET", `${this.p(pid)}/health`, schema.health);
  }
  checkHealth(pid: string, body: { fix?: boolean; only?: string[]; accept?: string[] }) {
    return this.request("POST", `${this.p(pid)}/health`, schema.health, body);
  }
  profile(pid: string | null) {
    return this.request("GET", `/api/profile${pid ? `?project=${encodeURIComponent(pid)}` : ""}`, schema.profile);
  }
  changeProfile(body: Record<string, unknown>) {
    return this.request("POST", "/api/profile", schema.profile, body);
  }
  checkModels(pid: string | null) {
    return this.request("POST", `${pid ? this.p(pid) : "/api"}/models/check`, schema.modelSettings, {});
  }
  sprints(pid: string | null) {
    return this.request("GET", `${pid ? this.p(pid) : "/api"}/sprints`, schema.sprints);
  }
  sprintReport(pid: string | null) {
    return this.request("GET", `${pid ? this.p(pid) : "/api"}/sprints?report=1`, schema.sprintReport);
  }
  sprint(pid: string | null, id: string) {
    return this.request("GET", `${pid ? this.p(pid) : "/api"}/sprints/${encodeURIComponent(id)}`, schema.sprintReport);
  }
  editSprint(pid: string | null, id: string, body: SprintForm) {
    return this.request(
      "POST",
      `${pid ? this.p(pid) : "/api"}/sprints/${encodeURIComponent(id)}`,
      schema.sprintReport,
      body,
    );
  }
  removeSprint(pid: string | null, id: string) {
    return this.request(
      "POST",
      `${pid ? this.p(pid) : "/api"}/sprints/${encodeURIComponent(id)}/remove`,
      schema.sprintReport,
      {},
    );
  }
  closeSprint(pid: string | null, id: string, to: string, cards: string[]) {
    return this.request(
      "POST",
      `${pid ? this.p(pid) : "/api"}/sprints/${encodeURIComponent(id)}/close`,
      schema.sprintReport,
      {
        to,
        cards,
      },
    );
  }
  addSprint(pid: string | null, sprint: SprintForm & { id?: string }) {
    return this.request("POST", `${pid ? this.p(pid) : "/api"}/sprints`, schema.sprints, sprint);
  }
  moveToSprint(pid: string, card: string, to: string, reason?: string) {
    return this.request("POST", `${this.p(pid)}/cards/${encodeURIComponent(card)}/sprint`, null, {
      to,
      reason: reason ?? "",
    });
  }
  createCard(pid: string, card: NewCard) {
    return this.request("POST", `${this.p(pid)}/cards`, schema.cardSummary, card);
  }
  git(pid: string) {
    return this.request("GET", `${this.p(pid)}/git`, schema.gitStatus);
  }
  gitCommit(pid: string, sha: string) {
    return this.request("GET", `${this.p(pid)}/git/commit?sha=${encodeURIComponent(sha)}`, schema.commitFiles);
  }
  gitMessage(pid: string, session?: string) {
    return this.request("POST", `${this.p(pid)}/git/message`, null, { session: session ?? "" }) as Promise<{
      message: string;
      prefix: string;
      generated: boolean;
      error: string;
    }>;
  }
  gitAction(pid: string, action: "stage" | "unstage" | "discard" | "commit" | "push", body: Record<string, unknown>) {
    return this.request("POST", `${this.p(pid)}/git/${action}`, schema.gitStatus, body);
  }
  worktree(pid: string) {
    return this.request("GET", `${this.p(pid)}/worktree`, schema.worktree);
  }
  sessions(pid: string) {
    return this.request("GET", `${this.p(pid)}/sessions`, schema.sessionList);
  }
  chatSession(pid: string, id: string) {
    return this.request("GET", `${this.p(pid)}/sessions/${encodeURIComponent(id)}`, schema.sessionView);
  }
  openSession(pid: string, body: { title?: string; card?: string; task?: string; text?: string }) {
    return this.request("POST", `${this.p(pid)}/sessions`, schema.sessionView, body);
  }
  sessionAction(
    pid: string,
    id: string,
    action: "say" | "stop" | "commit" | "close",
    body: Record<string, unknown> = {},
  ) {
    return this.request(
      "POST",
      `${this.p(pid)}/sessions/${encodeURIComponent(id)}/${action}`,
      schema.sessionView,
      body,
    );
  }
  async act(pid: string, card: string, action: CardAction, body: Record<string, unknown> = {}) {
    await this.request("POST", `${this.p(pid)}/cards/${encodeURIComponent(card)}/${action}`, null, body);
  }
  async knowledge(pid: string) {
    return this.request("GET", `${this.p(pid)}/knowledge`, schema.knowledge);
  }
  /** MCP servers of a project, or the developer's own (all projects) when pid is null. */
  private mcpBase(pid: string | null) {
    return pid ? `${this.p(pid)}/mcp` : "/api/mcp";
  }
  async mcp(pid: string | null) {
    return this.request("GET", this.mcpBase(pid), schema.mcpList);
  }
  async mcpCatalog(pid: string | null) {
    return (await this.request("GET", `${this.mcpBase(pid)}/catalog`, schema.mcpCatalog)).items;
  }
  async mcpAdd(pid: string | null, input: McpAddInput) {
    return this.request("POST", this.mcpBase(pid), schema.mcpList, input);
  }
  async mcpPlugins(pid: string | null, q = "", all = false) {
    const params = new URLSearchParams({ q, all: all ? "1" : "" });
    return this.request("GET", `${this.mcpBase(pid)}/plugins?${params}`, schema.mcpPlugins);
  }
  async mcpPluginAction(
    pid: string | null,
    action: "install" | "uninstall" | "marketplace",
    body: Record<string, unknown>,
  ) {
    return this.request("POST", `${this.mcpBase(pid)}/plugins/${action}`, schema.mcpList, body);
  }
  async mcpCatalogIcons() {
    return (await this.request("GET", "/api/mcp/catalog/icons", schema.mcpIcons)).icons;
  }
  async mcpRegistry(pid: string | null, q: string, cursor = "") {
    const params = new URLSearchParams({ q, cursor });
    const page = await this.request("GET", `${this.mcpBase(pid)}/registry?${params}`, schema.mcpCatalog);
    return { items: page.items, next: page.next };
  }
  async mcpLogin(
    pid: string | null,
    name: string,
    step: "" | "paste" | "cancel" | "state",
    body: Record<string, unknown> = {},
  ) {
    const path = `${this.mcpBase(pid)}/${encodeURIComponent(name)}/login${step && step !== "state" ? `/${step}` : ""}`;
    return step === "state"
      ? this.request("GET", path, schema.mcpList)
      : this.request("POST", path, schema.mcpList, body);
  }
  async mcpAction(pid: string | null, name: string, action: McpAction, body: Record<string, unknown> = {}) {
    return this.request("POST", `${this.mcpBase(pid)}/${encodeURIComponent(name)}/${action}`, schema.mcpList, body);
  }
  async knowledgeAction(pid: string, action: KnowledgeAction, body: Record<string, unknown> = {}) {
    return this.request("POST", `${this.p(pid)}/knowledge/${action}`, schema.knowledge, body);
  }
  rag(pid: string) {
    return this.request("GET", `${this.p(pid)}/rag`, schema.ragStatus);
  }
  ragIndex(pid: string) {
    return this.request("POST", `${this.p(pid)}/rag/index`, schema.ragStatus, {});
  }
  ragSync(pid: string) {
    return this.request("POST", `${this.p(pid)}/rag/sync`, schema.ragStatus, {});
  }
  async ragSearch(pid: string, q: string, limit = 10) {
    const params = new URLSearchParams({ q, limit: String(limit) });
    return (await this.request("GET", `${this.p(pid)}/rag/search?${params}`, schema.ragSearch)).hits;
  }
  async ragGaps(pid: string) {
    return (await this.request("GET", `${this.p(pid)}/rag/gaps`, schema.ragGaps)).gaps;
  }
  async ragGapAction(pid: string, body: Record<string, unknown>) {
    return (await this.request("POST", `${this.p(pid)}/rag/gaps`, schema.ragGaps, body)).gaps;
  }
  ragAddSource(pid: string, body: Record<string, unknown>) {
    return this.request("POST", `${this.p(pid)}/rag/sources`, schema.ragStatus, body);
  }
  ragUploadDocument(pid: string, body: Record<string, unknown>) {
    return this.request("POST", `${this.p(pid)}/rag/documents`, schema.ragStatus, body);
  }
  ragExpose(pid: string) {
    return this.request("GET", `${this.p(pid)}/rag/expose`, schema.ragExpose);
  }
  ragExposeUpdate(pid: string, body: Record<string, unknown>) {
    return this.request("POST", `${this.p(pid)}/rag/expose`, schema.ragExpose, body);
  }
  ragScaffold(pid: string, body: Record<string, unknown>) {
    return this.request("POST", `${this.p(pid)}/rag/scaffold`, schema.ragScaffold, body);
  }
  ragScaffoldGlobal(body: Record<string, unknown>) {
    return this.request("POST", "/api/rag/scaffold", schema.ragScaffold, body);
  }
  ragEnable(pid: string) {
    return this.request("POST", `${this.p(pid)}/rag/enable`, schema.ragStatus, {});
  }
  ragDisable(pid: string) {
    return this.request("POST", `${this.p(pid)}/rag/disable`, schema.ragStatus, {});
  }
  async live(pid: string, card: string) {
    return this.request("GET", `${this.p(pid)}/cards/${encodeURIComponent(card)}/live`, schema.liveFeed) as Promise<{
      running: boolean;
      items: LiveItem[];
    }>;
  }
  review(pid: string, card: string) {
    return this.request("GET", `${this.p(pid)}/cards/${encodeURIComponent(card)}/review`, schema.cardReview);
  }
}

export class SseLiveEvents implements LiveEvents {
  constructor(private readonly token: string) {}

  subscribe(pid: string, card: string | null, onItem: (item: LiveItem) => void, onState?: (live: boolean) => void) {
    const query = new URLSearchParams({ token: this.token, ...(card ? { card } : {}) });
    const source = new EventSource(`/api/projects/${encodeURIComponent(pid)}/stream?${query}`);
    const handle = (e: MessageEvent) => {
      try {
        const item = JSON.parse(e.data) as LiveItem;
        if (item.kind === "agent" && item.event === "many" && Array.isArray(item.items)) {
          for (const inner of item.items as LiveItem[]) onItem({ ...inner, card: item.card });
        } else onItem(item);
      } catch {
        /* a malformed line is skipped */
      }
    };
    for (const kind of ["workflow", "events", "rollout", "agent"]) source.addEventListener(kind, handle);
    source.onopen = () => onState?.(true);
    source.onerror = () => onState?.(false);
    return () => source.close();
  }
}
