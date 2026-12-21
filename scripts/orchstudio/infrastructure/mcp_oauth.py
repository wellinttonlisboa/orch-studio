"""Orch Studio's own OAuth sign-in for remote MCP servers (the MCP authorization spec, OAuth 2.1 with PKCE).

Orch Studio is the OAuth client, the way CompozyOS is: the service's consent page shows "Orch Studio" and the browser
comes back to a fixed loopback address that Orch owns (http://127.0.0.1:47318/api/mcp/oauth/callback), whether Orch
runs as the app or as `orch serve`.

- Discovery: the server's 401 (WWW-Authenticate resource_metadata), its Protected Resource Metadata (RFC 9728), then
  the authorization server's metadata (RFC 8414, or OpenID Connect discovery).
- Client: an app the developer registered with the service (client id and secret typed on the screen), a registration
  made before, or Dynamic Client Registration (RFC 7591) under the name "Orch Studio". A service that offers none of
  these falls back to Claude Code's own sign-in (see mcp_login).
- Tokens: the access and refresh tokens live in the system keychain, in an index of their own (not the one whose
  values go into the agents' environment); ORCH_HOME/mcp-oauth.json keeps what is not secret (issuer, client id,
  expiry, scopes). Claude Code asks for the token on every connection through `headersHelper`
  (`orch mcp token <url>`), so an agent never sees it in its environment and a hand-started `claude` works too.
"""

from __future__ import annotations

import base64
import hashlib
import html
import json
import os
import re
import secrets as pysecrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from ..application.errors import FlowError
from .secrets import SecretStore

CLIENT_NAME = "Orch Studio"
CALLBACK_PATH = "/api/mcp/oauth/callback"
DEFAULT_PORT = 47318
HTTP_TIMEOUT = 20
REFRESH_EARLY = 300  # seconds: a token that ends sooner is renewed before it is handed out
SIGN_IN_TIMEOUT = 600
PROTOCOL = "2025-06-18"


def callback_port(env: dict | None = None) -> int:
    raw = str((env if env is not None else os.environ).get("ORCH_OAUTH_PORT") or "")
    return int(raw) if raw.isdigit() and 0 < int(raw) < 65536 else DEFAULT_PORT


def redirect_uri(port: int) -> str:
    return f"http://127.0.0.1:{port}{CALLBACK_PATH}"


class NoClient(FlowError):
    """The service offers no way for Orch Studio to be its client: no registered app, no Dynamic Client
    Registration. The sign-in goes through Claude Code instead."""


# ---------------------------------------------------------------------------------------------- HTTP
def _request(url: str, *, data: dict | None = None, form: dict | None = None, headers: dict | None = None,
             method: str | None = None) -> tuple[int, dict, dict]:  # fmt: skip
    """(status, headers, json body). Errors with a JSON body come back too; a network error raises FlowError."""
    body = None
    head = {"Accept": "application/json", **(headers or {})}
    if data is not None:
        body = json.dumps(data).encode()
        head["Content-Type"] = "application/json"
    elif form is not None:
        body = urllib.parse.urlencode(form).encode()
        head["Content-Type"] = "application/x-www-form-urlencoded"
    request = urllib.request.Request(url, data=body, method=method or ("POST" if body is not None else "GET"))
    for key, value in head.items():
        request.add_header(key, value)
    try:
        with urllib.request.urlopen(request, timeout=HTTP_TIMEOUT) as response:
            status, raw, got = response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        status, raw, got = error.code, error.read() or b"", dict(error.headers or {})
    except (urllib.error.URLError, OSError) as error:
        raise FlowError(f"{urllib.parse.urlsplit(url).netloc}: {getattr(error, 'reason', error)}") from None
    try:
        parsed = json.loads(raw.decode("utf-8", errors="replace")) if raw else {}
    except ValueError:
        parsed = {}
    return status, {k.lower(): v for k, v in got.items()}, parsed if isinstance(parsed, dict) else {}


def _auth_params(header: str) -> dict:
    """The parameters of a `WWW-Authenticate: Bearer a="b", c="d"` header."""
    return {m.group(1).lower(): m.group(2) or m.group(3) for m in re.finditer(r'(\w+)=(?:"([^"]*)"|([^\s,]+))', header)}


def _well_known(url: str, name: str) -> list[str]:
    """RFC 8414 / 9728 place the well-known segment before the path; a fallback tries the origin alone."""
    parts = urllib.parse.urlsplit(url)
    origin = f"{parts.scheme}://{parts.netloc}"
    path = parts.path.rstrip("/")
    out = [f"{origin}/.well-known/{name}{path}"] if path else []
    return out + [f"{origin}/.well-known/{name}"]


# ---------------------------------------------------------------------------------------------- discovery
@dataclass
class AuthServer:
    issuer: str
    authorization_endpoint: str
    token_endpoint: str
    registration_endpoint: str = ""
    revocation_endpoint: str = ""
    scopes: list[str] = field(default_factory=list)
    methods: list[str] = field(default_factory=list)  # token_endpoint_auth_methods_supported


def discover(resource: str) -> AuthServer:
    """Find the authorization server of an MCP server and read its metadata."""
    status, head, _ = _request(resource, data={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": PROTOCOL, "capabilities": {}, "clientInfo": {"name": "orch-studio", "version": "oauth"}}},
        headers={"Accept": "application/json, text/event-stream", "MCP-Protocol-Version": PROTOCOL})  # fmt: skip
    params = _auth_params(head.get("www-authenticate", "")) if status in (401, 403) else {}
    candidates = ([params["resource_metadata"]] if params.get("resource_metadata") else []) + _well_known(
        resource, "oauth-protected-resource"
    )
    issuers: list[str] = []
    scopes = params.get("scope", "").split()
    for url in candidates:
        code, _, meta = _request(url)
        if code == 200 and meta.get("authorization_servers"):
            issuers = [str(s) for s in meta["authorization_servers"]]
            scopes = scopes or [str(s) for s in meta.get("scopes_supported") or []]
            break
    if not issuers:  # servers before RFC 9728: the authorization server sits on the server's own origin
        parts = urllib.parse.urlsplit(resource)
        issuers = [f"{parts.scheme}://{parts.netloc}"]
    for issuer in issuers:
        for url in [*_well_known(issuer, "oauth-authorization-server"), *_well_known(issuer, "openid-configuration"),
                    issuer.rstrip("/") + "/.well-known/openid-configuration"]:  # fmt: skip
            code, _, meta = _request(url)
            if code == 200 and meta.get("authorization_endpoint") and meta.get("token_endpoint"):
                return AuthServer(
                    str(meta.get("issuer") or issuer),
                    str(meta["authorization_endpoint"]),
                    str(meta["token_endpoint"]),
                    str(meta.get("registration_endpoint") or ""),
                    str(meta.get("revocation_endpoint") or ""),
                    scopes,  # only what the MCP server asks for; the issuer's full list is not ours to ask
                    [str(m) for m in meta.get("token_endpoint_auth_methods_supported") or []],
                )
    raise FlowError(f"{urllib.parse.urlsplit(resource).netloc} does not say where to sign in (no OAuth metadata)")


def pkce() -> tuple[str, str]:
    verifier = pysecrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


# ---------------------------------------------------------------------------------------------- storage
class TokenStore(SecretStore):
    """The keychain, with an index of its own: these values never go into an environment."""

    INDEX = "mcp-oauth-secrets.json"


def _slot(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:12].upper()


class OAuthStore:
    """What is not secret in ORCH_HOME/mcp-oauth.json; tokens and client secrets in the keychain."""

    FILE = "mcp-oauth.json"

    def __init__(self, home: Path, env: dict | None = None):
        self._home = home
        self.tokens = TokenStore(home, env)
        self._lock = threading.Lock()

    def _read(self) -> dict:
        try:
            data = json.loads((self._home / self.FILE).read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            return {}

    def _write(self, data: dict) -> None:
        self._home.mkdir(parents=True, exist_ok=True)
        path = self._home / self.FILE
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        try:
            tmp.chmod(0o600)
        except OSError:
            pass
        os.replace(tmp, path)

    def _update(self, section: str, key: str, value: dict | None) -> None:
        with self._lock:
            data = self._read()
            part = dict(data.get(section) or {})
            if value is None:
                part.pop(key, None)
            else:
                part[key] = value
            data[section] = part
            self._write(data)

    # -- apps the developer registered, by server address
    def set_app(self, resource: str, client_id: str, client_secret: str) -> None:
        name = f"ORCH_OAUTH_APP_{_slot(resource)}"
        if client_secret:
            self.tokens.set(name, client_secret)
        self._update("apps", resource, {"client_id": client_id, "secret": name if client_secret else ""})

    def app(self, resource: str) -> dict | None:
        found = (self._read().get("apps") or {}).get(resource)
        if not found:
            return None
        secret = self.tokens.get(found.get("secret") or "") if found.get("secret") else ""
        return {"client_id": found["client_id"], "client_secret": secret, "secret_name": found.get("secret") or ""}

    def forget_app(self, resource: str) -> None:
        found = (self._read().get("apps") or {}).get(resource) or {}
        if found.get("secret"):
            self.tokens.delete(found["secret"])
        self._update("apps", resource, None)

    # -- registrations made by Dynamic Client Registration, by issuer and redirect address
    def registration(self, issuer: str, redirect: str) -> dict | None:
        found = (self._read().get("registrations") or {}).get(f"{issuer} {redirect}")
        if not found:
            return None
        secret = self.tokens.get(found.get("secret") or "") if found.get("secret") else ""
        return {**found, "client_secret": secret}

    def save_registration(self, issuer: str, redirect: str, reg: dict) -> None:
        key = f"{issuer} {redirect}"
        name = ""
        if reg.get("client_secret"):
            name = f"ORCH_OAUTH_REG_{_slot(key)}"
            self.tokens.set(name, str(reg["client_secret"]))
        keep = {k: reg[k] for k in ("client_id", "token_endpoint_auth_method", "registration_client_uri") if reg.get(k)}
        self._update("registrations", key, {**keep, "secret": name, "createdAt": int(time.time())})

    # -- sessions (a signed-in server), by server address
    def session(self, resource: str) -> dict | None:
        return (self._read().get("sessions") or {}).get(resource)

    def save_session(self, resource: str, server: AuthServer, client: dict, token: dict, redirect: str) -> dict:
        slot = _slot(resource)
        access = str(token.get("access_token") or "")
        if not access:
            raise FlowError("the service sent no access token")
        self.tokens.set(f"ORCH_OAUTH_{slot}_ACCESS", access)
        if token.get("refresh_token"):
            self.tokens.set(f"ORCH_OAUTH_{slot}_REFRESH", str(token["refresh_token"]))
        previous = self.session(resource) or {}
        meta = {
            "issuer": server.issuer,
            "tokenEndpoint": server.token_endpoint,
            "revocationEndpoint": server.revocation_endpoint,
            "clientId": client["client_id"],
            "clientSecret": client.get("secret_name", ""),
            "authMethod": client.get("method", "none"),
            "redirect": redirect,
            "scope": str(token.get("scope") or previous.get("scope") or ""),
            "expiresAt": int(time.time()) + int(token.get("expires_in") or 3600),
            "signedInAt": previous.get("signedInAt") or int(time.time()),
            "refreshedAt": int(time.time()),
        }
        self._update("sessions", resource, meta)
        return meta

    def access(self, resource: str) -> str:
        return self.tokens.get(f"ORCH_OAUTH_{_slot(resource)}_ACCESS")

    def refresh_token(self, resource: str) -> str:
        return self.tokens.get(f"ORCH_OAUTH_{_slot(resource)}_REFRESH")

    def forget_session(self, resource: str) -> None:
        slot = _slot(resource)
        self.tokens.delete(f"ORCH_OAUTH_{slot}_ACCESS")
        self.tokens.delete(f"ORCH_OAUTH_{slot}_REFRESH")
        self._update("sessions", resource, None)


# ---------------------------------------------------------------------------------------------- the client
class OAuthClient:
    def __init__(self, store: OAuthStore, env: dict | None = None):
        self.store = store
        self.env = env if env is not None else os.environ
        self._refresh_lock = threading.Lock()

    @property
    def redirect(self) -> str:
        return redirect_uri(callback_port(self.env))

    def client_for(self, resource: str, server: AuthServer) -> dict:
        """The client Orch Studio is for this service: the developer's app, a registration made before, or a new
        one by Dynamic Client Registration."""
        app = self.store.app(resource)
        if app:
            method = "none"
            if app["client_secret"]:
                basic_only = "client_secret_basic" in server.methods and "client_secret_post" not in server.methods
                method = "client_secret_basic" if basic_only else "client_secret_post"
            return {**app, "method": method}
        reg = self.store.registration(server.issuer, self.redirect)
        if reg is None:
            if not server.registration_endpoint:
                raise NoClient(f"{server.issuer} takes no client registration and no app is set for it")
            status, _, body = _request(server.registration_endpoint, data={
                "client_name": CLIENT_NAME,
                "redirect_uris": [self.redirect],
                "grant_types": ["authorization_code", "refresh_token"],
                "response_types": ["code"],
                "token_endpoint_auth_method": "none",
            })  # fmt: skip
            if status not in (200, 201) or not body.get("client_id"):
                detail = body.get("error_description") or body.get("error") or f"HTTP {status}"
                raise NoClient(f"{server.issuer} refused to register Orch Studio: {detail}")
            self.store.save_registration(server.issuer, self.redirect, body)
            reg = self.store.registration(server.issuer, self.redirect) or {}
        secret = str(reg.get("client_secret") or "")
        method = str(reg.get("token_endpoint_auth_method") or ("client_secret_post" if secret else "none"))
        return {"client_id": reg["client_id"], "client_secret": secret, "method": method,
                "secret_name": str(reg.get("secret") or "")}  # fmt: skip

    @staticmethod
    def authorize_url(
        server: AuthServer, client: dict, redirect: str, challenge: str, state: str, resource: str
    ) -> str:
        query = {
            "response_type": "code",
            "client_id": client["client_id"],
            "redirect_uri": redirect,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": state,
            "resource": resource,
        }
        if server.scopes:
            query["scope"] = " ".join(server.scopes)
        joiner = "&" if "?" in server.authorization_endpoint else "?"
        return server.authorization_endpoint + joiner + urllib.parse.urlencode(query)

    @staticmethod
    def _client_auth(client: dict, form: dict) -> dict:
        headers = {}
        if client.get("method") == "client_secret_basic" and client.get("client_secret"):
            raw = f"{urllib.parse.quote(client['client_id'])}:{urllib.parse.quote(client['client_secret'])}"
            headers["Authorization"] = "Basic " + base64.b64encode(raw.encode()).decode()
        else:
            form["client_id"] = client["client_id"]
            if client.get("client_secret") and client.get("method") != "none":
                form["client_secret"] = client["client_secret"]
        return headers

    def exchange(
        self, token_endpoint: str, client: dict, code: str, verifier: str, redirect: str, resource: str
    ) -> dict:
        form = {"grant_type": "authorization_code", "code": code, "code_verifier": verifier,
                "redirect_uri": redirect, "resource": resource}  # fmt: skip
        headers = self._client_auth(client, form)
        status, _, body = _request(token_endpoint, form=form, headers=headers)
        if status != 200 or not body.get("access_token"):
            detail = body.get("error_description") or body.get("error") or status
            raise FlowError(f"the service refused the sign-in: {detail}")
        return body

    def _session_client(self, meta: dict) -> dict:
        name = str(meta.get("clientSecret") or "")
        secret = self.store.tokens.get(name) if name else ""
        return {"client_id": meta["clientId"], "client_secret": secret, "method": meta.get("authMethod") or "none",
                "secret_name": name}  # fmt: skip

    def token(self, resource: str) -> str:
        """A valid access token for this server, renewed first when it ends within five minutes; "" when the
        developer has to sign in again."""
        with self._refresh_lock:
            meta = self.store.session(resource)
            if not meta:
                return ""
            access = self.store.access(resource)
            left = int(meta.get("expiresAt") or 0) - time.time()
            if access and left > REFRESH_EARLY:
                return access
            refresh = self.store.refresh_token(resource)
            if not refresh:
                return access if access and left > 0 else ""
            client = self._session_client(meta)
            form = {"grant_type": "refresh_token", "refresh_token": refresh, "resource": resource}
            headers = self._client_auth(client, form)
            try:
                status, _, body = _request(str(meta["tokenEndpoint"]), form=form, headers=headers)
            except FlowError:
                status, body = 0, {}
            if status != 200 or not body.get("access_token"):
                return access if access and left > 0 else ""
            server = AuthServer(str(meta["issuer"]), "", str(meta["tokenEndpoint"]), "",
                                str(meta.get("revocationEndpoint") or ""))  # fmt: skip
            self.store.save_session(resource, server, client, body, str(meta.get("redirect") or ""))
            return str(body["access_token"])

    def sign_out(self, resource: str) -> None:
        meta = self.store.session(resource)
        if meta and meta.get("revocationEndpoint"):
            client = self._session_client(meta)
            for kind, value in (("refresh_token", self.store.refresh_token(resource)),
                                ("access_token", self.store.access(resource))):  # fmt: skip
                if not value:
                    continue
                form = {"token": value, "token_type_hint": kind}
                headers = self._client_auth(client, form)
                try:
                    _request(str(meta["revocationEndpoint"]), form=form, headers=headers)
                except FlowError:
                    pass  # the token goes from the keychain anyway
        self.store.forget_session(resource)

    def view(self, resource: str) -> dict | None:
        meta = self.store.session(resource)
        if not meta:
            return None
        return {"by": "orch", "issuer": str(meta.get("issuer") or ""), "expiresAt": int(meta.get("expiresAt") or 0),
                "signedInAt": int(meta.get("signedInAt") or 0), "renews": bool(self.store.refresh_token(resource))}  # fmt: skip


# ---------------------------------------------------------------------------------------------- sign-in jobs
@dataclass
class OAuthJob:
    name: str
    resource: str
    mode: str  # browser | link
    state: str = "starting"  # starting | waiting | checking | done | failed | cancelled
    link: str = ""
    error: str = ""
    hint: str = ""
    nonce: str = ""  # the OAuth state parameter
    verifier: str = ""
    server: AuthServer | None = None
    client: dict = field(default_factory=dict)
    redirect: str = ""
    started: float = field(default_factory=time.time)
    oauth: OAuthClient | None = None
    on_done: object = None

    def view(self) -> dict:
        return {"name": self.name, "mode": self.mode, "state": self.state, "link": self.link, "error": self.error,
                "hint": self.hint, "by": "orch", "redirect": self.redirect}  # fmt: skip


RETURN_PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Orch Studio</title>
<body style="font-family:system-ui,sans-serif;background:#f6f7fb;color:#151a2e;display:grid;place-items:center;
min-height:90vh;margin:0"><main style="text-align:center;max-width:420px;padding:24px"><h1 style="font-size:20px">{title}</h1>
<p style="color:#4b5270">{text}</p></main></body></html>"""


class OAuthJobs:
    """Sign-ins in progress, by server, and the loopback listener the browser comes back to."""

    def __init__(self):
        self._jobs: dict[tuple[str, str], OAuthJob] = {}
        self._by_nonce: dict[str, OAuthJob] = {}
        self._lock = threading.Lock()
        self._httpd: ThreadingHTTPServer | None = None
        self._port = 0

    def get(self, key: str, name: str) -> OAuthJob | None:
        return self._jobs.get((key, name))

    def start(self, key: str, name: str, resource: str, oauth: OAuthClient, mode: str, on_done,
              opener=None) -> OAuthJob:  # fmt: skip
        """Discover, pick the client and build the sign-in link; NoClient leaves the sign-in to Claude Code."""
        server = discover(resource)
        chosen = oauth.client_for(resource, server)
        verifier, challenge = pkce()
        nonce = pysecrets.token_urlsafe(24)
        self._listen(callback_port(oauth.env))
        job = OAuthJob(name, resource, "link" if mode == "link" else "browser", "waiting", nonce=nonce,
                       verifier=verifier, server=server, client=chosen, redirect=oauth.redirect, oauth=oauth,
                       on_done=on_done)  # fmt: skip
        job.link = OAuthClient.authorize_url(server, chosen, job.redirect, challenge, nonce, resource)
        with self._lock:
            old = self._jobs.get((key, name))
            if old and old.state in ("starting", "waiting", "checking"):
                old.state = "cancelled"
                self._by_nonce.pop(old.nonce, None)
            self._jobs[(key, name)] = job
            self._by_nonce[nonce] = job
        if job.mode == "browser":
            (opener or _open_browser)(job.link)
        return job

    def complete(self, nonce: str, code: str, error: str = "") -> OAuthJob:
        with self._lock:
            job = self._by_nonce.pop(nonce, None)
        if job is None or job.state != "waiting":
            raise FlowError("this sign-in is not waiting any more: start it again from Orch Studio")
        try:
            if time.time() - job.started > SIGN_IN_TIMEOUT:
                raise FlowError("the sign-in took longer than 10 minutes")
            if error or not code:
                raise FlowError(error or "the service sent no code")
            job.state = "checking"
            assert job.server is not None and job.oauth is not None
            token = job.oauth.exchange(job.server.token_endpoint, job.client, code, job.verifier, job.redirect,
                                       job.resource)  # fmt: skip
            job.oauth.store.save_session(job.resource, job.server, job.client, token, job.redirect)
            if callable(job.on_done):
                job.on_done()
            job.state = "done"
        except Exception as exc:
            job.state, job.error = "failed", str(exc)[:300]
            raise
        finally:
            self._idle()
        return job

    def paste(self, key: str, name: str, address: str) -> OAuthJob:
        job = self._jobs.get((key, name))
        if job is None or job.state != "waiting":
            raise FlowError("there is no sign-in waiting for this server")
        parts = urllib.parse.urlsplit(address.strip())
        query = dict(urllib.parse.parse_qsl(parts.query))
        if not parts.scheme.startswith("http") or query.get("state") != job.nonce:
            job.hint = "again"  # not the address this sign-in ends on
            return job
        try:
            self.complete(job.nonce, query.get("code", ""), query.get("error_description") or query.get("error", ""))
        except FlowError:
            pass  # the job carries the error for the screen
        return job

    def cancel(self, key: str, name: str) -> OAuthJob | None:
        job = self._jobs.get((key, name))
        if job is not None and job.state in ("starting", "waiting", "checking"):
            job.state = "cancelled"
            with self._lock:
                self._by_nonce.pop(job.nonce, None)
            self._idle()
        return job

    # -- the loopback listener
    def _listen(self, port: int) -> None:
        with self._lock:
            if self._httpd is not None and self._port == port:
                return
            if self._httpd is not None:
                old = self._httpd
                threading.Thread(target=old.shutdown, daemon=True).start()
            jobs = self

            class Handler(BaseHTTPRequestHandler):
                def do_GET(self):
                    parts = urllib.parse.urlsplit(self.path)
                    if parts.path != CALLBACK_PATH:
                        self._page(404, "Not here", "This address only takes Orch Studio's sign-in.")
                        return
                    q = dict(urllib.parse.parse_qsl(parts.query))
                    try:
                        job = jobs.complete(q.get("state", ""), q.get("code", ""),
                                            q.get("error_description") or q.get("error", ""))  # fmt: skip
                        label = job.name.split(":")[-1]
                        self._page(
                            200, f"{label} connected to Orch Studio", "You can close this tab and go back to Orch."
                        )
                    except Exception as exc:
                        self._page(400, "The sign-in did not finish", str(exc)[:300])

                def _page(self, status: int, title: str, text: str) -> None:
                    body = RETURN_PAGE.format(title=html.escape(title), text=html.escape(text)).encode()
                    self.send_response(status)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)

                def log_message(self, *args):
                    pass

            try:
                httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            except OSError:
                self._httpd, self._port = None, 0
                raise FlowError(
                    f"port {port} on 127.0.0.1 is busy, and Orch Studio's sign-in comes back there: close what uses it "
                    "or set ORCH_OAUTH_PORT (an app registered with the service needs that address too)"
                ) from None
            httpd.daemon_threads = True
            threading.Thread(target=httpd.serve_forever, daemon=True).start()
            self._httpd, self._port = httpd, port

    def _idle(self) -> None:
        """Close the listener once no sign-in waits for the browser."""
        with self._lock:
            waiting = any(j.state == "waiting" for j in self._jobs.values())
            if not waiting and self._httpd is not None:
                httpd, self._httpd, self._port = self._httpd, None, 0
                threading.Thread(target=httpd.shutdown, daemon=True).start()


def _open_browser(url: str) -> None:
    import webbrowser

    webbrowser.open(url)


JOBS = OAuthJobs()
