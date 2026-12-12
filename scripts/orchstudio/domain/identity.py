"""Who is working: the developer and the terminal (client) every record is attributed to.

A developer is the same on every machine: the id is the git e-mail, lower case, and the name is git's user.name. Both
always come from git, never from the operating-system account: without a git e-mail there is no developer, and orch doctor
blocks the flow until there is one. The login and the machine only describe the terminal (client), and each
installation of orch is a client with its own random id. Records carry both ids and an id of
their own (uid), so a central database can later merge the records of every client without duplicates.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass


def developer_id(email: str) -> str:
    """The git e-mail, lower case; empty when git has none."""
    return (email or "").strip().lower()


@dataclass(frozen=True)
class Identity:
    user: str       # the developer: the git e-mail (empty while git has none)
    name: str       # git user.name
    email: str      # git user.email
    login: str      # the operating-system account
    host: str       # the machine
    client: str     # this installation (random, created once)
    since: str      # when it was recorded

    @property
    def from_git(self) -> bool:
        return bool(self.user)

    def stamp(self) -> dict:
        return {"user": self.user, "client": self.client}

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "Identity":
        return cls(**{k: str(data.get(k) or "") for k in cls.__dataclass_fields__})


def register(team: dict, identity: Identity) -> bool:
    """Adds the developer and the client to the team record ({"users": {...}, "clients": {...}}); True when it changed.
    A developer already there keeps the first record, except a name that was missing."""
    if not identity.user:
        return False   # nobody to record until git has an e-mail
    users, clients = team.setdefault("users", {}), team.setdefault("clients", {})
    changed = False
    developer = users.get(identity.user)
    if developer is None:
        users[identity.user] = {"name": identity.name, "email": identity.email, "since": identity.since}
        changed = True
    elif identity.name and developer.get("name") != identity.name:
        developer["name"] = identity.name   # git is the source: a new user.name is the developer's name now
        changed = True
    if clients.get(identity.client, {}).get("user") != identity.user:
        clients[identity.client] = {"user": identity.user, "login": identity.login, "host": identity.host,
                                    "since": identity.since}
        changed = True
    return changed
