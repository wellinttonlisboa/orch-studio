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
