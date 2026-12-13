"""Pydantic v2 models for OpenAPI (F4a: novos endpoints e campos do resumo de projeto)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class SessionOut(BaseModel):
    version: str
    port: int
    editor: str = ""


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
    unread: bool = True
    href: str


class NotificationsResponse(BaseModel):
    items: list[NotificationItem]
    total: int
    unread: int
    actionUnread: int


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


class ProjectSummaryExtra(BaseModel):
    """Campos novos em GET /api/projects/{pid}/summary (além dos já existentes)."""

    blocked: int = 0
    findingsOpen: int = 0
    lastActivityAt: str = ""
    live: LiveActivity | None = None
    doctorPending: int = 0
