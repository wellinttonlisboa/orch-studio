import type { Health } from "../domain/health.ts";
import type { ProjectSummary } from "../domain/project.ts";
import type { JournalOptions, JournalPage, JournalQuery, TerminalInfo } from "../domain/terminal.ts";
import type { Profile } from "../domain/profile.ts";
// What the application needs from the outside world. The infrastructure implements these.
import type { Knowledge, KnowledgeAction } from "../domain/knowledge.ts";
import type { McpAction, McpAddInput, McpCatalogItem, McpList, McpPlugins, McpRegistryPage } from "../domain/mcp.ts";
import type { CardDetail, CardSummary, CardType } from "../domain/card.ts";
import type { CardListPage, CardListParams } from "../domain/kanban.ts";
import type { CardReview } from "../domain/review.ts";
import type { SessionSummary, SessionView } from "../domain/session.ts";
import type { ChangedFile } from "../domain/change.ts";
import type { GitStatus } from "../domain/git.ts";

/** How far a project is prepared for orch: linked to Claude Code, its code read, what AGENTS.md still misses. */
export interface InitStatus {
  prepared: boolean;
  claude: boolean;
  empty: string[];
  needed: boolean;
  /** True when project context is filled (no longer needed) and analysis is not running. */
  analyzed: boolean;
  agent: boolean;
  running: boolean;
  log: string;
  ok?: boolean;
  alreadyRunning?: boolean;
}
import type { AttentionResponse } from "../domain/attention.ts";
import type { CommandPaletteSearchItem } from "../domain/command-palette.ts";
import type { NotificationFilter, NotificationGroup, NotificationsResponse } from "../domain/notifications.ts";
import type { SessionInfo } from "./session.ts";
import type { FileContent, FileTree, FolderListing, Project, UpdateCheck, UpdateJob } from "../domain/project.ts";
import type { SprintReport, Sprints } from "../domain/sprint.ts";

export interface SprintForm {
  name?: string;
  start?: string;
  days?: number;
  end?: string;
  goal?: string;
  off?: string[];
}
import type { ModelSettings } from "../domain/models.ts";

export interface NewCard {
  id: string;
  title: string;
  type: CardType;
  severity?: string; // S1..S4, or "auto": triage sets it
  size?: "small" | "medium" | "large"; // missing: the refinement suggests it
  sprint?: string; // missing: the current sprint
  start: boolean;
  description?: string; // what the developer wrote; the refinement reads it
  attachments?: { name: string; data: string }[]; // files, base64
}

export interface TrackerCard {
  tracker: string; // "none" when the project has no tracker
  found: boolean;
  title?: string;
  type?: string;
  description?: string;
}

export interface TrackerSearchItem {
  id: string;
  key: string;
  title: string;
  type: CardType;
}

export interface TrackerSearchResult {
  tracker: string;
  items: TrackerSearchItem[];
}

export interface Deploy {
  env: "homolog" | "production";
  version: string;
  flag?: string;
  rollout?: string;
  pipeline?: string;
}

export interface PairingChallenge {
  pairingId: string;
  code: string;
  expiresAt: string;
  qr: { v: number; pairingId: string; host: string; port: number };
}

export interface PairedDevice {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  revoked: boolean;
  /** Push alerts are on for this device and it has a push subscription. */
  pushEnabled: boolean;
}

export interface DevicesListResponse {
  devices: PairedDevice[];
  currentDeviceId?: string | null;
}

export interface PushPreferences {
  enabled: boolean;
  subscribed: boolean;
  notifyYou: boolean;
  notifyBad: boolean;
  notifyOk: boolean;
}

export interface StudioApi {
  session(): Promise<SessionInfo>;
  pairingStart(body?: { publicHost?: string }): Promise<PairingChallenge>;
  pairingClaim(body: { pairingId: string; code: string; label?: string }): Promise<{ device: PairedDevice }>;
  devices(): Promise<DevicesListResponse>;
  devicesRevoke(deviceId: string): Promise<{ ok: true }>;
  devicesSignOut(): Promise<{ ok: true }>;
  pushVapidPublic(): Promise<{ publicKey: string; subject: string }>;
  pushSubscribe(body: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<{ ok: true }>;
  pushUnsubscribe(body: { endpoint: string }): Promise<{ ok: true }>;
  pushPreferences(): Promise<PushPreferences>;
  pushPreferencesUpdate(
    body: Partial<Pick<PushPreferences, "enabled" | "notifyYou" | "notifyBad" | "notifyOk">>,
  ): Promise<PushPreferences>;
  attention(): Promise<AttentionResponse>;
  commandPaletteSearch(q: string, pid: string | null): Promise<{ items: CommandPaletteSearchItem[] }>;
  notifications(params: {
    filter: NotificationFilter;
    group: NotificationGroup;
    cursor?: string | null;
    limit?: number;
  }): Promise<NotificationsResponse>;
  markNotificationsRead(body: { id?: string; all?: boolean }): Promise<NotificationsResponse>;
  projects(): Promise<Project[]>;
  openProject(path: string): Promise<Project>;
  forgetProject(pid: string): Promise<void>;
  locateProject(
    pid: string,
  ): Promise<{ candidates: { path: string; name: string; origin: string; score: number; reason: string }[] }>;
  relocateProject(pid: string, path: string): Promise<Project>;
  updateProjectFiles(pid: string): Promise<Project>;
  revealProject(pid: string): Promise<void>;
  checkUpdate(refresh?: boolean): Promise<UpdateCheck>;
  startUpdate(projects: string[]): Promise<UpdateJob | null>;
  updateJob(): Promise<UpdateJob | null>;
  prepareProject(pid: string): Promise<InitStatus>;
  initStatus(pid: string): Promise<InitStatus>;
  analyzeProject(pid: string): Promise<InitStatus>;
  stopAnalysis(pid: string): Promise<InitStatus>;
  folders(path?: string): Promise<FolderListing>;
  tree(pid: string): Promise<FileTree>;
  file(pid: string, path: string): Promise<FileContent>;
  openInEditor(pid: string, path?: string, line?: number): Promise<string>;

  /** Every card of the project, for totals and lookups; lists of cards use cardList. */
  board(pid: string): Promise<CardSummary[]>;
  /** One page of the cards that pass the filters, with the total and the count of each filter. */
  cardList(pid: string, params: CardListParams): Promise<CardListPage>;
  card(pid: string, card: string): Promise<CardDetail>;
  runLog(pid: string, card: string): Promise<string>;
  createCard(pid: string, card: NewCard): Promise<CardSummary>;
  trackerCard(pid: string, card: string): Promise<TrackerCard>;
  trackerSearch(pid: string, q: string, state?: "open" | "all"): Promise<TrackerSearchResult>;
  sprints(pid: string | null): Promise<Sprints>;
  models(pid: string | null, light?: boolean): Promise<ModelSettings>;
  changeModels(pid: string | null, change: Record<string, unknown>): Promise<ModelSettings>;
  checkModels(pid: string | null): Promise<ModelSettings>;
  health(pid: string): Promise<Health>;
  summary(pid: string): Promise<ProjectSummary>;
  terminals(): Promise<{ available: boolean; terminals: TerminalInfo[] }>;
  openTerminal(body: {
    project?: string;
    where: string;
    card?: string;
    run?: string;
    cols: number;
    rows: number;
  }): Promise<TerminalInfo>;
  readTerminal(id: string, from: number, wait?: number): Promise<{ data: string; next: number; running: boolean }>;
  terminalDo(
    id: string,
    action: "input" | "resize" | "interrupt" | "close",
    body?: Record<string, unknown>,
  ): Promise<void>;
  journal(query: JournalQuery): Promise<JournalPage>;
  journalOptions(projects: string[]): Promise<JournalOptions>;
  checkHealth(pid: string, body: { fix?: boolean; only?: string[]; accept?: string[] }): Promise<Health>;
  profile(pid: string | null): Promise<Profile>;
  changeProfile(body: Record<string, unknown>): Promise<Profile>;
  sprintReport(pid: string | null): Promise<SprintReport>;
  sprint(pid: string | null, id: string): Promise<SprintReport>;
  editSprint(pid: string | null, id: string, body: SprintForm): Promise<SprintReport>;
  removeSprint(pid: string | null, id: string): Promise<SprintReport>;
  closeSprint(pid: string | null, id: string, to: string, cards: string[]): Promise<SprintReport>;
  moveToSprint(pid: string, card: string, to: string, reason?: string): Promise<unknown>;
  addSprint(pid: string | null, sprint: SprintForm & { id?: string }): Promise<Sprints>;
  act(pid: string, card: string, action: CardAction, body?: Record<string, unknown>): Promise<void>;
  sessions(pid: string): Promise<SessionSummary[]>;
  worktree(pid: string): Promise<{ files: (ChangedFile & { code: string })[]; binary: string[] }>;
  git(pid: string): Promise<GitStatus>;
  gitCommit(pid: string, sha: string): Promise<{ files: (ChangedFile & { code: string })[] }>;
  gitAction(
    pid: string,
    action: "stage" | "unstage" | "discard" | "commit" | "push",
    body: Record<string, unknown>,
  ): Promise<GitStatus>;
  gitMessage(
    pid: string,
    session?: string,
  ): Promise<{ message: string; prefix: string; generated: boolean; error: string }>;
  chatSession(pid: string, id: string): Promise<SessionView>;
  openSession(pid: string, body: { title?: string; card?: string; task?: string; text?: string }): Promise<SessionView>;
  sessionAction(
    pid: string,
    id: string,
    action: "say" | "stop" | "commit" | "close",
    body?: Record<string, unknown>,
  ): Promise<SessionView>;
  review(pid: string, card: string): Promise<CardReview>;
  live(pid: string, card: string): Promise<{ running: boolean; items: LiveItem[] }>;
  knowledge(pid: string): Promise<Knowledge>;
  knowledgeAction(pid: string, action: KnowledgeAction, body?: Record<string, unknown>): Promise<Knowledge>;
  rag(pid: string): Promise<import("../domain/rag.ts").RagStatus>;
  ragIndex(pid: string): Promise<import("../domain/rag.ts").RagStatus>;
  ragSync(pid: string): Promise<import("../domain/rag.ts").RagStatus>;
  ragSearch(pid: string, q: string, limit?: number): Promise<import("../domain/rag.ts").RagSearchHit[]>;
  ragGaps(pid: string): Promise<import("../domain/rag.ts").RagGap[]>;
  ragGapAction(pid: string, body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagGap[]>;
  ragAddSource(pid: string, body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagStatus>;
  ragUploadDocument(pid: string, body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagStatus>;
  ragScaffold(pid: string, body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagScaffoldResult>;
  ragScaffoldGlobal(body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagScaffoldResult>;
  ragEnable(pid: string): Promise<import("../domain/rag.ts").RagStatus>;
  ragDisable(pid: string): Promise<import("../domain/rag.ts").RagStatus>;
  ragExpose(pid: string): Promise<import("../domain/rag.ts").RagExposeView>;
  ragExposeUpdate(pid: string, body: Record<string, unknown>): Promise<import("../domain/rag.ts").RagExposeView>;
  /** pid null: the developer's own servers, outside any project. */
  mcp(pid: string | null): Promise<McpList>;
  mcpCatalog(pid: string | null): Promise<McpCatalogItem[]>;
  mcpAdd(pid: string | null, input: McpAddInput): Promise<McpList>;
  mcpAction(pid: string | null, name: string, action: McpAction, body?: Record<string, unknown>): Promise<McpList>;
  /** Claude Code plugins of the known marketplaces; by default only those that bring MCP servers. */
  mcpPlugins(pid: string | null, q?: string, all?: boolean): Promise<McpPlugins>;
  /** Install or remove a plugin, or add a marketplace, through Claude Code. */
  mcpPluginAction(
    pid: string | null,
    action: "install" | "uninstall" | "marketplace",
    body: Record<string, unknown>,
  ): Promise<McpList>;
  /** Pictures of catalog services Simple Icons has no logo of (data: URIs, cached by orch serve), by catalog id. */
  mcpCatalogIcons(): Promise<Record<string, string>>;
  /** Search the official MCP registry (through orch serve, with icons it caches). */
  mcpRegistry(pid: string | null, q: string, cursor?: string): Promise<McpRegistryPage>;
  /** Sign-in through Claude Code: start (""), finish from another computer (paste), cancel, or read its state. */
  mcpLogin(
    pid: string | null,
    name: string,
    step: "" | "paste" | "cancel" | "state",
    body?: Record<string, unknown>,
  ): Promise<McpList>;
}

export type CardAction =
  | "run"
  | "retry"
  | "cancel"
  | "answer"
  | "reopen"
  | "approve"
  | "reject"
  | "verdict"
  | "accept"
  | "fix"
  | "deploy"
  | "validate"
  | "commit"
  | "sprint"
  | "reassign-owner";

/** One thing that happened, pushed by the server while it happens. */
export interface LiveItem {
  card: string;
  kind: "workflow" | "events" | "rollout" | "agent";
  event?: string; // agent: start, init, text, tool, tool_error, result, many
  [key: string]: unknown;
}

export interface LiveEvents {
  subscribe(
    pid: string,
    card: string | null,
    onItem: (item: LiveItem) => void,
    onState?: (live: boolean) => void,
  ): () => void;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly detail: string[] = [],
    readonly status = 400,
    readonly data: unknown = null,
    readonly code?: string,
    readonly params: Record<string, string | number> = {},
  ) {
    super(message);
  }
}
