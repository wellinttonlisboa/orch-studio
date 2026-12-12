"""Redaction of secrets and personal data before evidence is written to the repository."""

from __future__ import annotations

import re
from dataclasses import dataclass

DEFAULT_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", "[PRIVATE_KEY]"),
    (r"(?i)(authorization:\s*bearer\s+)[A-Za-z0-9._~+/=-]+", r"\1[REDACTED]"),
    (
        r"(?i)((?:password|passwd|senha|secret|token|api[_-]?key|client[_-]?secret)[\"']?\s*[=:]\s*[\"']?)[^\s\"',;]+",
        r"\1[REDACTED]",
    ),
    (r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}", "[JWT]"),
    (r"\bAKIA[0-9A-Z]{16}\b", "[AWS_KEY]"),
    (r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", "[CPF]"),
    (r"(?i)(cpf\D{0,3})\d{11}\b", r"\1[CPF]"),
    (r"\b\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}\b", "[CNPJ]"),
    (r"(?i)((?:cns|cart[aã]o sus)\D{0,5})\d[\d ]{13,18}\d", r"\1[CNS]"),
    (r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", "[EMAIL]"),
    (r"\(?\b\d{2}\)?\s?9?\d{4}-\d{4}\b", "[PHONE]"),
)


@dataclass(frozen=True)
class Redactor:
    patterns: tuple[tuple[str, str], ...] = DEFAULT_PATTERNS
    max_chars: int = 256 * 1024

    def with_extra(self, extra) -> Redactor:
        return Redactor(self.patterns + tuple(tuple(p) for p in extra), self.max_chars)

    def clip(self, text: str) -> str:
        if len(text) <= self.max_chars:
            return text
        half = self.max_chars // 2
        return f"{text[:half]}\n... [{len(text) - self.max_chars} characters omitted] ...\n{text[-half:]}"

    def redact(self, text: str) -> tuple[str, int]:
        total = 0
        for pattern, replacement in self.patterns:
            text, count = re.subn(pattern, replacement, text, flags=re.S)
            total += count
        return text, total

    def sanitize(self, text: str) -> tuple[str, int]:
        return self.redact(self.clip(text))
