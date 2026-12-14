"""Localized CLI strings for orch-studio (terminal output)."""

from __future__ import annotations

import os
from collections.abc import Mapping
from typing import Any

Catalog = Mapping[str, str]

_CATALOGS: dict[str, Catalog] = {
    "en": {
        "cli.app.install.still.running": "The Orch Studio app did not quit; close it and run orch app install again",
        "cli.app.install.relaunched": "Orch Studio was running: reopened with the new version",
        "cli.app.install.native": "native window (WKWebView)",
        "cli.app.install.fallback.no_swiftc": (
            "swift compiler not found (install Xcode Command Line Tools: xcode-select --install, "
            "then run orch app install again); the app will open Orch Studio in the browser"
        ),
        "cli.app.install.fallback.compile_failed": (
            "native app build failed; the app will open Orch Studio in the browser. Compiler output:\n{detail}"
        ),
    },
    "es": {
        "cli.app.install.still.running": "La app Orch Studio no se cerró; ciérrala y ejecuta orch app install de nuevo",
        "cli.app.install.relaunched": "Orch Studio estaba abierto: se volvió a abrir con la versión nueva",
        "cli.app.install.native": "ventana nativa (WKWebView)",
        "cli.app.install.fallback.no_swiftc": (
            "no se encontró el compilador Swift (instala las Command Line Tools de Xcode: xcode-select --install, "
            "y vuelve a ejecutar orch app install); la app abrirá Orch Studio en el navegador"
        ),
        "cli.app.install.fallback.compile_failed": (
            "falló la compilación de la app nativa; la app abrirá Orch Studio en el navegador. Salida del compilador:\n{detail}"
        ),
    },
    "pt": {
        "cli.app.install.still.running": "O app Orch Studio não fechou; feche-o e rode orch app install de novo",
        "cli.app.install.relaunched": "O Orch Studio estava aberto: foi reaberto com a versão nova",
        "cli.app.install.native": "janela nativa (WKWebView)",
        "cli.app.install.fallback.no_swiftc": (
            "compilador Swift não encontrado (instale as Command Line Tools do Xcode: xcode-select --install, "
            "e rode orch app install de novo); o app abrirá o Orch Studio no navegador"
        ),
        "cli.app.install.fallback.compile_failed": (
            "falha ao compilar o app nativo; o app abrirá o Orch Studio no navegador. Saída do compilador:\n{detail}"
        ),
    },
}


def cli_lang() -> str:
    for key in ("LC_ALL", "LC_MESSAGES", "LANG"):
        raw = os.environ.get(key)
        if not raw:
            continue
        base = raw.split(".", 1)[0].replace("_", "-").lower()
        if base.startswith("pt"):
            return "pt"
        if base.startswith("es"):
            return "es"
        return "en"
    return "en"


def t(code: str, params: Mapping[str, Any] | None = None) -> str:
    catalog = _CATALOGS.get(cli_lang()) or _CATALOGS["en"]
    template = catalog.get(code) or _CATALOGS["en"].get(code) or code
    if not params:
        return template
    return template.format(**{k: str(v) for k, v in params.items()})
