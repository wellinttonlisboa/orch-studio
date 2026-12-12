"""HTTP helpers and the GitLab merge request approvals gateway. Tracker adapters live in trackers.py."""
from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Callable

from ..application.errors import ConfigurationError

Fetch = Callable[[str, dict, bytes | None, str | None], dict]


def fetch_json(url: str, headers: dict, data: bytes | None = None, method: str | None = None) -> dict:
    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read()
        return json.loads(body) if body else {}


class GitLabMergeRequestGateway:
    REQUIRED = ("CI_API_V4_URL", "CI_PROJECT_ID", "CI_MERGE_REQUEST_IID")

    def __init__(self, env: dict, token_env: str, fetch: Fetch = fetch_json):
        missing = [k for k in self.REQUIRED if not env.get(k)] + ([] if env.get(token_env) else [token_env])
        if missing:
            raise ConfigurationError(f"missing environment variables: {', '.join(missing)}")
        self._url = (f"{env['CI_API_V4_URL']}/projects/{env['CI_PROJECT_ID']}"
                     f"/merge_requests/{env['CI_MERGE_REQUEST_IID']}/approvals")
        self._token, self._fetch = env[token_env], fetch

    def approvers(self) -> list[dict]:
        data = self._fetch(self._url, {"PRIVATE-TOKEN": self._token}, None, None)
        return [entry.get("user", {}) for entry in data.get("approved_by", [])]
