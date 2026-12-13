"""The developer's profile: name and e-mail live in git (orch only reads and, when asked, writes git config), the
avatar lives in this terminal's database."""

from __future__ import annotations

import base64
import re

from ..errors import FlowError

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
AVATAR_TYPES = {"image/png": b"\x89PNG", "image/jpeg": b"\xff\xd8\xff", "image/webp": b"RIFF"}
AVATAR_MAX = 512 * 1024  # the studio sends 256 px; a bigger image is refused, not stored


class Profile:
    def __init__(self, identity, vcs, db, clock):
        self._identity, self._vcs, self._db, self._clock = identity, vcs, db, clock

    def view(self) -> dict:
        me = self._identity.current()
        row = self._db.profile(me.user) or {}
        avatar = row.get("avatar")
        return {
            "user": me.user,
            "name": me.name,
            "email": me.email,
            "login": me.login,
            "host": me.host,
            "client": me.client,
            "since": me.since,
            "fromGit": me.from_git,
            "avatar": f"data:{row['avatar_type']};base64,{base64.b64encode(avatar).decode()}" if avatar else None,
        }

    def change(
        self,
        name: str | None = None,
        email: str | None = None,
        everywhere: bool = True,
        avatar: str | None = None,
        remove_avatar: bool = False,
    ) -> dict:
        me = self._identity.current()
        if name is not None or email is not None:
            name = (name if name is not None else me.name).strip()
            email = (email if email is not None else me.email).strip().lower()
            if not name:
                raise FlowError("the name cannot be empty")
            if not EMAIL.match(email):
                raise FlowError(f"not an e-mail: {email or '(empty)'}")
            try:
                self._vcs.set_user(name, email, everywhere)
            except OSError as error:
                raise FlowError(f"git config: {error}") from error
            me = self._identity.current()
        data, kind = None, None
        if avatar:
            kind, data = decode_avatar(avatar)
        if data is not None or remove_avatar or name is not None:
            if not me.user:
                raise FlowError("git has no user.email yet: set the e-mail first")
            self._db.save_profile(
                me.user, me.name, me.email, self._clock.now(), data, kind, keep_avatar=not remove_avatar
            )
        return self.view()


def decode_avatar(value: str) -> tuple[str, bytes]:
    """A data URL (data:image/png;base64,...) of a PNG, JPEG or WebP image, at most 512 KB."""
    match = re.match(r"^data:(image/[a-z]+);base64,(.+)$", value.strip(), re.S)
    if not match or match.group(1) not in AVATAR_TYPES:
        raise FlowError("the avatar must be a PNG, JPEG or WebP image")
    try:
        data = base64.b64decode(match.group(2), validate=True)
    except ValueError as error:
        raise FlowError("the avatar is not valid base64") from error
    if len(data) > AVATAR_MAX:
        raise FlowError(f"the avatar has {len(data) // 1024} KB; the limit is {AVATAR_MAX // 1024} KB")
    if not data.startswith(AVATAR_TYPES[match.group(1)]):
        raise FlowError("the avatar is not the image its type says")
    return match.group(1), data
