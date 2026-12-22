"""Pydantic v2 models for OpenAPI (F4a: novos endpoints e campos do resumo de projeto)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class WebUiSessionOut(BaseModel):
    ok: bool
    fix: str = ""


class SessionOut(BaseModel):
    version: str
    port: int
    editor: str = ""
    webUi: WebUiSessionOut | None = None


class AttentionItem(BaseModel):
    pid: str
    projectName: str
    card: str
    title: str
    type: str
    phase: str
    kind: Literal["decision", "failure", "wait", "workflow", "project", "doctor"]
    ask: str
    since: str = ""
    ageSeconds: float | None = None
    href: str


class AttentionProjectCount(BaseModel):
    pid: str
    projectName: str
    count: int


class AttentionResponse(BaseModel):
    projects: list[AttentionProjectCount]
    items: list[AttentionItem]
    total: int


class NotificationItem(BaseModel):
    id: str
    pid: str
    projectName: str
    card: str
    title: str
    text: str
    kind: Literal["you", "bad", "ok"]
    type: str = Field(description="Rótulo curto do tipo de aviso")
    since: str = ""
    ageSeconds: float | None = None
    day: str = ""
    groupKey: str | None = Field(default=None, description="Key of the group this notification belongs to")
    unread: bool = True
    href: str


class NotificationCounts(BaseModel):
    all: int
    unread: int
    needsYou: int


class NotificationGroupTotal(BaseModel):
    key: str
    label: str | None = Field(
        default=None, description="Project name for project groups; date groups are translated by key"
    )
    total: int = Field(description="Notifications of this group across all pages")


class NotificationsResponse(BaseModel):
    items: list[NotificationItem]
    filter: Literal["all", "unread", "needsYou"]
    group: Literal["none", "date", "project"]
    groups: list[NotificationGroupTotal]
    total: int = Field(description="Notifications matching the filter, across all pages")
    counts: NotificationCounts
    unread: int
    actionUnread: int
    actionError: bool = Field(description="True when an unread notification is an error")
    nextCursor: str | None = None


class NotificationsReadBody(BaseModel):
    id: str | None = None
    all: bool = False


class CommandPaletteItem(BaseModel):
    id: str
    group: str
    label: str
    hint: str = ""
    icon: str = "file"
    href: str = ""
    tone: Literal["you", "agent", "neutral"] | None = None
    pid: str = ""


class CommandPaletteResponse(BaseModel):
    items: list[CommandPaletteItem]


class LocateCandidate(BaseModel):
    path: str
    name: str
    origin: str = ""
    score: int
    reason: str


class LocateResponse(BaseModel):
    candidates: list[LocateCandidate]


class RelocateBody(BaseModel):
    path: str = Field(description="Novo caminho absoluto da pasta do repositório")


class ReassignCardOwnerBody(BaseModel):
    email: str = Field(description="E-mail git do novo dono do card")
    reason: str = Field(default="", description="Motivo opcional registrado no histórico")


class LiveActivity(BaseModel):
    card: str
    text: str


class LiveFeedOut(BaseModel):
    """Histórico ao vivo de um card (GET …/cards/{card}/live)."""

    running: bool = False
    items: list[dict[str, Any]] = Field(default_factory=list)


class CardListStatusCounts(BaseModel):
    all: int
    you: int
    bad: int
    agent: int
    ok: int
    idle: int


class CardListScopeCounts(BaseModel):
    mine: int
    all: int


class CardListPeerCounts(BaseModel):
    you: int
    bad: int


class CardListCounts(BaseModel):
    """What each filter would show: status and scope ignore their own filter, columns ignore the column."""

    status: CardListStatusCounts
    scope: CardListScopeCounts
    columns: dict[str, int] = Field(description="Cards per column of the chosen grouping (state or type)")
    peers: CardListPeerCounts = Field(description="Cards of other developers that need a decision or have an error")


class CardListOut(BaseModel):
    """One page of the cards of a project (GET /api/projects/{pid}/cards)."""

    items: list[dict[str, Any]]
    total: int = Field(description="Cards that pass every filter, across all pages")
    page: int
    pageSize: int
    counts: CardListCounts


class ProjectSummaryExtra(BaseModel):
    """Campos novos em GET /api/projects/{pid}/summary (além dos já existentes)."""

    blocked: int = 0
    findingsOpen: int = 0
    lastActivityAt: str = ""
    live: LiveActivity | None = None
    doctorPending: int = 0


class OkResponse(BaseModel):
    ok: bool = True


class PairingQrOut(BaseModel):
    v: int = Field(description="QR payload format version")
    pairingId: str
    host: str = Field(description="Host the phone should use to reach this orch serve instance")
    port: int


class PairingStartBody(BaseModel):
    publicHost: str | None = Field(default=None, description="LAN hostname or IP advertised to the phone")
    host: str | None = Field(default=None, description="Alias for publicHost")


class PairingStartOut(BaseModel):
    pairingId: str
    code: str = Field(description="Six-digit pairing code shown on the Mac")
    expiresAt: str
    qr: PairingQrOut


class PairingClaimBody(BaseModel):
    pairingId: str
    code: str = Field(description="Six-digit code from the Mac pairing screen")
    label: str = Field(default="", description="Optional device name (e.g. phone model)")


class DeviceOut(BaseModel):
    id: str
    label: str
    createdAt: str
    expiresAt: str
    lastSeenAt: str
    revoked: bool
    pushEnabled: bool = Field(
        default=False,
        description="True when the device has push alerts switched on and at least one push subscription",
    )


class PairingClaimOut(BaseModel):
    device: DeviceOut


class DevicesListOut(BaseModel):
    devices: list[DeviceOut]
    currentDeviceId: str | None = Field(
        default=None,
        description="Device id for the current remote session cookie, when applicable",
    )


class DeviceRevokeBody(BaseModel):
    deviceId: str


class VapidPublicOut(BaseModel):
    publicKey: str = Field(description="URL-safe base64 VAPID public key for PushManager.subscribe")
    subject: str = Field(description="VAPID subject (mailto: or https:) stored with the key")


class PushSubscriptionKeysBody(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeBody(BaseModel):
    endpoint: str
    keys: PushSubscriptionKeysBody


class PushUnsubscribeBody(BaseModel):
    endpoint: str


class PushPreferencesOut(BaseModel):
    enabled: bool
    subscribed: bool
    notifyYou: bool
    notifyBad: bool
    notifyOk: bool


class PushPreferencesBody(BaseModel):
    enabled: bool | None = None
    notifyYou: bool | None = None
    notifyBad: bool | None = None
    notifyOk: bool | None = None


class JournalRowOut(BaseModel):
    id: str
    ts: str
    who: Literal["developer", "agent"]
    name: str
    command: str
    where: str
    terminal: str
    card: str
    cardTitle: str = ""
    result: str
    seconds: float | None = None
    cost: float | None = None
    origin: str
    project: str = Field(description="Project id; empty for the home folder")
    projectName: str
    detail: dict[str, Any] = Field(default_factory=dict)


class JournalPageOut(BaseModel):
    rows: list[JournalRowOut]
    total: int = Field(description="Rows the filters keep, over every page")
    offset: int
    limit: int
    nextOffset: int | None = Field(default=None, description="Offset of the next page; null on the last page")


class JournalProjectOption(BaseModel):
    id: str = Field(description="Project id; empty for the home folder")
    name: str
    count: int


class JournalCardOption(BaseModel):
    key: str = Field(description="Value of the card filter: <project>/<card>")
    project: str
    projectName: str
    card: str
    title: str
    count: int


class JournalOptionsOut(BaseModel):
    projects: list[JournalProjectOption]
    cards: list[JournalCardOption]


class McpKeyOut(BaseModel):
    name: str = Field(description="Variable or header the server reads (empty when used in the address or args)")
    var: str = Field(description="Environment variable the value comes from")
    set: bool = Field(description="Whether the variable is set for orch serve (the value is never returned)")
    stored: bool = Field(default=False, description="Whether the value is kept in the system keychain")


class McpToolOut(BaseModel):
    name: str
    description: str = ""
    kind: Literal["read", "write"]
    allowed: bool = Field(description="Whether the project's agents may call it without asking")


class McpAuthOut(BaseModel):
    by: Literal["orch", "claude"] = Field(description="orch: Orch Studio's own sign-in; claude: Claude Code's")
    issuer: str = ""
    expiresAt: int = Field(default=0, description="Unix time the current access token ends (Orch sign-in)")
    signedInAt: int = 0
    renews: bool = Field(default=False, description="A refresh token renews the access by itself")


class McpServerOut(BaseModel):
    name: str
    scope: Literal["project", "local", "user", "plugin"]
    source: str
    transport: Literal["stdio", "http", "sse"]
    address: str
    editable: bool
    enabled: bool
    status: Literal["ok", "needs_login", "missing_key", "error", "untested", "off"]
    error: str = ""
    checkedAt: str = ""
    keys: list[McpKeyOut]
    auth: McpAuthOut | None = Field(default=None, description="Who signed in to this remote server, when someone did")
    tools: list[McpToolOut]
    login: bool = Field(default=False, description="Whether the server can take a sign-in (remote servers)")


class McpCountsOut(BaseModel):
    all: int
    you: int
    bad: int
    ok: int
    off: int


class McpLoginOut(BaseModel):
    name: str
    mode: Literal["browser", "link"]
    state: Literal["idle", "starting", "waiting", "checking", "done", "failed", "cancelled"]
    link: str = Field(default="", description="Sign-in address to open (on another computer, in link mode)")
    error: str = ""
    hint: str = Field(default="", description="What happened to a pasted address while the sign-in still waits")
    by: Literal["", "orch", "claude"] = Field(
        default="", description="Who runs this sign-in: Orch Studio or Claude Code"
    )
    redirect: str = Field(default="", description="Where the browser comes back to (Orch Studio's own sign-in)")


class McpListOut(BaseModel):
    servers: list[McpServerOut]
    counts: McpCountsOut
    added: str | None = None
    next: Literal["login", "ready"] | None = Field(default=None, description="After adding: sign in, or ready")
    login: McpLoginOut | None = None


class McpInputOut(BaseModel):
    id: str
    prompt: str
    type: Literal["secret", "string"]
    required: bool


class McpCatalogItemOut(BaseModel):
    id: str
    name: str
    description: str
    category: Literal["code", "tasks", "docs", "data", "design", "monitoring", "browser", "other"]
    publisher: str = ""
    website: str = ""
    icon: str = Field(default="", description="Simple Icons slug of the service (catalog entries)")
    iconData: str = Field(default="", description="data: URI of the icon the MCP registry gives, cached by orch serve")
    official: bool = False
    source: Literal["catalog", "registry"] = "catalog"
    version: str = ""
    transport: Literal["stdio", "http", "sse"]
    address: str
    oauth: bool = Field(description="Whether the server asks for a sign-in in the browser")
    oauthClient: bool = Field(default=False, description="The service signs in only an app the developer registered")
    redirect: str = Field(default="", description="Orch Studio's sign-in return address, to register that app with")
    setupUrl: str = Field(default="", description="Where the developer registers that app")
    inputs: list[McpInputOut] = Field(description="Values asked when adding; secrets go to the system keychain")
    vars: list[str]
    added: bool
    status: str = ""


class McpCatalogOut(BaseModel):
    items: list[McpCatalogItemOut]
    next: str = Field(default="", description="Cursor of the next page (registry search)")


class McpKeyIn(BaseModel):
    name: str = Field(description="Variable or header the server reads, e.g. DATABASE_URL or Authorization")
    var: str = Field(description="Environment variable that holds the value, e.g. ORCH_MCP_PG_URL")


class McpAddBody(BaseModel):
    name: str = ""
    scope: Literal["project", "local", "user"] = "project"
    catalog: str = Field(default="", description="Catalog id; when set, the catalog entry fills the connection")
    registry: str = Field(default="", description="Name in the MCP registry, e.g. io.github.owner/server")
    values: dict[str, str] = Field(
        default_factory=dict,
        description="Values the entry asks for, by input id; secrets go to the system keychain, never to a file",
    )
    transport: Literal["stdio", "http", "sse"] = "stdio"
    command: str = ""
    args: list[str] = Field(default_factory=list)
    url: str = ""
    env: dict[str, str] = Field(default_factory=dict, description="Plain settings; secrets go in keys")
    headers: dict[str, str] = Field(default_factory=dict, description="Plain headers; secrets go in keys")
    keys: list[McpKeyIn] = Field(default_factory=list)
    test: bool = Field(default=True, description="Test the connection right after adding")


class McpEnableBody(BaseModel):
    enabled: bool


class McpSecretBody(BaseModel):
    var: str = Field(description="The ${VARIABLE} the server reads")
    value: str = Field(description="Its value; kept in the system keychain, never in a file")


class McpRemoveBody(BaseModel):
    forget_secrets: bool = Field(
        default=False, description="Also delete its keys from the keychain if nothing else reads them"
    )


class McpToolBody(BaseModel):
    tool: str
    allowed: bool


class McpIconsOut(BaseModel):
    icons: dict[str, str] = Field(description="data: URI by catalog id, for services Simple Icons has no logo of")


class McpPluginServerOut(BaseModel):
    name: str
    address: str
    remote: bool


class McpPluginOut(BaseModel):
    id: str = Field(description="name@marketplace, as claude plugin install takes it")
    name: str
    marketplace: str
    description: str = ""
    version: str = ""
    author: str = ""
    category: str = ""
    iconData: str = Field(default="", description="data: URI of the logo the plugin ships")
    installed: bool
    scope: str = ""
    known: bool = Field(
        description="Whether its contents are known before installing (a plugin inside the marketplace)"
    )
    mcp: list[McpPluginServerOut]
    skills: list[str]
    commands: list[str]
    agents: list[str]
    hooks: list[str] = Field(description="Events its hooks run on: they run commands on the developer's machine")


class McpMarketplaceOut(BaseModel):
    name: str
    source: str
    plugins: int


class McpPluginsOut(BaseModel):
    marketplaces: list[McpMarketplaceOut]
    items: list[McpPluginOut]


class McpPluginBody(BaseModel):
    plugin: str = Field(default="", description="name@marketplace")
    scope: Literal["user", "project"] = "user"
    source: str = Field(default="", description="A marketplace to add: owner/repo or an https git address")


class McpLoginBody(BaseModel):
    mode: Literal["browser", "link"] = Field(
        default="browser", description="browser: the browser opens here; link: a link for another computer"
    )
    via: Literal["", "claude"] = Field(
        default="", description="claude: sign in through Claude Code even when Orch Studio could sign in itself"
    )


class McpPasteBody(BaseModel):
    url: str = Field(description="The whole address the other computer's browser ended on")


class RagSourceSummaryOut(BaseModel):
    id: str
    kind: str
    name: str
    enabled: bool = True
    path: str = ""
    schedule: str = "manual"
    url: str = ""
    dsnEnv: str = ""
    query: str = ""
    branch: str = ""
    accessList: list[str] = Field(default_factory=list)
    lastRunAt: str = ""
    lastError: str = ""
    files: int = 0
    chunks: int = 0
    lastRun: dict[str, Any] = Field(default_factory=dict)


class RagCheckOut(BaseModel):
    key: str
    name: str
    ok: bool
    detail: str
    fix: str = ""
    required: bool = False
    scope: str = "repo"
    how: str = "manual"
    fixed: str = ""
    nameKey: str = ""
    detailKey: str = ""
    detailParams: dict[str, Any] = Field(default_factory=dict)


class RagDoctorOut(BaseModel):
    ok: bool
    checks: list[RagCheckOut]
    pending: int = 0


class RagStatusOut(BaseModel):
    enabled: bool = False
    searchMode: Literal["local", "hybrid"] = "local"
    embeddingsProvider: str = ""
    rerankerEnabled: bool = False
    files: int = 0
    chunks: int = 0
    indexBytes: int = 0
    updatedAt: str = ""
    sources: list[RagSourceSummaryOut] = Field(default_factory=list)
    openGaps: int = 0
    lastRun: dict[str, Any] = Field(default_factory=dict)
    doctor: RagDoctorOut | None = None
    indexedPaths: list[str] = Field(default_factory=list)
    runs: list[dict[str, Any]] = Field(default_factory=list)
    added: dict[str, Any] | None = None


class RagSearchHitOut(BaseModel):
    text: str
    score: float
    source_id: str
    path: str
    line_start: int
    line_end: int
    title: str
    kind: str
    chunk_id: str = ""


class RagSearchOut(BaseModel):
    query: str
    hits: list[RagSearchHitOut]


class RagSourceIn(BaseModel):
    id: str = ""
    kind: str = "folder"
    name: str = ""
    path: str = ""
    enabled: bool = True
    schedule: str = "manual"
    url: str = ""
    dsnEnv: str = ""
    query: str = ""
    branch: str = ""
    mcpServer: str = ""
    mcp: str = ""
    tools: list[str] | str = Field(default_factory=list)
    toolArgs: dict[str, Any] = Field(default_factory=dict)
    accessList: list[str] | str = Field(default_factory=list)
    access: list[str] | str = Field(default_factory=list)


class RagDocumentBody(BaseModel):
    filename: str = "document.txt"
    text: str = ""
    content: str = ""
    source_id: str = ""
    sourceId: str = ""
    accessList: list[str] | str = Field(default_factory=list)
    access: list[str] | str = Field(default_factory=list)


class RagIngestBody(BaseModel):
    source_id: str = ""
    sourceId: str = ""
    upsert: list[dict[str, Any]] = Field(default_factory=list)
    documents: list[dict[str, Any]] = Field(default_factory=list)
    delete: list[Any] = Field(default_factory=list)
    deletes: list[Any] = Field(default_factory=list)


class RagExposeConfigOut(BaseModel):
    enabled: bool = False
    transport: Literal["stdio", "http"] = "stdio"
    host: str = "127.0.0.1"
    port: int = 8765
    tokenEnv: str = ""


class RagExposeSnippetsOut(BaseModel):
    claudeDesktopStdio: dict[str, Any] = Field(default_factory=dict)
    claudeDesktopHttp: dict[str, Any] = Field(default_factory=dict)
    claudeCodeStdio: dict[str, Any] = Field(default_factory=dict)
    claudeCodeHttp: dict[str, Any] = Field(default_factory=dict)


class RagExposeOut(BaseModel):
    internalRagEnabled: bool = True
    expose: RagExposeConfigOut
    tokenEnv: str = ""
    tokenStored: bool = False
    tokenSet: bool = False
    snippets: RagExposeSnippetsOut
    doctorCheck: dict[str, Any] | None = None
    rotatedToken: str = ""


class RagExposeBody(BaseModel):
    enabled: bool | None = None
    transport: Literal["stdio", "http"] | None = None
    host: str | None = None
    port: int | None = None
    tokenEnv: str | None = None
    rotateToken: bool = False


class RagGapOut(BaseModel):
    id: str
    query: str
    reason: str
    status: str
    created_at: str
    resolved_at: str = ""
    note: str = ""


class RagGapsOut(BaseModel):
    gaps: list[RagGapOut]


class RagGapBody(BaseModel):
    id: str = ""
    query: str = ""
    reason: str = ""
    status: str = "resolved"
    note: str = ""


class RagGlobalScaffoldBody(BaseModel):
    parentPath: str = ""
    registerProject: bool = False
    target: str = "rag-service"
    lang: Literal["python", "java"] = "python"
    engine: Literal["plain", "framework"] = "plain"
    embeddings: Literal["voyage", "openai", "ollama"] = "voyage"
    sources: list[str] = Field(default_factory=lambda: ["folder"])
    exposeMcp: bool = True
    reranker: bool = False
    createCard: bool = False


class RagScaffoldBody(BaseModel):
    target: str = "rag-service"
    lang: Literal["python", "java"] = "python"
    engine: Literal["plain", "framework"] = "plain"
    embeddings: Literal["voyage", "openai", "ollama"] = "voyage"
    sources: list[str] = Field(default_factory=lambda: ["folder"])
    exposeMcp: bool = True
    reranker: bool = False
    createCard: bool = False


class RagScaffoldDoctorOut(BaseModel):
    ok: bool
    checks: list[RagCheckOut]


class RagScaffoldOut(BaseModel):
    target: str
    targetPath: str
    deliverablePath: str = ""
    files: list[str]
    lang: str
    engine: str
    embeddings: str
    exposeMcp: bool
    reranker: bool
    sources: list[str]
    snippets: RagExposeSnippetsOut
    doctor: RagScaffoldDoctorOut
    cardId: str | None = None
    project: dict[str, Any] | None = None
