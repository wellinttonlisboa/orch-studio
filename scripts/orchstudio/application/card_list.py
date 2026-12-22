"""The cards of a project as a list page: filters, search, sort, pagination and the counts of every filter.

The board (every card of a project) is built elsewhere; this module only narrows it down, so the browser never filters or
pages a list on its own. A card has one "status" (what it needs from you now), one "column" in each grouping of the
board and one owner (who created it).
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .errors import CodedError

STATUSES = ("you", "bad", "agent", "ok", "idle")
TYPES = ("feature", "bug", "hotfix")
SCOPES = ("mine", "all")
GROUPS = ("state", "type")
STATE_COLUMNS = ("agent", "you", "waiting", "homolog", "done")
SORTS = ("id", "title", "updated", "cost")
ORDERS = ("asc", "desc")
DEFAULT_PAGE_SIZE = 30
MAX_PAGE_SIZE = 200

INVALID_PARAM = "api.error.invalid_param"


@dataclass(frozen=True)
class CardListQuery:
    q: str = ""
    status: tuple[str, ...] = ()
    types: tuple[str, ...] = ()
    owners: tuple[str, ...] = ()
    scope: str = "all"
    group: str = "state"
    column: str = ""
    sort: str = "id"
    order: str = "asc"
    page: int = 1
    page_size: int = DEFAULT_PAGE_SIZE
    me: str = field(default="", compare=False)


def status_of(card: dict) -> str:
    """What the card needs now: a decision from you, an error, an agent working, shipped, or nothing."""
    situation = card.get("situation")
    if situation == "blocked":
        return "bad"
    if situation == "you" and card.get("gate"):
        return "you"
    if situation == "agent":
        return "agent"
    if situation == "done":
        return "ok"
    return "idle"


def column_of(card: dict, group: str) -> str:
    if group == "type":
        return str(card.get("type") or "")
    situation = card.get("situation")
    if situation == "done":
        return "done"
    if card.get("phase") == "homolog":
        return "homolog"
    if situation in ("you", "blocked"):
        return "you"
    if situation == "agent":
        return "agent"
    return "waiting"


def owner_of(card: dict) -> str:
    """Git e-mail of who owns the card (lowercase). Prefers summary.owner; facts.createdBy may be a display name."""
    top = str(card.get("owner") or "").strip().lower()
    if top:
        return top
    facts = card.get("facts") or {}
    by = str(facts.get("createdBy") or "").strip().lower()
    return by if "@" in by else ""


def _words(raw: str, param: str, allowed: tuple[str, ...] | None = None) -> tuple[str, ...]:
    out: list[str] = []
    for part in (raw or "").split(","):
        value = part.strip()
        if not value:
            continue
        if allowed is not None and value not in allowed:
            raise CodedError(INVALID_PARAM, {"param": param, "value": value})
        if value not in out:
            out.append(value)
    return tuple(out)


def _choice(raw: str, param: str, allowed: tuple[str, ...], default: str) -> str:
    value = (raw or "").strip() or default
    if value not in allowed:
        raise CodedError(INVALID_PARAM, {"param": param, "value": value})
    return value


def _number(raw: str, param: str, default: int, low: int, high: int) -> int:
    text = (raw or "").strip()
    if not text:
        return default
    try:
        value = int(text)
    except ValueError as error:
        raise CodedError(INVALID_PARAM, {"param": param, "value": text}) from error
    if not low <= value <= high:
        raise CodedError(INVALID_PARAM, {"param": param, "value": text})
    return value


def parse_card_list_query(query: dict[str, str], me: str = "") -> CardListQuery:
    """The query string of GET /api/projects/{pid}/cards. Lists are comma separated; an unknown value is an error."""
    group = _choice(query.get("group", ""), "group", GROUPS, "state")
    columns = STATE_COLUMNS if group == "state" else TYPES
    return CardListQuery(
        q=(query.get("q") or "").strip(),
        status=_words(query.get("status", ""), "status", STATUSES),
        types=_words(query.get("type", ""), "type", TYPES),
        owners=tuple(o.lower() for o in _words(query.get("owner", ""), "owner")),
        scope=_choice(query.get("scope", ""), "scope", SCOPES, "all"),
        group=group,
        column=_choice(query.get("column", ""), "column", ("", *columns), ""),
        sort=_choice(query.get("sort", ""), "sort", SORTS, "id"),
        order=_choice(query.get("order", ""), "order", ORDERS, "asc"),
        page=_number(query.get("page", ""), "page", 1, 1, 100_000),
        page_size=_number(query.get("pageSize", ""), "pageSize", DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
        me=me.strip().lower(),
    )


def _matches(card: dict, query: CardListQuery, *, skip: tuple[str, ...] = ()) -> bool:
    """Whether a card passes every filter of the query except the ones named in skip (used for the counts)."""
    owner = owner_of(card)
    text = f"{card.get('id', '')} {card.get('title', '')}".lower()
    checks = (
        (not query.q or query.q.lower() in text),
        (not query.types or card.get("type") in query.types),
        (not query.owners or owner in query.owners),
        ("scope" in skip or query.scope != "mine" or (bool(query.me) and owner == query.me)),
        ("status" in skip or not query.status or status_of(card) in query.status),
        ("column" in skip or not query.column or column_of(card, query.group) == query.column),
    )
    return all(checks)


def _sorted(cards: list[dict], query: CardListQuery) -> list[dict]:
    if query.sort == "id":
        keyed = sorted(cards, key=lambda c: str(c.get("id", "")))
    elif query.sort == "title":
        keyed = sorted(cards, key=lambda c: str(c.get("title", "")).lower())
    elif query.sort == "cost":
        keyed = sorted(cards, key=lambda c: float(c.get("cost") or 0))
    else:
        keyed = sorted(cards, key=lambda c: str(c.get("updatedAt") or ""))
    return keyed[::-1] if query.order == "desc" else keyed


def list_cards(board: list[dict], query: CardListQuery) -> dict:
    """One page of the cards that pass the filters, with the total and the count each filter would show."""
    matching = [c for c in board if _matches(c, query)]
    page_cards = _sorted(matching, query)
    start = (query.page - 1) * query.page_size

    status_pool = [c for c in board if _matches(c, query, skip=("status", "column"))]
    status_counts = {"all": len(status_pool), **{s: 0 for s in STATUSES}}
    for card in status_pool:
        status_counts[status_of(card)] += 1

    scope_pool = [c for c in board if _matches(c, query, skip=("scope", "status", "column"))]
    mine = sum(1 for c in scope_pool if query.me and owner_of(c) == query.me)

    columns = STATE_COLUMNS if query.group == "state" else TYPES
    column_counts = {key: 0 for key in columns}
    for card in (c for c in board if _matches(c, query, skip=("column",))):
        key = column_of(card, query.group)
        if key in column_counts:
            column_counts[key] += 1

    peers = {"you": 0, "bad": 0}  # what the rest of the team has, whatever the filters (a note under the list)
    for card in board:
        status = status_of(card)
        if status in peers and (not query.me or owner_of(card) != query.me):
            peers[status] += 1

    return {
        "items": page_cards[start : start + query.page_size],
        "total": len(matching),
        "page": query.page,
        "pageSize": query.page_size,
        "counts": {
            "status": status_counts,
            "scope": {"mine": mine, "all": len(scope_pool)},
            "columns": column_counts,
            "peers": peers,
        },
    }
