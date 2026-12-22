"""RAG-specific doctor checks for orch doctor and orch rag doctor."""

from __future__ import annotations

from pathlib import Path

from ..domain.health import Check
from ..domain.rag import scan_sensitive_text
from .rag import RagService


def rag_doctor(root: Path) -> list[Check]:
    if not (root / ".orch").is_dir():
        return []
    svc = RagService(root)
    svc.ensure_config()
    idx = svc.index
    cfg = idx.load_config()
    data = idx._load_index()
    files_meta = data.get("files", {})
    chunks = data.get("chunks", [])
    runs = idx._load_runs()
    gaps = [g for g in idx._load_gaps() if g.status == "open"]
    checks: list[Check] = []

    enabled = [s for s in cfg.sources if s.enabled]
    readable = 0
    for source in enabled:
        try:
            readable += len(idx._collect_files(source, cfg.exclusions))
        except OSError:
            pass
    checks.append(
        Check(
            "rag-sources",
            "RAG sources",
            bool(enabled) and readable > 0,
            f"{len(enabled)} source(s), {readable} readable file(s)"
            if readable
            else "no readable documents for enabled sources",
            "orch rag index  (or add a folder source with orch rag source add)",
            required=False,
        )
    )

    indexed = len(chunks) > 0
    stale = []
    for rel, meta in files_meta.items():
        path = root / rel
        if not path.is_file():
            stale.append(rel)
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            stale.append(rel)
            continue
        from ..domain.rag import file_sha256

        if file_sha256(text) != meta.get("hash"):
            stale.append(rel)
    checks.append(
        Check(
            "rag-index",
            "RAG index",
            indexed and not stale,
            f"{len(chunks)} chunk(s) in {len(files_meta)} file(s)"
            + (f"; stale or missing: {len(stale)}" if stale else ""),
            "orch rag sync",
            required=False,
        )
    )

    bad_runs = [r for r in runs[-20:] if not r.get("ok")]
    checks.append(
        Check(
            "rag-ingestion",
            "RAG ingestion",
            not bad_runs,
            "last runs succeeded" if not bad_runs else f"{len(bad_runs)} recent run(s) reported errors",
            "orch rag index",
            required=False,
        )
    )

    blocked_docs = 0
    for source in enabled:
        for rel, path in idx._collect_files(source, cfg.exclusions)[:50]:
            try:
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            if scan_sensitive_text(rel, text):
                blocked_docs += 1
    checks.append(
        Check(
            "rag-sensitive",
            "RAG sensitive data",
            blocked_docs == 0,
            "no blocked patterns in readable sources"
            if not blocked_docs
            else f"{blocked_docs} document(s) match sensitive-data patterns (not indexed)",
            "remove secrets from sources or add paths to .orch/rag.ignore",
            required=False,
        )
    )

    checks.append(
        Check(
            "rag-gaps",
            "RAG gaps",
            len(gaps) < 25,
            f"{len(gaps)} open gap(s)" if gaps else "no unresolved gaps",
            "orch rag gaps  (resolve or dismiss in Orch Studio)",
            required=False,
        )
    )
    return checks


def rag_doctor_view(root: Path) -> dict:
    checks = rag_doctor(root)
    return {
        "ok": all(c.ok for c in checks),
        "checks": [c.to_dict() for c in checks],
        "pending": sum(1 for c in checks if c.pending),
    }
