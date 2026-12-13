"""Adapters for the project management tool (the tracker) where the cards live.

The flow does not depend on a tool: `tracker.kind` in .orch/config.json picks the adapter and the credentials come
from environment variables (masked CI/CD variables), never from the repository.

- none: no tracker. orch works the same; the card number is just the task id.
- redmine: Redmine and Easy Redmine (REST API, key in X-Redmine-API-Key).
- gitlab: GitLab Issues of one project (tracker.project), PRIVATE-TOKEN.
- jira: Jira Cloud or Data Center (REST API v2). With ORCH_TRACKER_USER, basic auth user:token; otherwise Bearer.

Each adapter answers card(id) -> {"subject", "kind"} and update(id, notes, status, attachments).
`status` is whatever tracker.status_by_stage maps the stage to: a status id (Redmine), a transition id (Jira)
or a label (GitLab).
"""

from __future__ import annotations

import base64
import json
import uuid
from pathlib import Path
from urllib.parse import quote, urlencode

from ..application.errors import ConfigurationError
from .http import Fetch, fetch_json

KINDS = ("none", "redmine", "gitlab", "jira")


def multipart(field: str, path: Path) -> tuple[bytes, str]:
    boundary = uuid.uuid4().hex
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="{path.name}"\r\n'
        "Content-Type: text/markdown\r\n\r\n"
    ).encode()
    return head + path.read_bytes() + f"\r\n--{boundary}--\r\n".encode(), f"multipart/form-data; boundary={boundary}"


class RedmineTracker:
    def __init__(self, base_url: str, token: str, fetch: Fetch = fetch_json):
        self._base, self._headers, self._fetch = base_url.rstrip("/"), {"X-Redmine-API-Key": token}, fetch

    def card(self, issue_id: str) -> dict:
        issue = self._fetch(f"{self._base}/issues/{issue_id}.json", self._headers, None, None).get("issue", {})
        return {"subject": issue.get("subject", ""), "kind": (issue.get("tracker") or {}).get("name", "")}

    def search(self, query: str, *, open_only: bool = True, limit: int = 25) -> list[dict]:
        if not (query or "").strip():
            return []
        params: dict[str, str | int] = {"subject": f"~{query.strip()}", "limit": limit}
        if open_only:
            params["status_id"] = "open"
        url = f"{self._base}/issues.json?{urlencode(params)}"
        issues = self._fetch(url, self._headers, None, None).get("issues") or []
        return [
            {
                "id": str(item.get("id", "")),
                "key": str(item.get("id", "")),
                "title": str(item.get("subject") or ""),
                "kind": (item.get("tracker") or {}).get("name", ""),
            }
            for item in issues
            if item.get("id")
        ]

    def update(self, issue_id: str, notes: str, status, attachments: list[Path]) -> None:
        uploads = []
        for path in attachments:
            response = self._fetch(
                f"{self._base}/uploads.json?filename={path.name}",
                {**self._headers, "Content-Type": "application/octet-stream"},
                path.read_bytes(),
                "POST",
            )
            uploads.append(
                {"token": response["upload"]["token"], "filename": path.name, "content_type": "text/markdown"}
            )
        issue = {"notes": notes}
        if status:
            issue["status_id"] = status
        if uploads:
            issue["uploads"] = uploads
        self._fetch(
            f"{self._base}/issues/{issue_id}.json",
            {**self._headers, "Content-Type": "application/json"},
            json.dumps({"issue": issue}).encode("utf-8"),
            "PUT",
        )


class GitLabIssuesTracker:
    def __init__(self, base_url: str, token: str, project: str, fetch: Fetch = fetch_json):
        if not project:
            raise ConfigurationError("tracker.project is required for GitLab Issues (id or group/project path)")
        self._api = f"{base_url.rstrip('/')}/api/v4/projects/{quote(str(project), safe='')}"
        self._headers, self._fetch = {"PRIVATE-TOKEN": token}, fetch

    def card(self, issue_id: str) -> dict:
        issue = self._fetch(f"{self._api}/issues/{issue_id}", self._headers, None, None)
        return {"subject": issue.get("title", ""), "kind": ",".join(issue.get("labels") or [])}

    def search(self, query: str, *, open_only: bool = True, limit: int = 25) -> list[dict]:
        if not (query or "").strip():
            return []
        params: dict[str, str | int] = {"search": query.strip(), "per_page": limit}
        if open_only:
            params["state"] = "opened"
        url = f"{self._api}/issues?{urlencode(params)}"
        issues = self._fetch(url, self._headers, None, None)
        if not isinstance(issues, list):
            return []
        return [
            {
                "id": str(item.get("iid", "")),
                "key": str(item.get("iid", "")),
                "title": str(item.get("title") or ""),
                "kind": ",".join(item.get("labels") or []),
            }
            for item in issues
            if item.get("iid")
        ]

    def update(self, issue_id: str, notes: str, status, attachments: list[Path]) -> None:
        links = []
        for path in attachments:
            body, content_type = multipart("file", path)
            response = self._fetch(
                f"{self._api}/uploads", {**self._headers, "Content-Type": content_type}, body, "POST"
            )
            links.append(response.get("markdown") or path.name)
        text = notes + ("\n\n" + "\n".join(links) if links else "")
        json_headers = {**self._headers, "Content-Type": "application/json"}
        self._fetch(f"{self._api}/issues/{issue_id}/notes", json_headers, json.dumps({"body": text}).encode(), "POST")
        if status:
            self._fetch(
                f"{self._api}/issues/{issue_id}", json_headers, json.dumps({"add_labels": str(status)}).encode(), "PUT"
            )


class JiraTracker:
    def __init__(self, base_url: str, token: str, user: str | None = None, fetch: Fetch = fetch_json):
        self._api = f"{base_url.rstrip('/')}/rest/api/2/issue"
        if user:
            auth = "Basic " + base64.b64encode(f"{user}:{token}".encode()).decode()
        else:
            auth = f"Bearer {token}"
        self._headers, self._fetch = {"Authorization": auth, "Accept": "application/json"}, fetch

    def card(self, issue_id: str) -> dict:
        fields = self._fetch(f"{self._api}/{issue_id}?fields=summary,issuetype", self._headers, None, None).get(
            "fields", {}
        )
        return {"subject": fields.get("summary", ""), "kind": (fields.get("issuetype") or {}).get("name", "")}

    def search(self, query: str, *, open_only: bool = True, limit: int = 25) -> list[dict]:
        if not (query or "").strip():
            return []
        q = query.strip().replace('"', '\\"')
        jql = f'summary ~ "{q}"'
        if open_only:
            jql += ' AND statusCategory != Done'
        jql += " ORDER BY updated DESC"
        url = f"{self._api.replace('/issue', '/search')}?{urlencode({'jql': jql, 'maxResults': limit, 'fields': 'summary,issuetype'})}"
        issues = self._fetch(url, self._headers, None, None).get("issues") or []
        return [
            {
                "id": str(item.get("key", "")),
                "key": str(item.get("key", "")),
                "title": str((item.get("fields") or {}).get("summary") or ""),
                "kind": ((item.get("fields") or {}).get("issuetype") or {}).get("name", ""),
            }
            for item in issues
            if item.get("key")
        ]

    def update(self, issue_id: str, notes: str, status, attachments: list[Path]) -> None:
        json_headers = {**self._headers, "Content-Type": "application/json"}
        self._fetch(f"{self._api}/{issue_id}/comment", json_headers, json.dumps({"body": notes}).encode(), "POST")
        for path in attachments:
            body, content_type = multipart("file", path)
            self._fetch(
                f"{self._api}/{issue_id}/attachments",
                {**self._headers, "Content-Type": content_type, "X-Atlassian-Token": "no-check"},
                body,
                "POST",
            )
        if status:
            self._fetch(
                f"{self._api}/{issue_id}/transitions",
                json_headers,
                json.dumps({"transition": {"id": str(status)}}).encode(),
                "POST",
            )


def build_tracker(cfg: dict, env: dict, fetch: Fetch = fetch_json):
    """The configured adapter, or None when there is no tracker or its credentials are not set."""
    kind = cfg.get("kind") or "none"
    if kind not in KINDS:
        raise ConfigurationError(f"tracker.kind must be one of {', '.join(KINDS)}")
    url, token = env.get(cfg.get("url_env", "")), env.get(cfg.get("token_env", ""))
    if kind == "none" or not url or not token:
        return None
    if kind == "redmine":
        return RedmineTracker(url, token, fetch)
    if kind == "gitlab":
        return GitLabIssuesTracker(url, token, cfg.get("project", ""), fetch)
    return JiraTracker(url, token, env.get(cfg.get("user_env", "")), fetch)
