// Gerado por npm run openapi:zod — não editar à mão.
import { makeApi, Zodios, type ZodiosOptions } from "@zodios/core";
import { z } from "zod";

const WebUiSessionOut = z.object({ ok: z.boolean(), fix: z.string().optional().default("") }).passthrough();
const SessionOut = z
  .object({
    version: z.string(),
    port: z.number().int(),
    editor: z.string().optional().default(""),
    webUi: z.union([WebUiSessionOut, z.null()]).optional(),
  })
  .passthrough();
const AttentionProjectCount = z
  .object({ pid: z.string(), projectName: z.string(), count: z.number().int() })
  .passthrough();
const AttentionItem = z
  .object({
    pid: z.string(),
    projectName: z.string(),
    card: z.string(),
    title: z.string(),
    type: z.string(),
    phase: z.string(),
    kind: z.enum(["decision", "failure", "wait", "workflow", "project", "doctor"]),
    ask: z.string(),
    since: z.string().optional().default(""),
    ageSeconds: z.union([z.number(), z.null()]).optional(),
    href: z.string(),
  })
  .passthrough();
const AttentionResponse = z
  .object({
    projects: z.array(AttentionProjectCount),
    items: z.array(AttentionItem),
    total: z.number().int(),
  })
  .passthrough();
const cursor = z.union([z.string(), z.null()]).optional();
const NotificationItem = z
  .object({
    id: z.string(),
    pid: z.string(),
    projectName: z.string(),
    card: z.string(),
    title: z.string(),
    text: z.string(),
    kind: z.enum(["you", "bad", "ok"]),
    type: z.string(),
    since: z.string().optional().default(""),
    ageSeconds: z.union([z.number(), z.null()]).optional(),
    day: z.string().optional().default(""),
    groupKey: z.union([z.string(), z.null()]).optional(),
    unread: z.boolean().optional().default(true),
    href: z.string(),
  })
  .passthrough();
const NotificationGroupTotal = z
  .object({
    key: z.string(),
    label: z.union([z.string(), z.null()]).optional(),
    total: z.number().int(),
  })
  .passthrough();
const NotificationCounts = z
  .object({
    all: z.number().int(),
    unread: z.number().int(),
    needsYou: z.number().int(),
  })
  .passthrough();
const NotificationsResponse = z
  .object({
    items: z.array(NotificationItem),
    filter: z.enum(["all", "unread", "needsYou"]),
    group: z.enum(["none", "date", "project"]),
    groups: z.array(NotificationGroupTotal),
    total: z.number().int(),
    counts: NotificationCounts,
    unread: z.number().int(),
    actionUnread: z.number().int(),
    actionError: z.boolean(),
    nextCursor: z.union([z.string(), z.null()]).optional(),
  })
  .passthrough();
const ValidationError = z
  .object({
    loc: z.array(z.union([z.string(), z.number()])),
    msg: z.string(),
    type: z.string(),
    input: z.unknown().optional(),
    ctx: z.object({}).partial().passthrough().optional(),
  })
  .passthrough();
const HTTPValidationError = z
  .object({ detail: z.array(ValidationError) })
  .partial()
  .passthrough();
const NotificationsReadBody = z
  .object({
    id: z.union([z.string(), z.null()]),
    all: z.boolean().default(false),
  })
  .partial()
  .passthrough();
const CommandPaletteItem = z
  .object({
    id: z.string(),
    group: z.string(),
    label: z.string(),
    hint: z.string().optional().default(""),
    icon: z.string().optional().default("file"),
    href: z.string().optional().default(""),
    tone: z.union([z.enum(["you", "agent", "neutral"]), z.null()]).optional(),
    pid: z.string().optional().default(""),
  })
  .passthrough();
const CommandPaletteResponse = z.object({ items: z.array(CommandPaletteItem) }).passthrough();
const JournalRowOut = z
  .object({
    id: z.string(),
    ts: z.string(),
    who: z.enum(["developer", "agent"]),
    name: z.string(),
    command: z.string(),
    where: z.string(),
    terminal: z.string(),
    card: z.string(),
    cardTitle: z.string().optional().default(""),
    result: z.string(),
    seconds: z.union([z.number(), z.null()]).optional(),
    cost: z.union([z.number(), z.null()]).optional(),
    origin: z.string(),
    project: z.string(),
    projectName: z.string(),
    detail: z.object({}).partial().passthrough().optional(),
  })
  .passthrough();
const JournalPageOut = z
  .object({
    rows: z.array(JournalRowOut),
    total: z.number().int(),
    offset: z.number().int(),
    limit: z.number().int(),
    nextOffset: z.union([z.number(), z.null()]).optional(),
  })
  .passthrough();
const JournalProjectOption = z.object({ id: z.string(), name: z.string(), count: z.number().int() }).passthrough();
const JournalCardOption = z
  .object({
    key: z.string(),
    project: z.string(),
    projectName: z.string(),
    card: z.string(),
    title: z.string(),
    count: z.number().int(),
  })
  .passthrough();
const JournalOptionsOut = z
  .object({
    projects: z.array(JournalProjectOption),
    cards: z.array(JournalCardOption),
  })
  .passthrough();
const LocateCandidate = z
  .object({
    path: z.string(),
    name: z.string(),
    origin: z.string().optional().default(""),
    score: z.number().int(),
    reason: z.string(),
  })
  .passthrough();
const LocateResponse = z.object({ candidates: z.array(LocateCandidate) }).passthrough();
const RelocateBody = z.object({ path: z.string() }).passthrough();
const CardListStatusCounts = z
  .object({
    all: z.number().int(),
    you: z.number().int(),
    bad: z.number().int(),
    agent: z.number().int(),
    ok: z.number().int(),
    idle: z.number().int(),
  })
  .passthrough();
const CardListScopeCounts = z.object({ mine: z.number().int(), all: z.number().int() }).passthrough();
const CardListPeerCounts = z.object({ you: z.number().int(), bad: z.number().int() }).passthrough();
const CardListCounts = z
  .object({
    status: CardListStatusCounts,
    scope: CardListScopeCounts,
    columns: z.record(z.number().int()),
    peers: CardListPeerCounts,
  })
  .passthrough();
const CardListOut = z
  .object({
    items: z.array(z.object({}).partial().passthrough()),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
    counts: CardListCounts,
  })
  .passthrough();
const McpKeyOut = z
  .object({
    name: z.string(),
    var: z.string(),
    set: z.boolean(),
    stored: z.boolean().optional().default(false),
  })
  .passthrough();
const McpAuthOut = z
  .object({
    by: z.enum(["orch", "claude"]),
    issuer: z.string().optional().default(""),
    expiresAt: z.number().int().optional().default(0),
    signedInAt: z.number().int().optional().default(0),
    renews: z.boolean().optional().default(false),
  })
  .passthrough();
const McpToolOut = z
  .object({
    name: z.string(),
    description: z.string().optional().default(""),
    kind: z.enum(["read", "write"]),
    allowed: z.boolean(),
  })
  .passthrough();
const McpServerOut = z
  .object({
    name: z.string(),
    scope: z.enum(["project", "local", "user", "plugin"]),
    source: z.string(),
    transport: z.enum(["stdio", "http", "sse"]),
    address: z.string(),
    editable: z.boolean(),
    enabled: z.boolean(),
    status: z.enum(["ok", "needs_login", "missing_key", "error", "untested", "off"]),
    error: z.string().optional().default(""),
    checkedAt: z.string().optional().default(""),
    keys: z.array(McpKeyOut),
    auth: z.union([McpAuthOut, z.null()]).optional(),
    tools: z.array(McpToolOut),
    login: z.boolean().optional().default(false),
  })
  .passthrough();
const McpCountsOut = z
  .object({
    all: z.number().int(),
    you: z.number().int(),
    bad: z.number().int(),
    ok: z.number().int(),
    off: z.number().int(),
  })
  .passthrough();
const McpLoginOut = z
  .object({
    name: z.string(),
    mode: z.enum(["browser", "link"]),
    state: z.enum(["idle", "starting", "waiting", "checking", "done", "failed", "cancelled"]),
    link: z.string().optional().default(""),
    error: z.string().optional().default(""),
    hint: z.string().optional().default(""),
    by: z.enum(["", "orch", "claude"]).optional().default(""),
    redirect: z.string().optional().default(""),
  })
  .passthrough();
const McpListOut = z
  .object({
    servers: z.array(McpServerOut),
    counts: McpCountsOut,
    added: z.union([z.string(), z.null()]).optional(),
    next: z.union([z.enum(["login", "ready"]), z.null()]).optional(),
    login: z.union([McpLoginOut, z.null()]).optional(),
  })
  .passthrough();
const McpKeyIn = z.object({ name: z.string(), var: z.string() }).passthrough();
const McpAddBody = z
  .object({
    name: z.string().default(""),
    scope: z.enum(["project", "local", "user"]).default("project"),
    catalog: z.string().default(""),
    registry: z.string().default(""),
    values: z.record(z.string()),
    transport: z.enum(["stdio", "http", "sse"]).default("stdio"),
    command: z.string().default(""),
    args: z.array(z.string()),
    url: z.string().default(""),
    env: z.record(z.string()),
    headers: z.record(z.string()),
    keys: z.array(McpKeyIn),
    test: z.boolean().default(true),
  })
  .partial()
  .passthrough();
const McpInputOut = z
  .object({
    id: z.string(),
    prompt: z.string(),
    type: z.enum(["secret", "string"]),
    required: z.boolean(),
  })
  .passthrough();
const McpCatalogItemOut = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    category: z.enum(["code", "tasks", "docs", "data", "design", "monitoring", "browser", "other"]),
    publisher: z.string().optional().default(""),
    website: z.string().optional().default(""),
    icon: z.string().optional().default(""),
    iconData: z.string().optional().default(""),
    official: z.boolean().optional().default(false),
    source: z.enum(["catalog", "registry"]).optional().default("catalog"),
    version: z.string().optional().default(""),
    transport: z.enum(["stdio", "http", "sse"]),
    address: z.string(),
    oauth: z.boolean(),
    oauthClient: z.boolean().optional().default(false),
    redirect: z.string().optional().default(""),
    setupUrl: z.string().optional().default(""),
    inputs: z.array(McpInputOut),
    vars: z.array(z.string()),
    added: z.boolean(),
    status: z.string().optional().default(""),
  })
  .passthrough();
const McpCatalogOut = z
  .object({
    items: z.array(McpCatalogItemOut),
    next: z.string().optional().default(""),
  })
  .passthrough();
const McpIconsOut = z.object({ icons: z.record(z.string()) }).passthrough();
const McpRemoveBody = z
  .object({ forget_secrets: z.boolean().default(false) })
  .partial()
  .passthrough();
const api_machine_mcp_remove_api_mcp__name__remove_post_Body = z.union([McpRemoveBody, z.null()]);
const McpEnableBody = z.object({ enabled: z.boolean() }).passthrough();
const McpToolBody = z.object({ tool: z.string(), allowed: z.boolean() }).passthrough();
const RagSourceSummaryOut = z
  .object({
    id: z.string(),
    kind: z.string(),
    name: z.string(),
    enabled: z.boolean().optional().default(true),
    path: z.string().optional().default(""),
    schedule: z.string().optional().default("manual"),
    url: z.string().optional().default(""),
    dsnEnv: z.string().optional().default(""),
    query: z.string().optional().default(""),
    branch: z.string().optional().default(""),
    accessList: z.array(z.string()).optional(),
    lastRunAt: z.string().optional().default(""),
    lastError: z.string().optional().default(""),
    files: z.number().int().optional().default(0),
    chunks: z.number().int().optional().default(0),
    lastRun: z.object({}).partial().passthrough().optional(),
  })
  .passthrough();
const RagCheckOut = z
  .object({
    key: z.string(),
    name: z.string(),
    ok: z.boolean(),
    detail: z.string(),
    fix: z.string().optional().default(""),
    required: z.boolean().optional().default(false),
    scope: z.string().optional().default("repo"),
    how: z.string().optional().default("manual"),
    fixed: z.string().optional().default(""),
    nameKey: z.string().optional().default(""),
    detailKey: z.string().optional().default(""),
    detailParams: z.object({}).partial().passthrough().optional(),
  })
  .passthrough();
const RagDoctorOut = z
  .object({
    ok: z.boolean(),
    checks: z.array(RagCheckOut),
    pending: z.number().int().optional().default(0),
  })
  .passthrough();
const RagStatusOut = z
  .object({
    enabled: z.boolean().default(false),
    searchMode: z.enum(["local", "hybrid"]).default("local"),
    embeddingsProvider: z.string().default(""),
    rerankerEnabled: z.boolean().default(false),
    files: z.number().int().default(0),
    chunks: z.number().int().default(0),
    indexBytes: z.number().int().default(0),
    updatedAt: z.string().default(""),
    sources: z.array(RagSourceSummaryOut),
    openGaps: z.number().int().default(0),
    lastRun: z.object({}).partial().passthrough(),
    doctor: z.union([RagDoctorOut, z.null()]),
    indexedPaths: z.array(z.string()),
    runs: z.array(z.object({}).partial().passthrough()),
    added: z.union([z.object({}).partial().passthrough(), z.null()]),
  })
  .partial()
  .passthrough();
const RagGlobalScaffoldBody = z
  .object({
    parentPath: z.string().default(""),
    registerProject: z.boolean().default(false),
    target: z.string().default("rag-service"),
    lang: z.enum(["python", "java"]).default("python"),
    engine: z.enum(["plain", "framework"]).default("plain"),
    embeddings: z.enum(["voyage", "openai", "ollama"]).default("voyage"),
    sources: z.array(z.string()),
    exposeMcp: z.boolean().default(true),
    reranker: z.boolean().default(false),
    createCard: z.boolean().default(false),
  })
  .partial()
  .passthrough();
const RagExposeSnippetsOut = z
  .object({
    claudeDesktopStdio: z.object({}).partial().passthrough(),
    claudeDesktopHttp: z.object({}).partial().passthrough(),
    claudeCodeStdio: z.object({}).partial().passthrough(),
    claudeCodeHttp: z.object({}).partial().passthrough(),
  })
  .partial()
  .passthrough();
const RagScaffoldDoctorOut = z.object({ ok: z.boolean(), checks: z.array(RagCheckOut) }).passthrough();
const RagScaffoldOut = z
  .object({
    target: z.string(),
    targetPath: z.string(),
    deliverablePath: z.string().optional().default(""),
    files: z.array(z.string()),
    lang: z.string(),
    engine: z.string(),
    embeddings: z.string(),
    exposeMcp: z.boolean(),
    reranker: z.boolean(),
    sources: z.array(z.string()),
    snippets: RagExposeSnippetsOut,
    doctor: RagScaffoldDoctorOut,
    cardId: z.union([z.string(), z.null()]).optional(),
    project: z.union([z.object({}).partial().passthrough(), z.null()]).optional(),
  })
  .passthrough();
const RagSearchHitOut = z
  .object({
    text: z.string(),
    score: z.number(),
    source_id: z.string(),
    path: z.string(),
    line_start: z.number().int(),
    line_end: z.number().int(),
    title: z.string(),
    kind: z.string(),
    chunk_id: z.string().optional().default(""),
  })
  .passthrough();
const RagSearchOut = z.object({ query: z.string(), hits: z.array(RagSearchHitOut) }).passthrough();
const RagSourceIn = z
  .object({
    id: z.string().default(""),
    kind: z.string().default("folder"),
    name: z.string().default(""),
    path: z.string().default(""),
    enabled: z.boolean().default(true),
    schedule: z.string().default("manual"),
    url: z.string().default(""),
    dsnEnv: z.string().default(""),
    query: z.string().default(""),
    branch: z.string().default(""),
    mcpServer: z.string().default(""),
    mcp: z.string().default(""),
    tools: z.union([z.array(z.string()), z.string()]),
    toolArgs: z.object({}).partial().passthrough(),
    accessList: z.union([z.array(z.string()), z.string()]),
    access: z.union([z.array(z.string()), z.string()]),
  })
  .partial()
  .passthrough();
const RagDocumentBody = z
  .object({
    filename: z.string().default("document.txt"),
    text: z.string().default(""),
    content: z.string().default(""),
    source_id: z.string().default(""),
    sourceId: z.string().default(""),
    accessList: z.union([z.array(z.string()), z.string()]),
    access: z.union([z.array(z.string()), z.string()]),
  })
  .partial()
  .passthrough();
const RagIngestBody = z
  .object({
    source_id: z.string().default(""),
    sourceId: z.string().default(""),
    upsert: z.array(z.object({}).partial().passthrough()),
    documents: z.array(z.object({}).partial().passthrough()),
    delete: z.array(z.unknown()),
    deletes: z.array(z.unknown()),
  })
  .partial()
  .passthrough();
const RagGapOut = z
  .object({
    id: z.string(),
    query: z.string(),
    reason: z.string(),
    status: z.string(),
    created_at: z.string(),
    resolved_at: z.string().optional().default(""),
    note: z.string().optional().default(""),
  })
  .passthrough();
const RagGapsOut = z.object({ gaps: z.array(RagGapOut) }).passthrough();
const RagGapBody = z
  .object({
    id: z.string().default(""),
    query: z.string().default(""),
    reason: z.string().default(""),
    status: z.string().default("resolved"),
    note: z.string().default(""),
  })
  .partial()
  .passthrough();
const RagExposeConfigOut = z
  .object({
    enabled: z.boolean().default(false),
    transport: z.enum(["stdio", "http"]).default("stdio"),
    host: z.string().default("127.0.0.1"),
    port: z.number().int().default(8765),
    tokenEnv: z.string().default(""),
  })
  .partial()
  .passthrough();
const RagExposeOut = z
  .object({
    internalRagEnabled: z.boolean().optional().default(true),
    expose: RagExposeConfigOut,
    tokenEnv: z.string().optional().default(""),
    tokenStored: z.boolean().optional().default(false),
    tokenSet: z.boolean().optional().default(false),
    snippets: RagExposeSnippetsOut,
    doctorCheck: z.union([z.object({}).partial().passthrough(), z.null()]).optional(),
    rotatedToken: z.string().optional().default(""),
  })
  .passthrough();
const RagExposeBody = z
  .object({
    enabled: z.union([z.boolean(), z.null()]),
    transport: z.union([z.enum(["stdio", "http"]), z.null()]),
    host: z.union([z.string(), z.null()]),
    port: z.union([z.number(), z.null()]),
    tokenEnv: z.union([z.string(), z.null()]),
    rotateToken: z.boolean().default(false),
  })
  .partial()
  .passthrough();
const RagScaffoldBody = z
  .object({
    target: z.string().default("rag-service"),
    lang: z.enum(["python", "java"]).default("python"),
    engine: z.enum(["plain", "framework"]).default("plain"),
    embeddings: z.enum(["voyage", "openai", "ollama"]).default("voyage"),
    sources: z.array(z.string()),
    exposeMcp: z.boolean().default(true),
    reranker: z.boolean().default(false),
    createCard: z.boolean().default(false),
  })
  .partial()
  .passthrough();
const McpLoginBody = z
  .object({
    mode: z.enum(["browser", "link"]).default("browser"),
    via: z.enum(["", "claude"]).default(""),
  })
  .partial()
  .passthrough();
const McpPasteBody = z.object({ url: z.string() }).passthrough();
const McpMarketplaceOut = z.object({ name: z.string(), source: z.string(), plugins: z.number().int() }).passthrough();
const McpPluginServerOut = z.object({ name: z.string(), address: z.string(), remote: z.boolean() }).passthrough();
const McpPluginOut = z
  .object({
    id: z.string(),
    name: z.string(),
    marketplace: z.string(),
    description: z.string().optional().default(""),
    version: z.string().optional().default(""),
    author: z.string().optional().default(""),
    category: z.string().optional().default(""),
    iconData: z.string().optional().default(""),
    installed: z.boolean(),
    scope: z.string().optional().default(""),
    known: z.boolean(),
    mcp: z.array(McpPluginServerOut),
    skills: z.array(z.string()),
    commands: z.array(z.string()),
    agents: z.array(z.string()),
    hooks: z.array(z.string()),
  })
  .passthrough();
const McpPluginsOut = z
  .object({
    marketplaces: z.array(McpMarketplaceOut),
    items: z.array(McpPluginOut),
  })
  .passthrough();
const McpPluginBody = z
  .object({
    plugin: z.string().default(""),
    scope: z.enum(["user", "project"]).default("user"),
    source: z.string().default(""),
  })
  .partial()
  .passthrough();
const McpSecretBody = z.object({ var: z.string(), value: z.string() }).passthrough();
const LiveFeedOut = z
  .object({
    running: z.boolean().default(false),
    items: z.array(z.object({}).partial().passthrough()),
  })
  .partial()
  .passthrough();
const PairingStartBody = z
  .object({
    publicHost: z.union([z.string(), z.null()]),
    host: z.union([z.string(), z.null()]),
  })
  .partial()
  .passthrough();
const PairingQrOut = z
  .object({
    v: z.number().int(),
    pairingId: z.string(),
    host: z.string(),
    port: z.number().int(),
  })
  .passthrough();
const PairingStartOut = z
  .object({
    pairingId: z.string(),
    code: z.string(),
    expiresAt: z.string(),
    qr: PairingQrOut,
  })
  .passthrough();
const PairingClaimBody = z
  .object({
    pairingId: z.string(),
    code: z.string(),
    label: z.string().optional().default(""),
  })
  .passthrough();
const DeviceOut = z
  .object({
    id: z.string(),
    label: z.string(),
    createdAt: z.string(),
    expiresAt: z.string(),
    lastSeenAt: z.string(),
    revoked: z.boolean(),
    pushEnabled: z.boolean().optional().default(false),
  })
  .passthrough();
const PairingClaimOut = z.object({ device: DeviceOut }).passthrough();
const DevicesListOut = z
  .object({
    devices: z.array(DeviceOut),
    currentDeviceId: z.union([z.string(), z.null()]).optional(),
  })
  .passthrough();
const DeviceRevokeBody = z.object({ deviceId: z.string() }).passthrough();
const OkResponse = z
  .object({ ok: z.boolean().default(true) })
  .partial()
  .passthrough();
const VapidPublicOut = z.object({ publicKey: z.string(), subject: z.string() }).passthrough();
const PushSubscriptionKeysBody = z.object({ p256dh: z.string(), auth: z.string() }).passthrough();
const PushSubscribeBody = z.object({ endpoint: z.string(), keys: PushSubscriptionKeysBody }).passthrough();
const PushUnsubscribeBody = z.object({ endpoint: z.string() }).passthrough();
const PushPreferencesOut = z
  .object({
    enabled: z.boolean(),
    subscribed: z.boolean(),
    notifyYou: z.boolean(),
    notifyBad: z.boolean(),
    notifyOk: z.boolean(),
  })
  .passthrough();
const PushPreferencesBody = z
  .object({
    enabled: z.union([z.boolean(), z.null()]),
    notifyYou: z.union([z.boolean(), z.null()]),
    notifyBad: z.union([z.boolean(), z.null()]),
    notifyOk: z.union([z.boolean(), z.null()]),
  })
  .partial()
  .passthrough();

export const schemas = {
  WebUiSessionOut,
  SessionOut,
  AttentionProjectCount,
  AttentionItem,
  AttentionResponse,
  cursor,
  NotificationItem,
  NotificationGroupTotal,
  NotificationCounts,
  NotificationsResponse,
  ValidationError,
  HTTPValidationError,
  NotificationsReadBody,
  CommandPaletteItem,
  CommandPaletteResponse,
  JournalRowOut,
  JournalPageOut,
  JournalProjectOption,
  JournalCardOption,
  JournalOptionsOut,
  LocateCandidate,
  LocateResponse,
  RelocateBody,
  CardListStatusCounts,
  CardListScopeCounts,
  CardListPeerCounts,
  CardListCounts,
  CardListOut,
  McpKeyOut,
  McpAuthOut,
  McpToolOut,
  McpServerOut,
  McpCountsOut,
  McpLoginOut,
  McpListOut,
  McpKeyIn,
  McpAddBody,
  McpInputOut,
  McpCatalogItemOut,
  McpCatalogOut,
  McpIconsOut,
  McpRemoveBody,
  api_machine_mcp_remove_api_mcp__name__remove_post_Body,
  McpEnableBody,
  McpToolBody,
  RagSourceSummaryOut,
  RagCheckOut,
  RagDoctorOut,
  RagStatusOut,
  RagGlobalScaffoldBody,
  RagExposeSnippetsOut,
  RagScaffoldDoctorOut,
  RagScaffoldOut,
  RagSearchHitOut,
  RagSearchOut,
  RagSourceIn,
  RagDocumentBody,
  RagIngestBody,
  RagGapOut,
  RagGapsOut,
  RagGapBody,
  RagExposeConfigOut,
  RagExposeOut,
  RagExposeBody,
  RagScaffoldBody,
  McpLoginBody,
  McpPasteBody,
  McpMarketplaceOut,
  McpPluginServerOut,
  McpPluginOut,
  McpPluginsOut,
  McpPluginBody,
  McpSecretBody,
  LiveFeedOut,
  PairingStartBody,
  PairingQrOut,
  PairingStartOut,
  PairingClaimBody,
  DeviceOut,
  PairingClaimOut,
  DevicesListOut,
  DeviceRevokeBody,
  OkResponse,
  VapidPublicOut,
  PushSubscriptionKeysBody,
  PushSubscribeBody,
  PushUnsubscribeBody,
  PushPreferencesOut,
  PushPreferencesBody,
};

const endpoints = makeApi([
  {
    method: "get",
    path: "/:full_path",
    alias: "static_or_index__full_path__get",
    requestFormat: "json",
    parameters: [
      {
        name: "full_path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/:path",
    alias: "api_get_api__path__get",
    requestFormat: "json",
    parameters: [
      {
        name: "path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/:path",
    alias: "api_post_api__path__post",
    requestFormat: "json",
    parameters: [
      {
        name: "path",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/attention",
    alias: "api_attention_api_attention_get",
    requestFormat: "json",
    response: AttentionResponse,
  },
  {
    method: "get",
    path: "/api/command-palette",
    alias: "api_command_palette_api_command_palette_get",
    requestFormat: "json",
    response: CommandPaletteResponse,
  },
  {
    method: "get",
    path: "/api/devices",
    alias: "api_devices_list_api_devices_get",
    requestFormat: "json",
    response: DevicesListOut,
  },
  {
    method: "post",
    path: "/api/devices/revoke",
    alias: "api_devices_revoke_api_devices_revoke_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ deviceId: z.string() }).passthrough(),
      },
    ],
    response: z
      .object({ ok: z.boolean().default(true) })
      .partial()
      .passthrough(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/devices/sign-out",
    alias: "api_devices_sign_out_api_devices_sign_out_post",
    requestFormat: "json",
    response: z
      .object({ ok: z.boolean().default(true) })
      .partial()
      .passthrough(),
  },
  {
    method: "get",
    path: "/api/mcp",
    alias: "api_machine_mcp_api_mcp_get",
    requestFormat: "json",
    response: McpListOut,
  },
  {
    method: "post",
    path: "/api/mcp",
    alias: "api_machine_mcp_add_api_mcp_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpAddBody,
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/mcp/:name/login",
    alias: "mcp_login_state_machine_api_mcp__name__login_get",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/login",
    alias: "mcp_login_machine_api_mcp__name__login_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpLoginBody,
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/login/cancel",
    alias: "mcp_login_cancel_machine_api_mcp__name__login_cancel_post",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/login/paste",
    alias: "mcp_login_paste_machine_api_mcp__name__login_paste_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ url: z.string() }).passthrough(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/remove",
    alias: "api_machine_mcp_remove_api_mcp__name__remove_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: api_machine_mcp_remove_api_mcp__name__remove_post_Body,
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/secret",
    alias: "mcp_secret_machine_api_mcp__name__secret_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpSecretBody,
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/signout",
    alias: "mcp_signout_machine_api_mcp__name__signout_post",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/:name/test",
    alias: "api_machine_mcp_test_api_mcp__name__test_post",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/mcp/catalog",
    alias: "api_machine_mcp_catalog_api_mcp_catalog_get",
    requestFormat: "json",
    response: McpCatalogOut,
  },
  {
    method: "get",
    path: "/api/mcp/catalog/icons",
    alias: "api_mcp_catalog_icons_api_mcp_catalog_icons_get",
    requestFormat: "json",
    response: McpIconsOut,
  },
  {
    method: "get",
    path: "/api/mcp/plugins",
    alias: "mcp_plugins_machine_api_mcp_plugins_get",
    requestFormat: "json",
    parameters: [
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "all",
        type: "Query",
        schema: z.string().optional().default(""),
      },
    ],
    response: McpPluginsOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/mcp/plugins/:action",
    alias: "mcp_plugin_action_machine_api_mcp_plugins__action__post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpPluginBody,
      },
      {
        name: "action",
        type: "Path",
        schema: z.enum(["install", "uninstall", "marketplace"]),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/mcp/registry",
    alias: "mcp_registry_machine_api_mcp_registry_get",
    requestFormat: "json",
    parameters: [
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "cursor",
        type: "Query",
        schema: z.string().optional().default(""),
      },
    ],
    response: McpCatalogOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/notifications",
    alias: "api_notifications_api_notifications_get",
    requestFormat: "json",
    parameters: [
      {
        name: "filter",
        type: "Query",
        schema: z.enum(["all", "unread", "needsYou"]).optional().default("all"),
      },
      {
        name: "group",
        type: "Query",
        schema: z.enum(["none", "date", "project"]).optional().default("none"),
      },
      {
        name: "cursor",
        type: "Query",
        schema: cursor,
      },
      {
        name: "limit",
        type: "Query",
        schema: z.number().int().gte(1).lte(100).optional().default(30),
      },
    ],
    response: NotificationsResponse,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/notifications/read",
    alias: "api_notifications_read_api_notifications_read_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: NotificationsReadBody,
      },
    ],
    response: NotificationsResponse,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/pairing/claim",
    alias: "api_pairing_claim_api_pairing_claim_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: PairingClaimBody,
      },
    ],
    response: PairingClaimOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/pairing/start",
    alias: "api_pairing_start_api_pairing_start_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: PairingStartBody,
      },
    ],
    response: PairingStartOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/cards",
    alias: "api_cards_api_projects__pid__cards_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "status",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "type",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "owner",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "scope",
        type: "Query",
        schema: z.string().optional().default("all"),
      },
      {
        name: "group",
        type: "Query",
        schema: z.string().optional().default("state"),
      },
      {
        name: "column",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "sort",
        type: "Query",
        schema: z.string().optional().default("id"),
      },
      {
        name: "order",
        type: "Query",
        schema: z.string().optional().default("asc"),
      },
      {
        name: "page",
        type: "Query",
        schema: z.string().optional().default("1"),
      },
      {
        name: "pageSize",
        type: "Query",
        schema: z.string().optional().default("30"),
      },
    ],
    response: CardListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/cards/:card/live",
    alias: "api_card_live_api_projects__pid__cards__card__live_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "card",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: LiveFeedOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/locate",
    alias: "api_locate_api_projects__pid__locate_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: LocateResponse,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/mcp",
    alias: "api_mcp_api_projects__pid__mcp_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp",
    alias: "api_mcp_add_api_projects__pid__mcp_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpAddBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/enable",
    alias: "api_mcp_enable_api_projects__pid__mcp__name__enable_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ enabled: z.boolean() }).passthrough(),
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/mcp/:name/login",
    alias: "mcp_login_state_project_api_projects__pid__mcp__name__login_get",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/login",
    alias: "mcp_login_project_api_projects__pid__mcp__name__login_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpLoginBody,
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/login/cancel",
    alias: "mcp_login_cancel_project_api_projects__pid__mcp__name__login_cancel_post",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/login/paste",
    alias: "mcp_login_paste_project_api_projects__pid__mcp__name__login_paste_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ url: z.string() }).passthrough(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/remove",
    alias: "api_mcp_remove_api_projects__pid__mcp__name__remove_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: api_machine_mcp_remove_api_mcp__name__remove_post_Body,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/secret",
    alias: "mcp_secret_project_api_projects__pid__mcp__name__secret_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpSecretBody,
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/signout",
    alias: "mcp_signout_project_api_projects__pid__mcp__name__signout_post",
    requestFormat: "json",
    parameters: [
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/test",
    alias: "api_mcp_test_api_projects__pid__mcp__name__test_post",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/:name/tool",
    alias: "api_mcp_tool_api_projects__pid__mcp__name__tool_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpToolBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "name",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/mcp/catalog",
    alias: "api_mcp_catalog_api_projects__pid__mcp_catalog_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: McpCatalogOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/mcp/plugins",
    alias: "mcp_plugins_project_api_projects__pid__mcp_plugins_get",
    requestFormat: "json",
    parameters: [
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "all",
        type: "Query",
        schema: z.string().optional().default(""),
      },
    ],
    response: McpPluginsOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/mcp/plugins/:action",
    alias: "mcp_plugin_action_project_api_projects__pid__mcp_plugins__action__post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: McpPluginBody,
      },
      {
        name: "action",
        type: "Path",
        schema: z.enum(["install", "uninstall", "marketplace"]),
      },
    ],
    response: McpListOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/mcp/registry",
    alias: "mcp_registry_project_api_projects__pid__mcp_registry_get",
    requestFormat: "json",
    parameters: [
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "cursor",
        type: "Query",
        schema: z.string().optional().default(""),
      },
    ],
    response: McpCatalogOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag",
    alias: "api_rag_status_api_projects__pid__rag_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/disable",
    alias: "api_rag_disable_api_projects__pid__rag_disable_post",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag/doctor",
    alias: "api_rag_doctor_api_projects__pid__rag_doctor_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagDoctorOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/documents",
    alias: "api_rag_documents_api_projects__pid__rag_documents_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagDocumentBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/enable",
    alias: "api_rag_enable_api_projects__pid__rag_enable_post",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag/expose",
    alias: "api_rag_expose_get_api_projects__pid__rag_expose_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagExposeOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/expose",
    alias: "api_rag_expose_post_api_projects__pid__rag_expose_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagExposeBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagExposeOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag/gaps",
    alias: "api_rag_gaps_api_projects__pid__rag_gaps_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagGapsOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/gaps",
    alias: "api_rag_gaps_post_api_projects__pid__rag_gaps_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagGapBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagGapsOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/index",
    alias: "api_rag_index_api_projects__pid__rag_index_post",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/ingest",
    alias: "api_rag_ingest_api_projects__pid__rag_ingest_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagIngestBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/scaffold",
    alias: "api_rag_scaffold_api_projects__pid__rag_scaffold_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagScaffoldBody,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagScaffoldOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag/search",
    alias: "api_rag_search_api_projects__pid__rag_search_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
      {
        name: "q",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "limit",
        type: "Query",
        schema: z.number().int().optional().default(10),
      },
    ],
    response: RagSearchOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/rag/sources",
    alias: "api_rag_sources_api_projects__pid__rag_sources_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/sources",
    alias: "api_rag_sources_add_api_projects__pid__rag_sources_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagSourceIn,
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/rag/sync",
    alias: "api_rag_sync_api_projects__pid__rag_sync_post",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: RagStatusOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/projects/:pid/relocate",
    alias: "api_relocate_api_projects__pid__relocate_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ path: z.string() }).passthrough(),
      },
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/projects/:pid/stream",
    alias: "project_stream_api_projects__pid__stream_get",
    requestFormat: "json",
    parameters: [
      {
        name: "pid",
        type: "Path",
        schema: z.string(),
      },
    ],
    response: z.unknown(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/push/preferences",
    alias: "api_push_preferences_get_api_push_preferences_get",
    requestFormat: "json",
    response: PushPreferencesOut,
  },
  {
    method: "post",
    path: "/api/push/preferences",
    alias: "api_push_preferences_post_api_push_preferences_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: PushPreferencesBody,
      },
    ],
    response: PushPreferencesOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/push/subscribe",
    alias: "api_push_subscribe_api_push_subscribe_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: PushSubscribeBody,
      },
    ],
    response: z
      .object({ ok: z.boolean().default(true) })
      .partial()
      .passthrough(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "post",
    path: "/api/push/unsubscribe",
    alias: "api_push_unsubscribe_api_push_unsubscribe_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.object({ endpoint: z.string() }).passthrough(),
      },
    ],
    response: z
      .object({ ok: z.boolean().default(true) })
      .partial()
      .passthrough(),
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/push/vapid-public",
    alias: "api_push_vapid_public_api_push_vapid_public_get",
    requestFormat: "json",
    response: VapidPublicOut,
  },
  {
    method: "post",
    path: "/api/rag/scaffold",
    alias: "api_rag_global_scaffold_api_rag_scaffold_post",
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RagGlobalScaffoldBody,
      },
    ],
    response: RagScaffoldOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/session",
    alias: "api_session_api_session_get",
    requestFormat: "json",
    response: SessionOut,
  },
  {
    method: "get",
    path: "/api/terminals/journal",
    alias: "api_terminal_journal_api_terminals_journal_get",
    requestFormat: "json",
    parameters: [
      {
        name: "project",
        type: "Query",
        schema: z.array(z.string()).optional().default([]),
      },
      {
        name: "card",
        type: "Query",
        schema: z.array(z.string()).optional().default([]),
      },
      {
        name: "actor",
        type: "Query",
        schema: z
          .array(z.enum(["developer", "agent"]))
          .optional()
          .default([]),
      },
      {
        name: "terminal",
        type: "Query",
        schema: z.string().optional().default(""),
      },
      {
        name: "q",
        type: "Query",
        schema: z.string().max(200).optional().default(""),
      },
      {
        name: "sort",
        type: "Query",
        schema: z.enum(["recent", "oldest", "duration", "cost"]).optional().default("recent"),
      },
      {
        name: "limit",
        type: "Query",
        schema: z.number().int().gte(1).lte(200).optional().default(100),
      },
      {
        name: "offset",
        type: "Query",
        schema: z.number().int().gte(0).optional().default(0),
      },
    ],
    response: JournalPageOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
  {
    method: "get",
    path: "/api/terminals/journal/options",
    alias: "api_terminal_journal_options_api_terminals_journal_options_get",
    requestFormat: "json",
    parameters: [
      {
        name: "project",
        type: "Query",
        schema: z.array(z.string()).optional().default([]),
      },
      {
        name: "actor",
        type: "Query",
        schema: z
          .array(z.enum(["developer", "agent"]))
          .optional()
          .default([]),
      },
      {
        name: "q",
        type: "Query",
        schema: z.string().max(200).optional().default(""),
      },
    ],
    response: JournalOptionsOut,
    errors: [
      {
        status: 422,
        description: `Validation Error`,
        schema: HTTPValidationError,
      },
    ],
  },
]);

export const api = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}
