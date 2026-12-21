"""The developer's secrets for MCP servers (tokens, database URLs), kept in the system keychain.

Orch Studio never writes a secret into a file: a server's configuration only says ${ORCH_MCP_...}, the value lives in the
keychain of the operating system (Keychain on macOS, Credential Manager on Windows, Secret Service on Linux) and goes
into the environment of orch serve, the terminals and the agents. A small index in ORCH_HOME keeps the NAMES (never the
values) so the studio knows what to load without walking the keychain.

ORCH_SECRETS_BACKEND=memory keeps the values in memory only (tests).
"""

from __future__ import annotations

import ctypes
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

from ..application.errors import FlowError

SERVICE = "orch-studio"
NAME = re.compile(r"^[A-Z][A-Z0-9_]{0,99}$")
_MEMORY: dict[str, str] = {}


class SecretStore:
    INDEX = "secrets.json"

    def __init__(self, home: Path, env: dict | None = None):
        self._home = home
        self._env = env if env is not None else os.environ
        self._backend = _backend(str(self._env.get("ORCH_SECRETS_BACKEND") or ""))

    @property
    def available(self) -> bool:
        return self._backend is not None

    def names(self) -> list[str]:
        try:
            data = json.loads((self._home / self.INDEX).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return []
        return sorted({str(n) for n in data.get("names") or [] if NAME.match(str(n))})

    def _save_names(self, names: set[str]) -> None:
        self._home.mkdir(parents=True, exist_ok=True)
        path = self._home / self.INDEX
        path.write_text(json.dumps({"names": sorted(names)}, indent=2) + "\n", encoding="utf-8")
        try:
            path.chmod(0o600)
        except OSError:
            pass

    def set(self, name: str, value: str) -> None:
        if not NAME.match(name):
            raise FlowError(f"{name}: a secret name takes capital letters, digits and _ (like ORCH_MCP_GITHUB_TOKEN)")
        if not value:
            raise FlowError(f"{name}: empty value")
        if self._backend is None:
            raise FlowError(
                "no system keychain here (Keychain, Credential Manager or Secret Service): "
                f"set {name} in your environment instead"
            )
        self._backend.set(name, value)
        self._save_names({*self.names(), name})

    def get(self, name: str) -> str:
        if self._backend is None or name not in self.names():
            return ""
        try:
            return self._backend.get(name)
        except Exception:
            return ""

    def delete(self, name: str) -> None:
        if self._backend is not None:
            try:
                self._backend.delete(name)
            except Exception:
                pass
        self._save_names({n for n in self.names() if n != name})

    def values(self) -> dict[str, str]:
        out = {}
        for name in self.names():
            value = self.get(name)
            if value:
                out[name] = value
        return out

    def load_into(self, *envs: dict) -> list[str]:
        """Put every stored secret into these environments (and os.environ, so child processes inherit it), without
        overriding a variable the developer already set."""
        loaded = []
        for name in self.names():
            if os.environ.get(name):
                for env in envs:
                    env.setdefault(name, os.environ[name])
                continue
            value = self.get(name)
            if not value:
                continue
            os.environ[name] = value
            for env in envs:
                env.setdefault(name, value)
            loaded.append(name)
        return loaded

    def export(self, name: str, value: str, *envs: dict) -> None:
        os.environ[name] = value
        for env in envs:
            env[name] = value


# ---------------------------------------------------------------------------------------------- backends
def _backend(choice: str):
    if choice == "memory":
        return _Memory()
    if choice == "none":
        return None
    if sys.platform == "darwin" and shutil.which("security"):
        return _MacKeychain()
    if sys.platform == "win32":
        return _WindowsCredentials()
    if shutil.which("secret-tool"):
        return _SecretService()
    return None


class _Memory:
    def set(self, name: str, value: str) -> None:
        _MEMORY[name] = value

    def get(self, name: str) -> str:
        return _MEMORY.get(name, "")

    def delete(self, name: str) -> None:
        _MEMORY.pop(name, None)


def _quote(text: str) -> str:
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


class _MacKeychain:
    """`security -i` reads the command from stdin, so the value never shows in the process list."""

    def set(self, name: str, value: str) -> None:
        if "\n" in value:
            raise FlowError("a secret takes one line")
        line = f"add-generic-password -U -s {_quote(SERVICE)} -a {_quote(name)} -l {_quote('Orch Studio ' + name)} -w {_quote(value)}\n"
        done = subprocess.run(["security", "-i"], input=line, capture_output=True, text=True, timeout=20)
        if done.returncode != 0 or "error" in (done.stderr or "").lower():
            raise FlowError(f"Keychain refused {name}: {(done.stderr or done.stdout).strip()[:200]}")

    def get(self, name: str) -> str:
        done = subprocess.run(
            ["security", "find-generic-password", "-s", SERVICE, "-a", name, "-w"],
            capture_output=True, text=True, timeout=20,
        )  # fmt: skip
        return done.stdout.rstrip("\n") if done.returncode == 0 else ""

    def delete(self, name: str) -> None:
        subprocess.run(["security", "delete-generic-password", "-s", SERVICE, "-a", name],
                       capture_output=True, timeout=20)  # fmt: skip


class _SecretService:
    """Linux: secret-tool reads the value from stdin."""

    def set(self, name: str, value: str) -> None:
        done = subprocess.run(
            ["secret-tool", "store", f"--label=Orch Studio {name}", "service", SERVICE, "account", name],
            input=value, capture_output=True, text=True, timeout=20,
        )  # fmt: skip
        if done.returncode != 0:
            raise FlowError(f"Secret Service refused {name}: {done.stderr.strip()[:200]}")

    def get(self, name: str) -> str:
        done = subprocess.run(["secret-tool", "lookup", "service", SERVICE, "account", name],
                              capture_output=True, text=True, timeout=20)  # fmt: skip
        return done.stdout.rstrip("\n") if done.returncode == 0 else ""

    def delete(self, name: str) -> None:
        subprocess.run(["secret-tool", "clear", "service", SERVICE, "account", name], capture_output=True, timeout=20)


class _WindowsCredentials:
    """Windows Credential Manager through advapi32 (generic credentials, persisted for the user)."""

    CRED_TYPE_GENERIC = 1
    CRED_PERSIST_LOCAL_MACHINE = 2

    def _api(self):
        from ctypes import wintypes

        class FILETIME(ctypes.Structure):
            _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]

        class CREDENTIAL(ctypes.Structure):
            _fields_ = [
                ("Flags", wintypes.DWORD), ("Type", wintypes.DWORD), ("TargetName", wintypes.LPWSTR),
                ("Comment", wintypes.LPWSTR), ("LastWritten", FILETIME), ("CredentialBlobSize", wintypes.DWORD),
                ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)), ("Persist", wintypes.DWORD),
                ("AttributeCount", wintypes.DWORD), ("Attributes", ctypes.c_void_p), ("TargetAlias", wintypes.LPWSTR),
                ("UserName", wintypes.LPWSTR),
            ]  # fmt: skip

        advapi = ctypes.WinDLL("advapi32", use_last_error=True)  # type: ignore[attr-defined]
        return CREDENTIAL, advapi

    @staticmethod
    def _target(name: str) -> str:
        return f"{SERVICE}:{name}"

    def set(self, name: str, value: str) -> None:
        CREDENTIAL, advapi = self._api()
        blob = value.encode("utf-16-le")
        buf = (ctypes.c_ubyte * len(blob)).from_buffer_copy(blob)
        cred = CREDENTIAL()
        cred.Type = self.CRED_TYPE_GENERIC
        cred.TargetName = self._target(name)
        cred.CredentialBlobSize = len(blob)
        cred.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))
        cred.Persist = self.CRED_PERSIST_LOCAL_MACHINE
        cred.UserName = name
        if not advapi.CredWriteW(ctypes.byref(cred), 0):
            raise FlowError(f"Credential Manager refused {name} (error {ctypes.get_last_error()})")  # type: ignore[attr-defined]

    def get(self, name: str) -> str:
        CREDENTIAL, advapi = self._api()
        ptr = ctypes.POINTER(CREDENTIAL)()
        if not advapi.CredReadW(self._target(name), self.CRED_TYPE_GENERIC, 0, ctypes.byref(ptr)):
            return ""
        try:
            cred = ptr.contents
            data = ctypes.string_at(cred.CredentialBlob, cred.CredentialBlobSize)
            return data.decode("utf-16-le")
        finally:
            advapi.CredFree(ptr)

    def delete(self, name: str) -> None:
        _, advapi = self._api()
        advapi.CredDeleteW(self._target(name), self.CRED_TYPE_GENERIC, 0)
