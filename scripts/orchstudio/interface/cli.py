"""Command line interface: parses arguments, calls one use case, prints the result."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from .. import VERSION
from ..application.errors import FlowError
from ..domain import vocabulary as voc
from . import completion, hooks
from .container import Container
from .questions import FIELDS, Questionnaire, equivalent, interactive_session, pending_questions

# ---------------------------------------------------------------- presenters


def _pct(part: int, whole: int) -> str:
    return f"{part / whole:.0%}" if whole else "—"


def print_report(data: dict, task_id: str | None) -> None:
    o = data["overview"]
    print("\n# Flow metrics" + (f": card {task_id}" if task_id else ""))
    print(f"\n## Overview\nCards: {o['tasks']} | done: {o['done']}")
    print("By type/stage: " + (", ".join(f"{k} {v}" for k, v in o["by_type_stage"].items()) or "—"))
    print(f"Lead time (creation to signoff), median: {o['lead_time_hours']} h")

    print("\n## Hours until each approval (median)")
    for name, (median, n) in data["stage_hours"].items():
        print(f"- {name}: {median} ({n} sample(s))")

    print("\n## DORA")
    d = data["dora"]
    if d:
        print(f"Deploys: {d['deploys']} ({d['per_week']} per week)")
        print(f"Lead time for changes (first commit to deploy), median: {d['lead_time_hours']} h")
        print(f"Change failure rate: {d['change_failure_rate']:.0%} (rollback or bug with caused_by)")
        print(f"Time to restore (hotfix: detection to deploy), median: {d['recovery_hours']} h")
    else:
        print("No deploys recorded in release.md.")

    terminal = data.get("terminal") or []
    if terminal:
        print("\n## Claude Code in the terminal (orch-studio mod, this machine)")
        for u in terminal:
            total = sum(int(u.get(k) or 0) for k in ("tokens_in", "tokens_out", "cache_read", "cache_write"))
            print(
                f"- {u['task_id']}: {u['turns']} turn(s), {total} tokens ({u['tokens_in'] or 0} in, "
                f"{u['tokens_out'] or 0} out, {u['cache_read'] or 0} cache read)"
            )

    print("\n## Skill effectiveness")
    print("| Skill | Version | Approvals | First pass | Rejections | Human edits (median) |")
    print("| --- | --- | --- | --- | --- | --- |")
    for s in data["skills"]:
        edits = f"{s['edit_median']}%" if s["edit_median"] is not None else "—"
        print(
            f"| {s['skill']} | {s['version'] or '—'} | {s['approvals']} | {_pct(s['first_pass'], s['approvals'])} | "
            f"{s['rejections']} | {edits} |"
        )
    for r in data["runs"]:
        tokens = f", tokens {r['tokens_in'] or 0}/{r['tokens_out'] or 0}" if (r["tokens_in"] or r["tokens_out"]) else ""
        cost = f", cost {r['cost']:.2f}" if r["cost"] else ""
        print(
            f"- {r['skill']}: {r['runs']} run(s), {r['failed']} blocked or failed, "
            f"median {r['duration_median']} min{tokens}{cost}"
        )
    if data["evals"]:
        print(
            "Evals: "
            + ", ".join(f"{e['skill']} {e['skill_version']} score {e['score']} ({e['n']})" for e in data["evals"])
        )

    q = data["quality"]
    print("\n## Quality")
    print(
        f"Criteria with test: {_pct(q['with_test'], q['criteria'])} | with passing test: "
        f"{_pct(q['passing'], q['criteria'])} ({q['criteria']} criteria)"
    )
    print(f"Deviations per card: {q['deviations_per_task']:.1f} | defects per card: {q['defects_per_task']:.1f}")
    print(
        f"Build attempts per prompt (median): {q['attempts_median']} | analyze rounds (median): {q['analyze_median']}"
    )
    print("Review findings: " + (", ".join(f"{s} {c} ({o} open)" for s, c, o in q["findings"]) or "none"))
    print("Bugs: " + (", ".join(f"{t} {s} {c}" for t, s, c in q["bugs"]) or "none"))
    print("Rework (rejections): " + (", ".join(f"{a} {c}" for a, c in q["rework"]) or "none"))

    t = data["testing"]
    print("\n## Tests")
    print(
        f"Test cases: {t['cases']} | automated: {_pct(t['automated'], t['cases'])} | by level: "
        + (", ".join(f"{k} {v}" for k, v in t["levels"].items()) or "—")
    )
    for s in t["suites"]:
        print(
            f"- suite {s['suite']}: {s['runs']} run(s), {_pct(s['green'], s['runs'])} green, "
            f"{s['environment_down']} with the environment down, {s['tests']} test(s) executed, "
            f"average {s['avg_seconds']} s"
        )
    print("Flaky tests (passed and failed in the same card): " + (", ".join(t["flaky"]) or "none"))
    if t["slowest"]:
        print("Slowest tests: " + ", ".join(f"{n} {s:.1f}s" for n, s in t["slowest"]))

    if data.get("skill_versions"):
        print("\n## Skill versions")
        print("| Skill | Version | Released | Approvals | Rejections | Human edits (mean) | Runs | Failed |")
        print("| --- | --- | --- | --- | --- | --- | --- | --- |")
        for v in data["skill_versions"]:
            if "state" in v:
                continue
            edits = f"{v['edit_mean']}%" if v["edit_mean"] is not None else "—"
            print(
                f"| {v['skill']} | {v['version']} | {str(v['released_at'])[:10]} {v['by']} | {v['approvals']} | "
                f"{v['rejections']} | {edits} | {v['runs']} | {v['failed']} |"
            )
        pending = [f"{v['skill']} ({v['state']})" for v in data["skill_versions"] if "state" in v]
        if pending:
            print("Not released: " + ", ".join(pending))

    q = data["code_quality"]
    print("\n## Code quality")
    print(
        f"Code scans: {q['scans']} | quality gate passed: {_pct(q['passed'], q['scans'])} | open in the latest scan: "
        + ", ".join(f"{k} {v}" for k, v in q["open"].items())
    )
    if q["top_rules"]:
        print("Most frequent rules: " + ", ".join(f"{t}/{r} ({n})" for t, r, n in q["top_rules"]))

    o = data["orchestrator"]
    print("\n## Orchestrator")
    print("Runs: " + (", ".join(f"{k} {v}" for k, v in o["runs"].items()) or "none"))
    for a in o["activities"]:
        print(
            f"- {a['name']}: {a['n']} activit(ies), {a['failed'] or 0} failed, {a['repairs'] or 0} repair round(s), "
            f"average {a['seconds']} s, cost {a['cost'] or 0:.2f} USD"
        )
    for gate, (median, still_open) in o["waits"].items():
        print(
            f"Waiting for developers at {gate}: median {median} h"
            + (f", {still_open} still waiting" if still_open else "")
        )

    print("\n## Signoffs")
    for verdict, count in data["verdicts"]:
        print(f"- {verdict or 'no verdict'}: {count}")

    if data.get("sprints"):
        print("\n## By sprint")
        print("| Sprint | Dates | Cards | Signed off | Agent tokens | Agent cost | Terminal tokens |")
        print("|---|---|---|---|---|---|---|")
        for sp in data["sprints"]:
            print(
                f"| {sp['id']} {sp['name']} | {sp['start']} → {sp['end']} | {sp['cards']} | {sp['signed']} | "
                f"{sp['agent_tokens']} | {sp['agent_cost']:.2f} USD | {sp['terminal_tokens']} |"
            )
    if data.get("developers"):
        print("\n## By developer")
        print("| Developer | Created | Approved | Rejected | Runs | Agent tokens | Agent cost | Terminal tokens |")
        print("|---|---|---|---|---|---|---|---|")
        for p in data["developers"]:
            who = f"{p['name']} <{p['user']}>" if p["name"] else p["user"]
            print(
                f"| {who} | {p['created']} | {p['approved']} | {p['rejected']} | {p['runs']} | {p['agent_tokens']} | "
                f"{p['agent_cost']:.2f} USD | {p['terminal_tokens']} |"
            )


# ---------------------------------------------------------------- commands


def cmd_init(c: Container, a) -> int:
    from ..infrastructure.project_files import STUDIO_SOURCE_MESSAGE, is_studio_source

    if is_studio_source(c.config.root):
        raise FlowError(STUDIO_SOURCE_MESSAGE.format(path=c.config.root))
    for note in c.init_repository().execute(a.claude, a.update_files):
        print(note)
    me = c.resolve_identity().current()
    if me.user:
        print(f"user: {me.user} (this terminal: {me.client[:8]}); every record is attributed to it - orch whoami")
    else:
        print('user: none - git has no user.email: git config --global user.email "you@company.com"')
    if a.update_files and not c.env.get("ORCH_AGENT"):
        _refresh_mod(c)
    if not c.sprints().calendar().sprints:
        print("sprints: none yet; every card needs one - orch sprint add --start YYYY-MM-DD --days 10")
    report = Container(c.config.root, c.env).health().check()  # the gate reads this run
    pending = report["pending"]
    print(
        "doctor: nothing pending"
        if not pending
        else f"doctor: {len(pending)} pending ({', '.join(p['name'] for p in pending)}): orch runs nothing else until "
        "they are fixed - orch doctor --fix"
    )
    if a.claude and not a.no_analysis:
        _analyze_project(Container(c.config.root, c.env))
    return 0


def _refresh_mod(c: Container) -> None:
    """orch init --update-files also brings the orch-studio mod of Claude Code to this orch version (when Claude Code is
    here and the mod is older), so one command updates the project and the terminal."""
    import shutil

    from . import claude_mod

    if not shutil.which("claude") or c.env.get("ORCH_NO_MOD"):
        return
    try:
        if claude_mod.installed_version() == VERSION:
            return
        done = claude_mod.install(dict(c.env))
        print(f"orch-studio mod {done.version} installed for Claude Code (open sessions: /reload-plugins)")
    except Exception as error:
        print(f"orch-studio mod not updated ({error}); run: orch mod install")


def _analyze_project(c: Container) -> None:
    """The init skill reads the code and writes what detection cannot: what the system does, architecture,
    conventions, glossary. Runs in its own Claude session from a terminal; inside Claude Code, /orch-init runs the
    skill in the chat instead, and agents and CI never start it."""
    import shutil

    from ..application.ports import AgentRequest
    from ..infrastructure.project_scanner import FileProjectScanner

    empty = [b for b in c.agents.empty_blocks() if b in ("project", "architecture", "conventions")]
    if not empty or FileProjectScanner(c.config.root).scan().empty:
        return  # nothing left to write, or no code to read yet
    if any(c.env.get(k) for k in ("CLAUDECODE", "ORCH_AGENT", "CI")):
        print(f"AGENTS.md: {', '.join(empty)} still empty; the init skill fills them (/orch-init does it in the chat)")
        return
    runner = c.agent_runner()
    command = c.config.orchestrator["agent"]["command"][0]
    if not shutil.which(command):
        print(f"AGENTS.md: {', '.join(empty)} still empty; install Claude Code ({command}) and run: orch init --claude")
        return
    print("analyzing the project with the init skill (a few minutes; skip it with --no-analysis)...", flush=True)
    result = runner.run(AgentRequest(card="-", skill="init", prompt=voc.INIT_PROMPT, cwd=c.config.root))
    still = [b for b in Container(c.config.root, c.env).agents.empty_blocks()]
    cost = f", {result.cost:.2f} USD" if result.cost else ""
    if result.ok and not still:
        print(f"AGENTS.md and .orch/context/ filled by the init skill{cost}")
    else:
        print(
            f"the init skill did not finish (exit {result.exit_code}{cost}); still empty: {', '.join(still) or '-'}."
            " Run /orch-init in Claude Code or orch init --claude again"
        )


def _mcp_login(registry, a) -> int:
    """Sign in to a server from the terminal: Orch Studio's own sign-in, or Claude Code's when the service takes no
    client from Orch. --link prints the link for another computer and asks for the address its browser ended on."""
    import time as _time

    from .mcp_api import mcp_action, mcp_login_view

    if not a.target:
        raise FlowError("orch mcp login <name>")
    mode = "link" if a.link else "browser"
    mcp_action(registry, [a.target, "login"], {"mode": mode}, key="cli")
    shown, asked = False, False
    while True:
        job = mcp_login_view("cli", a.target)["login"]
        if job["link"] and not shown:
            via = "Orch Studio" if job.get("by") == "orch" else "Claude Code"
            print(f"sign in to {a.target} ({via}): {job['link']}")
            shown = True
        if job["state"] == "waiting" and mode == "link" and shown and not asked:
            address = input("address the browser ended on: ").strip()
            mcp_action(registry, [a.target, "login", "paste"], {"url": address}, key="cli")
            asked = True
            continue
        if job["state"] == "done":
            server = registry.server(a.target)
            print(f"{a.target}: signed in; {registry.status(server)}")
            return 0
        if job["state"] in ("failed", "cancelled"):
            raise FlowError(f"{a.target}: {job['error'] or job['state']}")
        _time.sleep(1)


def mcp_token_main(args: list[str], env: dict | None = None) -> int:
    """`orch mcp token <url>`: the headersHelper Claude Code runs on each connection. Prints the Authorization header
    with Orch Studio's token (renewed when it is about to end), or fails when the developer has to sign in again."""
    import json as _json
    import os as _os

    from ..infrastructure.mcp_oauth import OAuthClient, OAuthStore
    from ..infrastructure.workspace import config_home

    env = dict(env if env is not None else _os.environ)
    url = (args[0] if args else env.get("CLAUDE_CODE_MCP_SERVER_URL", "")).strip()
    if not url:
        print("orch mcp token <server url>", file=sys.stderr)
        return 2
    token = OAuthClient(OAuthStore(config_home(env), env), env).token(url)
    if not token:
        print(f"{url}: sign in again in Orch Studio (orch mcp login <name>)", file=sys.stderr)
        return 1
    print(_json.dumps({"Authorization": f"Bearer {token}"}))
    return 0


def cmd_mcp(c: Container, a) -> int:
    """MCP servers the agents of this project use: list, test, add, remove, enable, disable, allow, block, serve."""
    from ..domain.guardrails import DEVELOPERS_ONLY
    from ..infrastructure.mcp_server import serve_cli
    from .mcp_api import mcp_action

    registry = c.mcp()
    if a.action == "serve":
        if c.env.get("ORCH_AGENT"):
            raise FlowError(DEVELOPERS_ONLY["mcp"])
        root = Path(a.project).resolve() if getattr(a, "project", None) else c.config.root
        transport = getattr(a, "transport", None) or "stdio"
        host = getattr(a, "host", None) or "127.0.0.1"
        port = int(getattr(a, "port", None) or 8765)
        token_env = getattr(a, "token_env", None) or ""
        if secrets := c.secrets():
            secrets.load_into(c.env)
        return serve_cli(root, transport=transport, host=host, port=port, token_env=token_env, env=c.env)
    if a.action == "login":
        return _mcp_login(registry, a)
    if a.action == "list":
        data = registry.snapshot()
        if a.json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
            return 0
        if not data["servers"]:
            print("no MCP servers: add one with orch mcp add or in Orch Studio (MCP, in the rail)")
        for s in data["servers"]:
            allowed = sum(1 for t in s["tools"] if t["allowed"])
            print(
                f"{s['name']:<28} {s['scope']:<8} {s['transport']:<6} {s['status']:<12} "
                f"{allowed}/{len(s['tools'])} tools  {s['address']}"
            )
        return 0
    if c.env.get("ORCH_AGENT") and a.action not in ("list", "test"):
        raise FlowError(DEVELOPERS_ONLY["mcp"])
    if not a.target and a.action != "add":
        raise FlowError(f"orch mcp {a.action} <name>")
    if a.action == "add":
        values = _mcp_ask_values(a.catalog) if a.catalog else {}
        body = {
            "name": a.target or "",
            "scope": a.scope,
            "catalog": a.catalog or "",
            "transport": "http" if a.url else "stdio",
            "url": a.url or "",
            "command": a.command or "",
            "args": a.arg or [],
            "keys": [dict(zip(("name", "var"), k.split("=", 1), strict=False)) for k in a.key or [] if "=" in k],
            "test": not a.no_test,
            "values": values,
        }
        data = mcp_action(registry, [], body, secrets=c.secrets(), envs=(c.env,))
    elif a.action in ("enable", "disable"):
        data = mcp_action(registry, [a.target, "enable"], {"enabled": a.action == "enable"})
    elif a.action == "logout":
        data = mcp_action(registry, [a.target, "signout"], {})
    elif a.action in ("allow", "block"):
        if not a.tool:
            raise FlowError(f"orch mcp {a.action} <name> --tool <tool>")
        data = mcp_action(registry, [a.target, "tool"], {"tool": a.tool, "allowed": a.action == "allow"})
    else:
        data = mcp_action(registry, [a.target, a.action], {})
    if a.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0
    name = data.get("added") or a.target
    server = next((s for s in data["servers"] if s["name"] == name), None)
    if a.action == "remove" or server is None:
        print(f"{a.target}: removed")
        return 0
    allowed = sum(1 for t in server["tools"] if t["allowed"])
    detail = f" ({server['error']})" if server["error"] and server["status"] != "ok" else ""
    print(f"{server['name']}: {server['status']}{detail}; {allowed} of {len(server['tools'])} tools allowed")
    if server["status"] == "needs_login":
        print(f"sign in: orch mcp login {server['name']}  (or Sign in in Orch Studio)")
    return 0 if server["status"] in ("ok", "off") else 1


def _mcp_ask_values(entry_id: str) -> dict:
    """The values a catalog server declares, asked in the terminal (a secret is not echoed and goes to the keychain)."""
    import getpass

    from ..infrastructure.mcp_catalog import catalog_entry

    entry = catalog_entry(entry_id)
    if entry is None:
        raise FlowError(f"{entry_id} is not in the catalog")
    values = {}
    for item in entry.inputs:
        if not sys.stdin.isatty():
            if item.required:
                raise FlowError(f"{item.prompt}: run orch mcp add in a terminal to type it")
            continue
        label = f"{item.prompt}{'' if item.required else ' (Enter to skip)'}: "
        values[item.id] = getpass.getpass(label) if item.type == "secret" else input(label)
    return values


def cmd_knowledge(c: Container, a) -> int:
    """ADRs, rules and memories of the project (docs/adr/, .claude/rules/). Agents only propose; developers decide."""
    kb = c.knowledge()
    agent = bool(c.env.get("ORCH_AGENT"))
    if a.action == "list":
        data = kb.snapshot()
        if a.json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
            return 0
        for key, label in (("adrs", "ADRs"), ("rules", "Regras"), ("memories", "Memórias"), ("proposals", "Propostas")):
            print(f"{label}: {len(data[key])}")
            for e in data[key]:
                print(f"  {e['id']}  {e['title']}" + (f"  [{e['status']}]" if e["kind"] == "adr" else ""))
        return 0
    if a.action == "propose":
        text = Path(a.file).read_text(encoding="utf-8") if a.file else (a.text or "")
        entry = kb.propose(
            a.kind,
            a.title or "",
            text,
            a.reason or "",
            a.paths or "",
            a.source or "agente",
            a.need or "",
            a.supersedes or "",
        )
        print(f"proposed {entry.id}: {entry.title} (a developer accepts or discards it in Orch Studio)")
        return 0
    if agent:
        raise FlowError(
            "agents only propose knowledge (orch knowledge propose); a developer accepts, creates or removes it"
        )
    if a.action == "generate":
        return _generate_knowledge(c, a.focus or "")
    if a.action == "accept":
        entry = kb.accept(a.target, c.vcs.user_name() or "desenvolvedor")
        print(f"accepted: {entry.id} {entry.title} ({entry.path})")
    elif a.action == "discard":
        kb.discard(a.target)
        print(f"discarded: {a.target}")
    elif a.action == "add":
        text = Path(a.file).read_text(encoding="utf-8") if a.file else (a.text or "")
        entry = kb.create(
            a.kind,
            a.title or "",
            text,
            a.paths or "",
            a.source or (c.vcs.user_name() or ""),
            a.context or "",
            a.consequences or "",
            a.alternatives or "",
            a.supersedes or "",
        )
        print(f"created: {entry.id} {entry.title} ({entry.path})")
    elif a.action == "remove":
        kb.remove(a.kind, a.target)
        print(f"removed: {a.target}")
    elif a.action == "status":
        entry = kb.set_status(a.target, a.status)
        print(f"{entry.id}: {entry.status}")
    return 0


def cmd_rag(c: Container, a) -> int:
    """Project RAG index: status, index, sync, search, doctor, gaps, sources."""
    from ..infrastructure.rag_doctor import rag_doctor_view
    from .rag_api import (
        rag_add_source_view,
        rag_disable_view,
        rag_enable_view,
        rag_gaps_view,
        rag_index_view,
        rag_scaffold_view,
        rag_search_view,
        rag_sources_view,
        rag_status_view,
        rag_sync_view,
    )

    root = c.config.root
    mcp = c.mcp()
    if a.action == "status":
        data = rag_status_view(root, mcp)
    elif a.action == "enable":
        data = rag_enable_view(root, mcp)
    elif a.action == "disable":
        data = rag_disable_view(root, mcp)
    elif a.action == "index":
        data = rag_index_view(root, mcp)
    elif a.action == "sync":
        data = rag_sync_view(root, mcp)
    elif a.action == "search":
        q = (a.subaction or "").strip()
        if not q:
            raise FlowError("orch rag search <query>")
        data = rag_search_view(root, q, int(a.limit or 10))
    elif a.action == "doctor":
        data = rag_doctor_view(root, mcp)
    elif a.action == "gaps":
        data = rag_gaps_view(root)
    elif a.action in ("create", "scaffold"):
        target = a.target or ("rag-service" if a.action == "create" else "")
        if not target:
            raise FlowError("orch rag scaffold --target <dir>")
        sources = list(a.sources or []) or ["folder"]
        expose = True if a.expose_mcp is None else bool(a.expose_mcp)
        body = {
            "target": target,
            "lang": a.lang or "python",
            "engine": a.engine or "plain",
            "embeddings": a.embeddings or "voyage",
            "sources": sources,
            "expose_mcp": expose,
            "reranker": bool(getattr(a, "reranker", False)),
        }
        data = rag_scaffold_view(root, body)
        if a.json:
            print(json.dumps(data, ensure_ascii=False, indent=2))
            return 0
        print(f"Scaffolded RAG deliverable at {data['targetPath']} ({len(data.get('files', []))} files)")
        print(f"  lang={data['lang']} engine={data['engine']} embeddings={data['embeddings']}")
        print("  API: POST /ask, POST /documents, POST /ingest, GET /health")
        if data.get("exposeMcp"):
            print("  MCP: search_documents, ask (see README.md and snippets in JSON via --json)")
        doc = data.get("doctor") or {}
        print(f"  doctor: {'ok' if doc.get('ok') else 'issues'} ({len(doc.get('checks', []))} checks)")
        print("Next: cd into the folder, copy .env.example to .env, run docker compose up -d, then ingest.")
        return 0 if doc.get("ok", True) else 1
    elif a.action == "source":
        sub = (a.subaction or "list").strip().lower()
        if sub == "list":
            data = rag_sources_view(root)
        elif sub == "add":
            body = {
                "kind": a.kind or "folder",
                "name": a.name or "",
                "path": a.path or "",
                "id": a.id or "",
                "schedule": getattr(a, "schedule", None) or "manual",
                "url": getattr(a, "url", None) or "",
                "dsnEnv": getattr(a, "dsn_env", None) or "",
                "query": getattr(a, "query", None) or "",
                "branch": getattr(a, "branch", None) or "",
                "accessList": getattr(a, "access", None) or "",
            }
            if getattr(a, "mcp", None):
                body = {
                    **body,
                    "kind": "mcp",
                    "name": a.name or a.mcp,
                    "mcpServer": a.mcp,
                    "tools": getattr(a, "tools", None) or "",
                }
            data = rag_add_source_view(root, body, c.mcp())
        else:
            raise FlowError("orch rag source list | orch rag source add --path <folder>")
    else:
        raise FlowError(f"unknown rag action {a.action}")
    if a.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0
    if a.action == "search":
        for hit in data.get("hits", []):
            print(
                f"{hit['score']:.3f}  {hit['path']}:{hit['line_start']}-{hit['line_end']}  "
                f"{hit.get('title') or hit['kind']}"
            )
            print(f"  {hit['text']}")
        return 0
    if a.action in ("status", "enable", "disable"):
        en = data.get("enabled")
        if en is not None:
            print(f"internal RAG: {'enabled' if en else 'disabled'}")
        if a.action == "status":
            print(
                f"chunks={data.get('chunks', 0)} files={data.get('files', 0)} "
                f"sources={len(data.get('sources') or [])} openGaps={data.get('openGaps', 0)}"
            )
        if not a.json:
            return 0
    if a.action == "doctor":
        for ch in data.get("checks", []):
            mark = "ok" if ch["ok"] else "x"
            print(f"  {mark}  {ch['name']:<22} {ch['detail']}")
        return 0 if data.get("ok") else 1
    if a.action == "gaps":
        for g in data.get("gaps", []):
            if g.get("status") == "open":
                print(f"{g['id']}  {g['query']}  ({g.get('reason') or ''})")
        return 0
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


def _generate_knowledge(c: Container, focus: str) -> int:
    runner = c.agent_runner()
    details = f", com foco em: {focus}" if focus else ""
    print("the knowledge skill is reading the code and the delivered cards (a few minutes)...", flush=True)
    from ..application.ports import AgentRequest

    model = c.model_policy.agent_id(c.model_policy.choose("knowledge", "knowledge").model)
    result = runner.run(
        AgentRequest(
            card=KNOWLEDGE_CARD,
            skill="knowledge",
            prompt=voc.KNOWLEDGE_PROMPT.format(details=details),
            cwd=c.config.root,
            model=model,
        )
    )
    proposals = len(c.knowledge().proposals())
    cost = f", {result.cost:.2f} USD" if result.cost else ""
    print(f"knowledge skill finished (exit {result.exit_code}{cost}); {proposals} proposal(s) waiting in Orch Studio")
    return 0 if result.ok else 1


def cmd_completion(c: Container, a) -> int:
    parser = build_parser()
    if a.install:
        print(completion.install(parser, a.shell, Path.home()))
    elif a.uninstall:
        print(completion.uninstall(a.shell, Path.home()))
    else:
        sys.stdout.write(completion.script(parser, a.shell))
    return 0


def cmd_agents(c: Container, a) -> int:
    if a.action == "set":
        if not a.file and sys.stdin.isatty():
            print("ERROR: provide --file or pipe the content on stdin", file=sys.stderr)
            return 2
        content = Path(a.file).read_text(encoding="utf-8") if a.file else sys.stdin.read()
        c.set_agents_block().execute(a.block, content)
        print(f"block '{a.block}' written")
        return 0
    view = c.agents_status().execute()
    print("Project blocks:")
    for name, filled in view.blocks.items():
        print(f"- {name}: {'filled' if filled else 'EMPTY'}")
    print(f"Last update: {view.last_update}")
    if not view.since:
        print("No reference commit: analyze the whole repository.")
    elif not view.changed_files:
        print(f"No code changes since {view.since}.")
    else:
        print(f"{len(view.changed_files)} file(s) changed since {view.since}:")
        for f in view.changed_files[:60]:
            print(f"  {f}")
        if len(view.changed_files) > 60:
            print(f"  ... and {len(view.changed_files) - 60} more")
        if view.likely_blocks:
            print("Likely affected blocks: " + ", ".join(view.likely_blocks))
    return 0


def cmd_new(c: Container, a) -> int:
    path = c.create_task().execute(a.card, a.title, a.type, a.severity, size=getattr(a, "size", None), sprint=a.sprint)
    from ..domain.sprints import card_sprint

    print(f"{a.type} task created at {path} (sprint {card_sprint(c.events.read(a.card))})")
    print(f"Next: orch run {a.card}")
    return 0


def cmd_whoami(c: Container, a) -> int:
    """The developer comes from git (user.name, user.email); --name/--email write git config (--global unless --repo)."""
    profile = c.profile()
    if a.name is not None or a.email is not None or a.avatar or a.no_avatar:
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not change the developer: run it yourself")
        avatar = None
        if a.avatar:
            import base64
            import mimetypes

            path = Path(a.avatar).expanduser()
            kind = mimetypes.guess_type(path.name)[0] or ""
            try:
                avatar = f"data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}"
            except OSError as error:
                raise FlowError(f"cannot read {path}: {error}") from error
        profile.change(a.name, a.email, everywhere=not a.repo, avatar=avatar, remove_avatar=a.no_avatar)
    me = c.resolve_identity().setup() if a.setup else c.resolve_identity().current()
    view = profile.view()
    if a.json:
        print(json.dumps({**me.to_dict(), "avatar": bool(view["avatar"])}, ensure_ascii=False))
        return 0
    if not me.user:
        print('user:   (none) git has no user.email: git config --global user.email "you@company.com"')
    else:
        print(f"user:   {me.user}")
    default_name = '- (git config --global user.name "Your Name")'
    print(f"name:   {me.name or default_name}")
    print(f"avatar: {'yes' if view['avatar'] else 'no (orch whoami --avatar photo.png, or Settings › Profile)'}")
    print(f"login:  {me.login} on {me.host}")
    print(f"client: {me.client} (this terminal, since {me.since[:10]})")
    return 0


def _sprint_line(sprint, today, cards: int | None = None) -> str:
    where = ""
    if sprint.closed_at:
        where = " · closed"
    elif sprint.contains(today):
        where = f" · day {sprint.day_of(today)} of {sprint.working_days()} (current)"
    elif sprint.last < today:
        where = " · ended"
    if sprint.goal:
        where += f" · {sprint.goal}"
    count = f" · {cards} card(s)" if cards is not None else ""
    return f"{sprint.id:<10} {sprint.name} · {sprint.start} → {sprint.end} · {sprint.working_days()} working days{where}{count}"


def cmd_sprint(c: Container, a) -> int:
    from ..application.use_cases.developers import today
    from ..domain.sprints import card_sprint

    sprints, day = c.sprints(), today(c.clock)
    cards = {card: card_sprint(c.events.read(card)) for card in c.repo.cards()}
    off = [d.strip() for d in (a.off or "").split(",") if d.strip()] if a.off is not None else None
    if a.action == "add":
        sprint = sprints.add(a.id, a.start, a.end, a.days, a.name, a.goal or "", off)
        print("sprint added: " + _sprint_line(sprint, day))
        return 0
    if a.action == "edit":
        if not a.id:
            raise FlowError("usage: orch sprint edit <sprint> [--name] [--start] [--end|--days] [--goal] [--off d1,d2]")
        in_sprint: dict[str, list[str]] = {}
        for card, sid in cards.items():
            in_sprint.setdefault(sid, []).append(card)
        sprint, moved = sprints.edit(a.id, in_sprint, a.name, a.start, a.end, a.days, a.goal, off)
        print("sprint changed: " + _sprint_line(sprint, day))
        for before, after in moved:
            print(
                f"  sprint {after.id} moved: {before.start}..{before.end} → {after.start}..{after.end} (it had no cards)"
            )
        return 0
    if a.action == "close":
        if not a.id:
            raise FlowError("usage: orch sprint close <sprint> [--to <sprint>] (moves its open cards there)")
        open_cards = sorted(
            card for card, sid in cards.items() if sid == a.id and c.studio().summary(card).get("situation") != "done"
        )
        if open_cards and not a.to:
            raise FlowError(
                f"sprint {a.id} has open cards ({', '.join(open_cards)}): say where they go with --to <sprint>"
            )
        for card in open_cards:
            c.move_to_sprint().execute(card, a.to, f"sprint {a.id} closed")
        sprint = sprints.close(a.id)
        print(
            f"sprint {sprint.id} closed on {sprint.end}"
            + (f"; {len(open_cards)} open card(s) → {a.to}" if open_cards else "")
        )
        return 0
    if a.action == "move":
        if not a.id or not a.card:
            raise FlowError("usage: orch sprint move <card> <sprint> [--reason ...]")
        before, sprint = c.move_to_sprint().execute(a.id, a.card, a.reason or "")
        print(f"card {a.id}: sprint {before or '-'} → {sprint.id}")
        return 0
    if a.action == "remove":
        if not a.id:
            raise FlowError("usage: orch sprint remove <sprint>")
        sprint = sprints.remove(a.id, sorted(card for card, s in cards.items() if s == a.id))
        print(f"sprint {sprint.id} removed")
        return 0
    calendar = sprints.calendar()
    if a.action == "current":
        sprint = calendar.current(day)
        if sprint is None:
            print(f"no sprint covers {day.isoformat()}; create one: orch sprint add")
            return 1
        print(sprint.id if a.quiet else _sprint_line(sprint, day, sum(1 for s in cards.values() if s == sprint.id)))
        return 0
    if a.json:
        print(
            json.dumps(
                [
                    {
                        **s.to_dict(),
                        "working_days": s.working_days(),
                        "current": s.contains(day),
                        "cards": sorted(card for card, x in cards.items() if x == s.id),
                    }
                    for s in calendar.sprints
                ],
                ensure_ascii=False,
            )
        )
        return 0
    if not calendar.sprints:
        print("no sprints yet; create the first: orch sprint add --start YYYY-MM-DD --days 10")
        return 0
    for sprint in calendar.sprints:
        print(_sprint_line(sprint, day, sum(1 for s in cards.values() if s == sprint.id)))
    return 0


def cmd_scaffold(c: Container, a) -> int:
    print(f"created {c.scaffold().execute(a.card, a.artifact, a.step, a.slug, a.force)}")
    return 0


def cmd_lint(c: Container, a) -> int:
    outcome = c.lint().execute(a.card, a.strict)
    for line in outcome.repository_warnings:
        print(line)
    for card, report in outcome.reports.items():
        print(f"== {card}")
        for line in report.errors + report.warnings:
            print(line)
        if report.ok:
            print(f"OK ({len(report.warnings)} warning(s))")
    return 0 if outcome.ok else 1


ACTION_VERB = {
    "approve": "approve",
    "deploy": "record deploys",
    "validate": "validate in homologação",
    "verdict": "choose the verdict",
    "accept": "accept findings",
    "commit": "commit",
}
HOW_TO_DECIDE = {
    "approve": "the developer chooses Aprovar in 'Aprovar {card} (...)?' or types /orch-approve {card}",
    "deploy": "the developer chooses where it was published in 'Deploy de {card}?'",
    "validate": "the developer chooses what they validated in 'Validação de {card}?'",
    "verdict": "the developer chooses the verdict in 'Veredito de {card}?'",
    "accept": "the developer chooses the findings in 'Aceitar quais achados de {card}?'",
    "commit": "the developer chooses Commitar in 'Commitar {card} (...)?'",
}


def _developer_decision(
    c: Container, card: str, action: str, targets: list[str] | None = None, value: str | None = None
) -> dict:
    """Who decides here. Own terminal: the developer. Orchestrator (ORCH_AGENT): nobody. Claude Code: the developer,
    through the grant their own choice in the chat left (domain/grants.py); spending it here."""
    if c.env.get("ORCH_AGENT"):
        raise FlowError(
            f"agents do not {ACTION_VERB[action]}: the orchestrator (ORCH_AGENT) runs this process; "
            "a developer decides in Claude Code or in their own terminal"
        )
    if not c.env.get("CLAUDECODE"):
        return {"by": "terminal", "targets": None}
    grant = c.grants.take(card, action, targets, value)
    if not grant:
        raise FlowError(
            f"no decision from the developer for {card} in this chat ({action}): "
            + HOW_TO_DECIDE[action].format(card=card)
        )
    return grant


def cmd_commit(c: Container, a) -> int:
    """A developer commits what the build left in the working tree (a task, or a fix round); the flow then goes on."""
    use_case = c.commit_changes()
    pending = use_case.pending(a.card)
    if pending is None:
        raise FlowError(f"nothing of {a.card} is waiting to be committed")
    grant = _developer_decision(c, a.card, "commit")
    print(f"Commit of {pending.scope}: {a.message or pending.message}")
    for path in pending.files:
        print(f"  {path}")
    if not pending.files:
        print("  (no changed file: the round is closed without a commit)")
    if not a.yes and grant.get("by") == "terminal":
        if not sys.stdin.isatty():
            raise FlowError("no terminal to confirm: pass --yes")
        if input("Commit? [y/N] ").strip().lower() not in ("y", "yes", "s", "sim"):
            print("nothing committed")
            return 1
    sha, message = use_case.execute(
        a.card, c.vcs.user_name() or "unknown", a.message, via=grant.get("by") or "terminal"
    )
    print(f"committed {sha}: {message}" if sha else "nothing to commit; the round is closed")
    print(f"Next: orch run {a.card}")
    return 0


def cmd_session(c: Container, a) -> int:
    """Chat sessions with an agent outside the flow of skills (Orch Studio drives them; the terminal works too)."""
    chat = c.sessions()
    developer = c.vcs.user_name() or "unknown"
    if a.action == "list":
        for s in chat.all():
            where = f"{s['card']} {s['task']}".strip() or "-"
            print(f"{s['id']}  {s['status']:<6} {where:<16} {s['turns']} turn(s)  {s['cost']:.2f} USD  {s['title']}")
        return 0
    if a.action == "new":
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not open sessions: a developer opens them in Orch Studio")
        session = chat.open(a.title or "", developer, (a.card or "").upper() or None, (a.task or "").upper() or None)
        print(session)
        return 0
    if not a.session:
        raise FlowError(f"which session? orch session {a.action} SESSION-n")
    session = a.session.upper()
    if a.action == "say":
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not talk to sessions: the developer writes in Orch Studio")
        meta = chat.say(session, a.text or "", developer)
        print(f"{session}: turn {meta['turns']} done ({float(meta['cost'] or 0):.2f} USD so far)")
        return 0
    if a.action == "commit":
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not commit: the developer commits in Orch Studio or in their terminal")
        print(f"committed {chat.commit(session, developer, a.message or '')}")
        return 0
    if a.action == "close":
        chat.close(session, developer)
        print(f"{session} closed")
        return 0
    view = chat.view(session)
    print(f"{view['id']}: {view['title']} ({view['status']}, {view['turns']} turn(s), {view['cost']:.2f} USD)")
    for item in view["chat"]:
        if item.get("event") == "message":
            print(f"\n> {item.get('by')}: {item.get('text')}")
        elif item.get("event") == "text":
            print(f"  {item.get('text')}")
    return 0


def cmd_approve(c: Container, a) -> int:
    use_case = c.approve()
    if a.card is None:
        raise FlowError("which card? orch approve <card>")
    grant = None if a.dry_run else _developer_decision(c, a.card, "approve", [a.target] if a.target else None)
    if a.target is None or a.dry_run:
        items = use_case.pending(a.card) if a.target is None else [(a.target, "named explicitly")]
        if not items:
            raise FlowError(f"nothing waiting for a developer; run: orch run {a.card}")
        print("Waiting for your approval:")
        for target, what in items:
            print(f"  {target}: {what}")
        if a.dry_run:
            print(f"To approve: choose Aprovar in the chat (/orch-run, /orch-approve) or run orch approve {a.card}")
            return 0
        if not a.yes and grant.get("by") == "terminal":
            if not sys.stdin.isatty():
                raise FlowError(
                    "no terminal to confirm: pass --yes or name the artifact (orch approve <card> <artifact>)"
                )
            if input("Approve? [y/N] ").strip().lower() not in ("y", "yes", "s", "sim"):
                print("nothing approved")
                return 1
    targets = [a.target] if a.target else (grant.get("targets") or [None])
    for target in targets:
        for result in use_case.execute(a.card, target, agent_session=False, via=grant["by"]):
            if result.skipped:
                print(f"skipped: {result.target}")
            else:
                ratio = f" (human edits {result.edit_ratio:.0%})" if result.edit_ratio is not None else ""
                print(f"approved: {result.target}{ratio}")
    return 0


def cmd_verdict(c: Container, a) -> int:
    grant = _developer_decision(c, a.card, "verdict", value=a.verdict)
    c.decide().verdict(a.card, a.verdict, a.reason or "", grant["by"])
    print(f"verdict of {a.card}: {a.verdict}")
    return 0


def cmd_accept(c: Container, a) -> int:
    ids = [f.upper() for f in a.findings]
    grant = _developer_decision(c, a.card, "accept", ids)
    for fid in c.decide().accept(a.card, ids, a.reason, grant["by"]):
        print(f"accepted: {fid}")
    return 0


def cmd_deploy(c: Container, a) -> int:
    from ..domain.rollout import environment

    try:
        env = environment(a.env).value
    except ValueError as error:
        raise FlowError(str(error)) from error
    grant = _developer_decision(c, a.card, "deploy", value=env)
    d = c.rollout().deploy(a.card, env, a.version or "", a.flag or "", a.rollout or "", a.pipeline or "", grant["by"])
    print(f"{a.card}: {d.version} published in {d.env.value} by {d.by} at {d.at}")
    print(f"next: orch run {a.card}")
    return 0


def cmd_validate(c: Container, a) -> int:
    items = [("REGRESSION" if i.lower().startswith("regress") else i.upper()) for i in a.items]
    grant = _developer_decision(c, a.card, "validate", items)
    done = c.rollout().validate(a.card, items, not a.failed, a.evidence or "", a.note or "", grant["by"])
    for v in done:
        print(f"{v.item}: {'validated' if v.ok else 'FAILED'} in homologação {v.version}")
    status = c.rollout().status(a.card)
    print("missing: " + ", ".join(status.missing) if status.missing else f"all validated; next: orch run {a.card}")
    return 0


def cmd_rollout(c: Container, a) -> int:
    s = c.rollout().status(a.card)
    h, p = s.homolog, s.production
    print(f"homologação: {h['version'] + ' by ' + h['by'] + ' at ' + h['at'] if h else 'not published'}")
    for i in s.items:
        mark = {"ok": "ok", "failed": "FAILED", "pending": "pending"}[i["state"]]
        print(f"  {i['item']:14} {mark:8} {i['text'][:80]}" + (f"  [{i['evidence']}]" if i["evidence"] else ""))
    print(f"produção: {p['version'] + ' by ' + p['by'] + ' at ' + p['at'] if p else 'not published'}")
    return 0


def cmd_serve(c: Container | None, a) -> int:
    from .server import serve

    project = Path(a.project).expanduser().resolve() if a.project else None
    if project is None:
        here = Path.cwd()
        project = next((p for p in (here, *here.parents) if (p / ".orch").is_dir()), None)
    return serve(a.port, not a.no_open, project, desktop=a.desktop)


def cmd_update(c: Container | None, a) -> int:
    """Where updates come from (install.sh records it) and whether there is a newer orch. The update itself runs
    from Orch Studio (Projects), which also refreshes Orch Studio of each project and restarts on the new code."""
    import os

    from ..infrastructure import updates, workspace

    home = workspace.config_home(dict(os.environ))
    if a.record:
        updates.record_install(home, a.record, path=a.path or "", index=a.index or "", spec=a.spec or "")
        print(f"orch {VERSION}: updates come from {a.record} {a.path or a.index or ''}".rstrip())
        return 0
    result = updates.check(home, dict(os.environ), refresh=True)
    if result.get("error"):
        print(f"could not check: {result['error']}", file=sys.stderr)
        return 1
    if result["available"]:
        print(f"orch {result['latest']} is available (you have {VERSION}); update from Orch Studio, Projects")
    else:
        print(f"orch {VERSION} is up to date")
    return 0


def cmd_app(c: Container | None, a) -> int:
    from . import desktop

    folder = Path(a.dir).expanduser() if a.dir else None
    if a.action == "uninstall":
        removed = desktop.uninstall(folder)
        print(f"removed {removed}" if removed else f"{desktop.app_path(folder)} is not installed")
        return 0
    if a.action == "path":
        print(desktop.app_path(folder))
        return 0
    try:
        done = desktop.install(folder, login_shell=not a.no_login_shell)
    except desktop.DesktopError as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 2
    print(f"installed {done.path}")
    print(desktop.install_followup_message(done))
    if done.relaunched:
        from .cli_i18n import t as cli_t

        print(cli_t("cli.app.install.relaunched"))
    if a.open and not done.relaunched:
        import subprocess

        subprocess.run(["open", str(done.path)])
    return 0


def cmd_mod(c: Container | None, a) -> int:
    """The Claude Code mod's own door to the flow (orch-studio): state, the developer's approval, usage, install."""
    from . import claude_mod

    try:
        if a.action == "install":
            done = claude_mod.install(dict(os.environ))
            print(f"installed {claude_mod.PLUGIN_ID} {done.version} (marketplace {done.marketplace})")
            print("open sessions load it with /reload-plugins; new sessions load it on their own")
            return 0
        if a.action == "uninstall":
            print("removed" if claude_mod.uninstall(dict(os.environ)) else f"{claude_mod.PLUGIN_ID} is not installed")
            return 0
        if a.action == "path":
            print(claude_mod.home_dir(dict(os.environ)))
            return 0
        if a.action == "state":
            print(json.dumps(claude_mod.state(c), ensure_ascii=False))
        elif not c.config.orch_dir.is_dir():
            raise FlowError(f"{c.config.root} is not an orch repository")
        elif a.action == "approve":
            if not a.card:
                raise FlowError("which card? orch mod approve <card> [target]")
            for line in claude_mod.approve(c, a.card, a.target):
                print(line)
        elif a.action == "brief":
            print(json.dumps(claude_mod.brief(c, a.card), ensure_ascii=False))
        elif a.action == "grant":
            if not (a.card and a.target):
                raise FlowError("orch mod grant <card> <approve|commit|verdict|accept|deploy|validate> [--targets ...]")
            claude_mod.grant(c, a.card, a.target, a.targets or None, a.value)
            print(f"granted: {a.target} of {a.card}")
        elif a.action == "answer":
            if not (a.card and a.target and a.text):
                raise FlowError('orch mod answer <card> <QUESTION-n> --text "..."')
            print(claude_mod.answer(c, a.card, a.target, a.text))
        elif a.action == "usage":
            if not a.card:
                raise FlowError("which card? orch mod usage <card> --tokens-in N ...")
            numbers = {
                "tokens_in": a.tokens_in,
                "tokens_out": a.tokens_out,
                "cache_read": a.cache_read,
                "cache_write": a.cache_write,
                "ms": a.ms,
            }
            print(json.dumps(claude_mod.record_usage(c, a.card, numbers, a.model), ensure_ascii=False))
        elif a.action == "commit-context":
            print(json.dumps(claude_mod.commit_context(c, (a.session or "").upper() or None), ensure_ascii=False))
        elif a.action in ("pane", "git", "open"):
            print(json.dumps(_mod_pane(c, a), ensure_ascii=False))
    except claude_mod.ModError as error:
        raise FlowError(str(error)) from error
    return 0


def _mod_pane(c: Container, a) -> dict:
    """The Orch Studio pane of the mod: one tab of data (pane), the developer's source control (git) or the full studio
    on the same view (open). Refused to agents, like every developer's action."""
    from .claude_mod import pane

    view = (a.card or "board").lower()
    try:
        if a.action == "pane":
            if view == "board":
                return pane.board(c)
            if view == "card":
                if not a.target:
                    raise FlowError("which card? orch mod pane card <card>")
                return pane.card_view(c, a.target)
            if view == "runs":
                return pane.runs(c)
            if view == "git":
                return pane.git_view(c)
            if view == "diff":
                return pane.diff(c, a.target or "", bool(a.staged))
            if view == "usage":
                return pane.usage(c, a.period or "sprint", a.start, a.end, a.sprint)
            raise FlowError("orch mod pane board|card <card>|runs|git|diff <path> [--staged]|usage [--period ...]")
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not use the pane: source control and the studio are the developer's")
        if a.action == "git":
            return pane.git_action(c, view, list(a.targets or []), a.text or "")
        return pane.open_studio(c, view, a.target)
    except ValueError as error:
        raise FlowError(str(error)) from error


def cmd_fix(c: Container, a) -> int:
    ids = [f.upper() for f in a.findings]
    c.decide().fix(a.card, ids, a.reason or "", c.control_workflow())
    print(f"sent to the build: {', '.join(ids)}; run: orch run {a.card}")
    return 0


def cmd_models(c: Container, a) -> int:
    """Which LLM runs each step: show (the team's rules, the developer's own changes and the result), set, check."""
    settings = c.model_choices()
    action = a.action or "show"
    if action in ("set", "reset"):
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not change the model settings: a developer does")
        view = settings.change(a.scope, a.mode, a.fixed, a.skill, a.model, reset=action == "reset")
        if a.json:
            print(json.dumps(view, ensure_ascii=False))
            return 0
        where = "this machine (~/.config/orch/models.json)" if a.scope == "mine" else ".orch/config.json (commit it)"
        print(f"saved for {'you' if a.scope == 'mine' else 'the team'} in {where}")
        action = "show"
    if action == "check":
        if c.env.get("ORCH_AGENT"):
            raise FlowError("agents do not test the models: a developer does (orch models check)")
        data = settings.check(_probe_model(c))
        if a.json:
            print(json.dumps(data, ensure_ascii=False))
            return 0
        for name, result in data["models"].items():
            print(f"  {name:<8} {'ok' if result['ok'] else 'not available: ' + result['error'][:120]}")
        return 0
    view = settings.view()
    if a.json:
        policy = c.model_policy
        print(
            json.dumps(
                {
                    **view,
                    "rules": {
                        "default": policy.default,
                        "by_phase": policy.by_phase,
                        "by_skill": policy.by_skill,
                        "by_activity": policy.by_activity,
                    },
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0
    team, mine = view["team"], view["mine"]
    print(
        f"Team: {'fixed ' + team['fixed'] if team['mode'] == 'fixed' else 'automatic'} (.orch/config.json)  ·  "
        f"you: {'fixed ' + mine['fixed'] if mine['mode'] == 'fixed' else 'automatic'}"
        f"{', ' + str(mine['changes']) + ' change(s)' if mine['changes'] else ''} (this machine)"
    )
    print(f"  {'step':<13} {'part':<7} {'runs on':<9} decided by")
    for step in view["steps"]:
        print(f"  {step['skill']:<13} {step['part']:<7} {step['effective'] or '(agent)':<9} {step['rule']}")
    available = (view.get("available") or {}).get("models") or {}
    if available:
        print(
            "Available here: "
            + ", ".join(f"{n} {'ok' if r.get('ok') else 'no'}" for n, r in available.items())
            + f" (checked {str(view['available'].get('checked_at'))[:16]}; again: orch models check)"
        )
    else:
        print("Which ones this Claude Code may use: orch models check")
    return 0


def _probe_model(c: Container):
    """One minimal call per model with the agent's command (Claude Code): the ones that answer may be used here."""
    import subprocess

    command = c.config.orchestrator["agent"]["command"][0]

    def once(agent_id: str) -> tuple[bool, str]:
        try:
            done = subprocess.run(
                [
                    command,
                    "-p",
                    "Answer with the single word ok.",
                    "--model",
                    agent_id,
                    "--max-turns",
                    "1",
                    "--output-format",
                    "json",
                ],
                capture_output=True,
                text=True,
                timeout=120,
                env={k: v for k, v in c.env.items() if k not in ("ORCH_AGENT",)},
            )
        except (OSError, subprocess.TimeoutExpired) as error:
            return False, str(error)
        payload = None
        for line in reversed(done.stdout.strip().splitlines()):
            try:
                payload = json.loads(line)
                break
            except ValueError:
                continue
        if isinstance(payload, dict) and (payload.get("is_error") or done.returncode != 0):
            # the reason Claude Code gives (model not found, not in the plan...), not the whole JSON
            reason = (
                payload.get("result") or payload.get("error") or payload.get("subtype") or f"exit {done.returncode}"
            )
            return False, str(reason)
        if done.returncode != 0:
            lines = (done.stderr or done.stdout).strip().splitlines()
            return False, lines[-1] if lines else f"exit {done.returncode}"
        return True, ""

    def run(name: str, agent_id: str) -> tuple[bool, str]:
        ok, error = once(agent_id)
        if not ok and agent_id != name:  # a full id this Claude Code does not know yet: try its alias
            ok_alias, error_alias = once(name)
            if ok_alias:
                return True, ""
            error = f"{agent_id}: {error} · {name}: {error_alias}"
        return ok, error

    return run


def cmd_gate(c: Container, a) -> int:
    view = c.describe_gate().execute(a.card)
    if a.json:
        print(json.dumps(view.to_dict(), ensure_ascii=False, indent=2))
        return 0
    print(f"{view.card}: {view.status} at stage {view.stage}" + (f" - {view.reason}" if view.reason else ""))
    if view.choice:
        print(f"Decision for the developer: {view.choice}")
    for target, what in view.waiting:
        print(f"  waiting: {target}: {what}")
    if view.open_questions:
        print(f"  open questions: {', '.join(view.open_questions)}")
    return 0


def cmd_questions(c: Container, a) -> int:
    found = c.list_questions().execute(a.card, include_answered=a.all)
    if a.json:
        print(json.dumps({"card": a.card, "questions": [p.to_dict() for p in found]}, ensure_ascii=False, indent=2))
        return 0
    if not found:
        print(f"{a.card}: no open questions")
        return 0
    for p in found:
        q = p.question
        print(f"{q.id} [{q.status}] ({p.document}) {q.text}")
        for i, option in enumerate(q.options, 1):
            print(f"    {i}. {option}")
        if q.answer:
            print(f"    resposta: {q.answer}")
    if any(p.question.open for p in found):
        print(f"Answer them one by one: orch answer {a.card}  (or /orch-run in Claude Code)")
    return 0


def _ask_one(q) -> str:
    print(f"\n{q.id}: {q.text}")
    for i, option in enumerate(q.options, 1):
        print(f"  {i}. {option}")
    hint = f"number 1-{len(q.options)} or type your answer" if q.options else "type your answer"
    while True:
        reply = input(f"Answer ({hint}; empty skips): ").strip()
        if not reply:
            return ""
        if reply.isdigit() and q.options:
            index = int(reply)
            if 1 <= index <= len(q.options):
                return q.options[index - 1]
            print(f"  choose 1-{len(q.options)} or type the answer")
            continue
        return reply


def cmd_answer(c: Container, a) -> int:
    use_case = c.answer_question()
    orchestrator = bool(c.env.get("ORCH_AGENT"))
    if a.question and a.text is not None:
        if c.env.get("CLAUDECODE") and not orchestrator and not c.grants.heard(a.text):
            raise FlowError(
                "the answer must be exactly what the developer chose or typed: the option's label (not its "
                "description, not a rewrite) or their own text. Details you want to add go in the "
                "artifact, not in the answer"
            )
        pending = use_case.execute(a.card, a.question, a.text, orchestrator, a.artifact)
        print(f"answered: {pending.question.id} in {pending.document}")
    else:
        if not interactive_session(c.env, getattr(a, "no_input", False)):
            raise FlowError(f'no terminal to ask in: orch answer {a.card} QUESTION-n --text "..."')
        open_ones = [
            p for p in c.list_questions().execute(a.card) if not a.question or p.question.id == a.question.upper()
        ]
        if not open_ones:
            print(f"{a.card}: no open questions")
        for p in open_ones:
            reply = _ask_one(p.question)
            if not reply:
                print("  skipped")
                continue
            use_case.execute(a.card, p.question.id, reply, orchestrator, p.target)
            print(f"  answered: {p.question.id}")
    left = c.list_questions().execute(a.card)
    if left:
        print(f"Still open: {', '.join(p.question.id for p in left)}")
    else:
        print(f"No open questions. Next: orch run {a.card} (or approve: orch approve {a.card})")
    return 0


def cmd_reject(c: Container, a) -> int:
    c.reject().execute(a.card, a.target, a.reason)
    print(f"back to draft: {a.target}")
    return 0


def cmd_event(c: Container, a) -> int:
    c.record_skill_run().execute(
        a.card, a.skill, a.phase, a.version, a.artifact, a.step, a.outcome, a.note, a.tokens_in, a.tokens_out, a.cost
    )
    print("event recorded")
    return 0


def cmd_verify(c: Container, a) -> int:
    command = a.command[1:] if a.command and a.command[0] == "--" else a.command
    result = c.verify().execute(a.card, a.step, command)
    masked = f" ({result.redactions} value(s) masked)" if result.redactions else ""
    print(f"exit_code {result.exit_code}; evidence at {result.evidence}{masked}")
    if result.blocked:
        print("attempt limit reached: prompt marked as blocked; escalate to a developer")
    return result.exit_code


def cmd_test_run(c: Container, a) -> int:
    use_case = c.run_test_suite()
    if a.list:
        for name in sorted(c.config.test_suites):
            print(name)
        return 0
    if not a.suite:
        print("ERROR: provide the suite name (orch test-run <card> <suite>)", file=sys.stderr)
        return 2
    out = use_case.execute(a.card, a.suite, keep_up=a.keep_up)
    run = out.run
    print(
        f"suite {run.suite}: {len(run.tests)} test(s), {run.count('passed')} passed, {run.count('failed')} failed, "
        f"{run.count('skipped')} skipped; environment {'ok' if run.environment_ok else 'NOT healthy'}; "
        f"exit_code {run.exit_code}"
    )
    for case, result in sorted(run.results.items(), key=lambda kv: int(kv[0].split("-")[1])):
        print(f"  {case}: {result}")
    if run.unlinked:
        print(
            f"WARN   {run.unlinked} test(s) without a TC id in the name; they count for the suite but not for the trace"
        )
    for case in out.unknown_cases:
        print(f"WARN   {case} was reported by the suite but does not exist in the test plan")
    for case in out.missing_cases:
        print(f"WARN   {case} is automated in the test plan but no test of this suite reported it")
    if not run.tests and run.environment_ok:
        print("WARN   no JUnit report found; check 'reports' in the suite configuration")
    masked = f" ({out.redactions} value(s) masked)" if out.redactions else ""
    print(f"run saved at {out.run_file}; evidence at {out.evidence}{masked}")
    print("test-report.md updated" if out.report_updated else "test-report.md not found yet; results kept in the run")
    return 0 if run.ok else 1


def cmd_run(c: Container, a) -> int:
    from ..application.use_cases.orchestration import RunOptions

    if not c.vcs.is_repository():
        raise FlowError(
            "this folder is not a git repository: each build step is a commit and the review reads the "
            'diff. Run: git init && git add -A && git commit -m "initial"'
        )
    if a.model and a.model not in ("auto", "haiku", "sonnet", "opus", "fable"):
        raise FlowError("--model is haiku, sonnet, opus, fable or auto")
    if getattr(a, "detach", False) and not a.dry_run:
        return _run_detached(c, a)
    options = RunOptions(until=a.until, dry_run=a.dry_run, model=None if a.model in (None, "auto") else a.model)
    out = c.run_workflow().execute(a.card, options, progress=lambda message: print(message, flush=True))
    if a.dry_run:
        print(f"Stage: {out.stage}")
        for activity in out.planned:
            print(f"would run: {activity.describe()}" + (" [parallel]" if activity.parallel else ""))
    print(f"Workflow {out.status.value} at stage {out.stage}: {out.message}")
    if out.command:
        print(f"Next, by the developer: {out.command}")
    if out.executed:
        failed = sum(1 for e in out.executed if not e.ok)
        print(f"{len(out.executed)} activit(ies) in this run, {failed} failed, cost {out.cost:.2f} USD")
    return 1 if out.status.value == "blocked" else 0


def _run_detached(c: Container, a) -> int:
    """orch run in the background (the Claude Code mod starts it): the terminal stays free while agents work; the
    workflow lock keeps one run per card, and .orch/cache/runs/<card>.log (the log Orch Studio shows) keeps what it
    printed."""
    import os
    import subprocess

    from ..infrastructure.orchestration import FileWorkflowLock

    holder = FileWorkflowLock(c.repo).holder(a.card)
    if holder:
        print(f"{a.card} is already running ({holder.get('owner')}); follow: orch workflow status {a.card}")
        return 0
    log = c.config.orch_dir / "cache" / "runs" / f"{a.card}.log"  # where Orch Studio reads a run's log
    log.parent.mkdir(parents=True, exist_ok=True)
    package = str(Path(__file__).resolve().parents[2])
    argv = (
        [
            sys.executable,
            "-c",
            "import sys; from orchstudio.interface.cli import main; sys.exit(main(sys.argv[1:]))",
            "run",
            a.card,
        ]
        + (["--until", a.until] if a.until else [])
        + (["--model", a.model] if a.model else [])
    )
    env = {**os.environ, "PYTHONPATH": package + os.pathsep + os.environ.get("PYTHONPATH", "")}
    flags = (
        {"start_new_session": True}
        if os.name != "nt"
        else {"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
    )
    with open(log, "w", encoding="utf-8") as out:
        process = subprocess.Popen(
            argv, cwd=c.config.root, env=env, stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT, **flags
        )
    print(
        f"started {a.card} in the background (pid {process.pid}); follow: orch workflow status {a.card}; "
        f"log: {log.relative_to(c.config.root)}"
    )
    return 0


def cmd_workflow(c: Container, a) -> int:
    control = c.control_workflow()
    actor = c.vcs.user_name() or "unknown"
    if a.action == "list":
        for card in c.repo.cards():
            v = c.workflow_status().execute(card)
            print(f"{card}: {v.status} at {v.stage}" + (f" - next: {v.command}" if v.command else ""))
        return 0
    if not a.card:
        print("ERROR: provide the card", file=sys.stderr)
        return 2
    if a.action == "cancel":
        control.cancel(a.card, actor)
        print(f"cancel requested for {a.card}; the running workflow stops after the current activity")
    elif a.action == "retry":
        control.retry(a.card, actor)
        print(f"failure counters of {a.card} cleared; run: orch run {a.card}")
    elif a.action == "unlock":
        print("lock released" if control.unlock(a.card) else "no lock to release")
    else:
        v = c.workflow_status().execute(a.card)
        print(f"Task {v.card}: {v.status} at stage {v.stage}" + (f" (by {v.running_by})" if v.running_by else ""))
        if v.message:
            print(f"Last outcome: {v.message}")
        if v.command:
            print(f"Next, by the developer: {v.command}")
        print(
            f"Runs: {v.runs} | activities: {len(v.activities)} | cost {v.cost:.2f} USD | "
            f"tokens {v.tokens_in}/{v.tokens_out}"
        )
        shown = v.activities if a.action == "history" else v.activities[-10:]
        for e in shown:
            mark = "ok" if e.get("ok") else "FAILED"
            print(
                f"  {e.get('ts')} {mark:6} {e.get('key')} attempt {e.get('attempt', 1)}"
                + (f" - {str(e.get('error'))[:160]}" if not e.get("ok") and e.get("error") else "")
            )
    return 0


def cmd_skills(c: Container, a) -> int:
    versions = c.skill_versions
    if a.action == "release":
        release = c.release_skill()
        if a.name:
            r = release.execute(a.name, a.bump, a.note or "", agent_session=c.agent_session)
            print(f"{a.name} {r.previous or '-'} -> {r.version} ({r.bump}) released by {r.released_by}")
        else:  # every skill that changed, as one decision of the developer
            pending = release.pending()
            if not pending:
                print("OK: every skill change is already released")
                return 0
            print(f"{len(pending)} skill(s) changed without a release: {', '.join(pending)}")
            note = a.note or ""
            if not a.yes:
                if not sys.stdin.isatty():
                    print(
                        "ERROR: confirm with --yes (and give --note) to release them without a terminal",
                        file=sys.stderr,
                    )
                    return 2
                note = note or input("What changed (goes to each CHANGELOG): ").strip()
                if input(f"Release them as {a.bump}? [y/N] ").strip().lower() not in ("y", "yes", "s", "sim"):
                    print("nothing released")
                    return 1
            for name, r in release.execute_all(a.bump, note, agent_session=c.agent_session):
                print(f"  {name} {r.previous or '-'} -> {r.version}")
            print(f"{len(pending)} skill(s) released as {a.bump} by {c.vcs.user_name()}")
        print("commit SKILL.md, CHANGELOG.md and .orch/skills.lock.json together")
        return 0
    if a.action == "check":
        problems = versions.check()
        for line in problems:
            print(line)
        print("OK: every skill change is released" if not problems else f"{len(problems)} skill(s) out of process")
        return 1 if problems else 0
    if a.action == "history":
        for name, registered in sorted(versions.history().items()):
            if a.name and name != a.name:
                continue
            for r in registered.history:
                print(f"{name} {r.version} {r.released_at[:10]} {r.released_by} ({r.bump}): {r.note}")
        return 0
    for s in versions.statuses():
        print(f"{s.name:10} released {s.released_version or '-':8} on disk {s.disk_version or '-':8} {s.state.value}")
    return 0


def cmd_code_scan(c: Container, a) -> int:
    out = c.run_code_scan().execute(a.card)
    scan = out.scan
    print(
        f"{scan.id}: {scan.count('blocker')} blocker, {scan.count('major')} major, {scan.count('minor')} minor, "
        f"{scan.count('nit')} nit" + (f"; SonarQube {scan.sonar_status}" if scan.sonar_status else "")
    )
    for tool, info in scan.tools.items():
        print(f"  {tool}: {info.get('issues', 0)} issue(s)" + (f" - {info['error']}" if info.get("error") else ""))
    print(f"review.md updated: {out.findings_added} new FINDING, {out.findings_fixed} marked fixed")
    print("Quality gate: passed" if out.ok else "Quality gate: FAILED - " + "; ".join(out.failures))
    return 0 if out.ok else 1


def cmd_next(c: Container, a) -> int:
    v = c.next_action().execute(a.card)
    print(f"Type: {v.task_type} | Stage: {v.stage}")
    print(f"Next action: {v.hint}")
    if v.unblocked_step:
        print(f"Unblocked step: {v.unblocked_step}")
    if v.lint_errors:
        print(f"Attention: {v.lint_errors} lint error(s). Run: orch lint {a.card}")
    return 0


def cmd_trace(c: Container, a) -> int:
    matrix, path = c.trace().execute(a.card)
    print(matrix.to_markdown())
    print(f"saved to {path}")
    return 0


def cmd_index(c: Container, a) -> int:
    n = c.rebuild_index().execute()
    c.rebuild_studio_projection().execute()
    print(f"{n} task(s) indexed into {c.config.orch_dir / 'orch.db'}")
    return 0


def cmd_report(c: Container, a) -> int:
    print_report(c.report().execute(a.card, reindex=not a.no_index), a.card)
    return 0


def cmd_mr_check(c: Container, a) -> int:
    names = c.merge_request_check(a.token_env).execute(a.min)
    print(f"OK: merge request approved by {', '.join(names)}")
    return 0


def cmd_tracker(c: Container, a) -> int:
    kind = c.config.tracker["kind"]
    if a.action == "show":
        info = c.card_info(a.card)
        print(json.dumps({"tracker": kind, "card": a.card, **info}, ensure_ascii=False, indent=2))
        return 0
    use_case = c.sync_issue()
    if a.dry_run:
        update = use_case.build(a.card, a.attach)
        print(
            json.dumps(
                {
                    "tracker": kind,
                    "issue_id": update.issue_id,
                    "notes": update.notes,
                    "status": update.status,
                    "attachments": [p.name for p in update.attachments],
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0
    update = use_case.execute(a.card, a.attach)
    print(f"card {update.issue_id} updated in the tracker ({kind})")
    return 0


def cmd_eval(c: Container, a) -> int:
    if a.action == "compare":
        if not (a.ref and a.cand and a.skill and a.skill_version):
            raise FlowError("usage: orch eval compare REF CAND --skill S --skill-version V [--case NAME]")
        print(
            json.dumps(
                c.compare_eval().execute(Path(a.ref), Path(a.cand), a.skill, a.skill_version, a.case),
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0
    print("| Skill | Version | Cases | Mean score |\n| --- | --- | --- | --- |")
    for skill, version, n, mean in c.summarize_evals().execute():
        print(f"| {skill} | {version} | {n} | {mean:.3f} |")
    return 0


def cmd_ask(c: Container, a) -> int:
    rest = [w for w in a.rest if w != "--no-input"]
    args = build_parser().parse_args([a.target_command, *rest])
    questions = pending_questions(c, a.target_command, args)
    ready = not any(q["required"] and "only_if" not in q for q in questions)
    out = {"command": a.target_command, "given": rest, "questions": questions, "ready": ready}
    if ready:
        out["run"] = equivalent([a.target_command, *rest], [])
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


def cmd_hook(c: Container, a) -> int:
    return hooks.run(c, a.event, a.allow_write or [], use_grants=not a.no_grants)


def cmd_doctor(c: Container, a) -> int:
    """Checks this machine and this repository, keeps the result and, with --fix, solves what it can. While a
    required check fails, orch runs no other command."""
    if a.fix and c.env.get("ORCH_AGENT"):
        raise FlowError("agents do not fix the machine or the repository: run orch doctor --fix yourself")
    ask = interactive_session(c.env, a.no_input)

    def confirm(question: str) -> bool:
        if a.yes:
            print(f"  {question} yes (--yes)")
            return True
        if not ask:
            print(f"  {question} skipped (run orch doctor --fix in a terminal, or add --yes)")
            return False
        return input(f"  {question} [Y/n] ").strip().lower() in ("", "y", "yes", "s", "sim")

    only = set(a.fix_only) if a.fix_only else None
    report = c.health().check(fix=a.fix, confirm=confirm, only=only)
    if a.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["ok"] else 1
    for scope, title in (
        ("machine", "This machine (every repository)"),
        ("repo", f"This repository ({c.config.root.name})"),
    ):
        mine = [ch for ch in report["checks"] if ch["scope"] == scope]
        if not mine:
            continue
        print(title)
        for ch in mine:
            fixed = ch["fixed"] and not ch["fixed"].startswith("failed")
            mark = (
                "ok   "
                if ch["ok"] and not fixed
                else ("fixed" if ch["ok"] else ("FAIL " if ch["required"] else "warn "))
            )
            print(f"  [{mark}] {ch['name']}: {ch['detail']}")
            if ch["fixed"]:
                print(f"          {ch['fixed']}")
            if not ch["ok"] and ch["fix"]:
                how = {"auto": "orch doctor --fix", "partial": "orch doctor --fix (asks first)"}.get(ch["how"])
                print(f"          fix: {how + '  ·  ' if how else ''}{ch['fix']}")
    if report["ok"]:
        print("Ready: nothing pending. orch runs.")
        return 0
    print(f"{len(report['pending'])} pending item(s): orch runs no other command until they are fixed.")
    return 1


# ---------------------------------------------------------------- parser


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="orch", description="Deterministic engine of the skill-driven development flow")
    p.add_argument("--version", action="version", version=f"orch {VERSION}")
    sub = p.add_subparsers(dest="command_name", required=True)

    common = argparse.ArgumentParser(add_help=False)
    common.add_argument(
        "--no-input",
        action="store_true",
        help="never ask: fail listing what is missing (CI, agents and Claude Code never ask anyway)",
    )

    def add(name, handler, help_text):
        s = sub.add_parser(name, help=help_text, parents=[common])
        s.set_defaults(handler=handler)
        return s

    s = add("init", cmd_init, "prepare the repository and create or update AGENTS.md")
    s.add_argument(
        "--claude",
        action="store_true",
        default=None,
        help="also create a CLAUDE.md that points to AGENTS.md and the /orch-* commands",
    )
    s.add_argument(
        "--update-files",
        action="store_true",
        help="also overwrite templates, skills and CI jobs with the ones of this orch version",
    )
    s.add_argument(
        "--no-analysis",
        action="store_true",
        help="with --claude: do not run the init skill to read the code and fill AGENTS.md",
    )

    s = add("mcp", cmd_mcp, "MCP servers the agents use: list, test, add, remove, enable, disable, allow, block, "
            "login, logout, token, serve")  # fmt: skip
    s.add_argument("action", choices=["list", "test", "add", "remove", "enable", "disable", "allow", "block", "login",
                                      "logout", "token", "serve"])  # fmt: skip
    s.add_argument("target", nargs="?", help="server name")
    s.add_argument(
        "--scope",
        choices=["project", "local", "user"],
        default="project",
        help="add: project (.mcp.json, shared), local (only you, this project) or user (only you)",
    )
    s.add_argument("--catalog", help="add: a known server (github, atlassian, linear, notion, sentry, postgres)")
    s.add_argument("--url", help="add: address of a remote server")
    s.add_argument("--command", help="add: command that starts a local server")
    s.add_argument("--arg", action="append", help="add: argument of the command (repeat)")
    s.add_argument(
        "--key",
        action="append",
        help="add: NAME=ORCH_MCP_VAR, a value the server reads from an environment variable (repeat)",
    )
    s.add_argument("--tool", help="allow/block: the tool")
    s.add_argument("--link", action="store_true", help="login: sign in on another computer (prints a link)")
    s.add_argument("--no-test", action="store_true", help="add: do not test the connection")
    s.add_argument("--json", action="store_true")
    s.add_argument("--transport", choices=["stdio", "http"], help="serve: stdio or HTTP transport")
    s.add_argument("--host", default="127.0.0.1", help="serve: HTTP bind host")
    s.add_argument("--port", type=int, default=8765, help="serve: HTTP port")
    s.add_argument("--token-env", dest="token_env", help="serve: env var name for HTTP Bearer token")
    s.add_argument("--project", help="serve: project root to expose (default: open project)")
    s = add(
        "rag",
        cmd_rag,
        "project RAG: status, index, sync, search, doctor, gaps, source list, source add",
    )
    s.add_argument(
        "action",
        choices=[
            "status",
            "enable",
            "disable",
            "index",
            "sync",
            "search",
            "doctor",
            "gaps",
            "source",
            "create",
            "scaffold",
        ],
    )
    s.add_argument(
        "subaction",
        nargs="?",
        help="search: query text; source: list or add",
    )
    s.add_argument("--lang", choices=["python", "java"], help="create/scaffold: language")
    s.add_argument("--engine", choices=["plain", "framework"], help="create/scaffold: engine")
    s.add_argument("--embeddings", choices=["voyage", "openai", "ollama"], help="create/scaffold: embeddings")
    s.add_argument("--target", help="create/scaffold: destination folder (required for scaffold)")
    s.add_argument("--source", action="append", dest="sources", help="create/scaffold: source kind (repeatable)")
    expose_grp = s.add_mutually_exclusive_group()
    expose_grp.add_argument(
        "--expose-mcp", dest="expose_mcp", action="store_true", help="create/scaffold: include MCP server"
    )
    expose_grp.add_argument(
        "--no-expose-mcp", dest="expose_mcp", action="store_false", help="create/scaffold: omit MCP server"
    )
    s.set_defaults(expose_mcp=None)
    s.add_argument("--reranker", action="store_true", help="create/scaffold: enable reranker hook")
    s.add_argument(
        "--kind",
        default="folder",
        help="source add: folder|upload|git|web|sql|webhook|mcp",
    )
    s.add_argument(
        "--schedule",
        choices=["manual", "every_15m", "hourly", "daily", "on_commit"],
        default="manual",
        help="source add: sync schedule metadata",
    )
    s.add_argument("--name", help="source add: display name")
    s.add_argument("--path", help="source add: folder relative to the repository")
    s.add_argument("--url", help="source add: web source URL")
    s.add_argument("--dsn-env", dest="dsn_env", help="source add: SQL DSN environment variable name")
    s.add_argument("--query", help="source add: read-only SQL SELECT")
    s.add_argument("--branch", help="source add: git branch to read")
    s.add_argument("--id", help="source add: stable id")
    s.add_argument("--mcp", help="source add: connected MCP server name")
    s.add_argument("--tools", help="source add: comma-separated read-only MCP tool names")
    s.add_argument("--access", help="source add: comma-separated access tags for chunks")
    s.add_argument("--limit", type=int, default=10, help="search: max hits")
    s.add_argument("--json", action="store_true")

    s = add("knowledge", cmd_knowledge, "ADRs, rules and memories of the project: list, propose, accept, generate")
    s.add_argument("action", choices=["list", "propose", "accept", "discard", "add", "remove", "status", "generate"])
    s.add_argument("target", nargs="?", help="proposal id (adr/slug), ADR id, rule slug or MEMORY-n")
    s.add_argument("--kind", choices=["adr", "rule", "memory"])
    s.add_argument("--title")
    s.add_argument("--text")
    s.add_argument("--file", help="read the text from this file")
    s.add_argument("--reason", help="why the proposal matters (propose)")
    s.add_argument("--paths", help="rule: files it applies to, comma separated (src/**/*.java)")
    s.add_argument("--source", help="where it came from (card and DECISION-n, a developer)")
    s.add_argument("--status", choices=["proposed", "accepted", "rejected", "superseded", "deprecated"])
    s.add_argument(
        "--need",
        choices=["high", "medium", "low"],
        help="propose an ADR: high = hard to reverse or a real trade-off; medium = worth recording; low = optional",
    )
    s.add_argument("--supersedes", help="the ADR this one replaces (ADR-n); the old one is marked superseded")
    s.add_argument("--context", help="add an ADR: the problem, constraints and what motivated it")
    s.add_argument("--alternatives", help="add an ADR: what else was considered and why it was left out")
    s.add_argument("--consequences", help="add an ADR: gains, risks and debts")
    s.add_argument("--focus", help="generate: what to look at first")
    s.add_argument("--json", action="store_true")

    s = add("completion", cmd_completion, "print or install shell completion (bash, zsh, fish)")
    s.add_argument("shell", choices=list(completion.SHELLS))
    mode = s.add_mutually_exclusive_group()
    mode.add_argument("--install", action="store_true", help="enable it in the shell profile")
    mode.add_argument("--uninstall", action="store_true", help="remove it from the shell profile")

    s = add("agents", cmd_agents, "AGENTS.md blocks: status or set")
    s.add_argument("action", choices=["status", "set"])
    s.add_argument("block", nargs="?")
    s.add_argument("--file")

    s = add("new", cmd_new, "create a task (asks for what is missing when run in a terminal)")
    s.add_argument("card", nargs="?")
    s.add_argument("--title")
    s.add_argument("--type", choices=["feature", "bug", "hotfix"], help="feature, bug or hotfix (required)")
    s.add_argument("--severity", help="S1 to S4, or auto for triage to set it (bug and hotfix)")
    s.add_argument(
        "--size", choices=["small", "medium", "large"], help="feature size; without it the refinement suggests one"
    )
    s.add_argument("--sprint", help="the sprint the card belongs to (default: the current one; see orch sprint)")

    s = add("sprint", cmd_sprint, "sprints the cards belong to: list, current, add, edit, close, move a card, remove")
    s.add_argument(
        "action", nargs="?", choices=["list", "current", "add", "edit", "close", "move", "remove"], default="list"
    )
    s.add_argument("id", nargs="?", help="add/remove: the sprint id (e.g. 24); move: the card")
    s.add_argument("card", nargs="?", metavar="sprint", help="move: the sprint the card goes to")
    s.add_argument("--start", help="add/edit: first day, YYYY-MM-DD (default: the working day after the last sprint)")
    s.add_argument("--end", help="add/edit: last day, YYYY-MM-DD")
    s.add_argument(
        "--days", type=int, help="add/edit: length in working days instead of --end (default: as the last one)"
    )
    s.add_argument("--name", help="add/edit: the name shown (default: Sprint <id>)")
    s.add_argument("--reason", help="move: why the card changes sprint")
    s.add_argument("--goal", help="add/edit: what the team wants out of the sprint")
    s.add_argument("--off", help="add/edit: days off inside it (holidays), comma separated YYYY-MM-DD; empty clears")
    s.add_argument("--to", help="close: the sprint the open cards go to")
    s.add_argument("--quiet", action="store_true", help="current: print only the id")
    s.add_argument("--json", action="store_true")

    s = add("whoami", cmd_whoami, "the developer (from git) and the terminal every record is attributed to")
    s.add_argument("--setup", action="store_true", help="read git and this machine again and record them")
    s.add_argument("--name", help="write git config user.name")
    s.add_argument("--email", help="write git config user.email (your id in orch)")
    s.add_argument("--repo", action="store_true", help="write this repository's git config instead of --global")
    s.add_argument("--avatar", help="a PNG, JPEG or WebP image (at most 512 KB) for your avatar")
    s.add_argument("--no-avatar", action="store_true", help="remove the avatar")
    s.add_argument("--json", action="store_true")

    s = add("scaffold", cmd_scaffold, "create an artifact from its template")
    s.add_argument("card")
    s.add_argument("artifact")
    s.add_argument("--task", dest="step")
    s.add_argument("--slug")
    s.add_argument("--force", action="store_true")

    s = add("lint", cmd_lint, "validate artifacts, gates and approvals")
    s.add_argument("card", nargs="?")
    s.add_argument("--strict", action="store_true")

    s = add("approve", cmd_approve, "approve what the task is waiting for (developers only)")
    s.add_argument("card", nargs="?")
    s.add_argument(
        "target", nargs="?", help="optional: entrada, spec, PROMPT-n, review, test-report, signoff, release, postmortem"
    )
    s.add_argument("--yes", action="store_true", help="approve without asking (scripts)")
    s.add_argument("--dry-run", action="store_true", help="only show what is waiting (allowed for agents)")

    s = add("commit", cmd_commit, "commit what the build left for a task or a fix round (developers only)")
    s.add_argument("card")
    s.add_argument("--message", "-m", help="the commit message; default: #<card> TASK-n: title")
    s.add_argument("--yes", action="store_true", help="commit without asking (scripts)")

    s = add("session", cmd_session, "chat sessions with an agent outside the flow (Orch Studio uses them)")
    s.add_argument("action", choices=["new", "say", "show", "list", "commit", "close"])
    s.add_argument("session", nargs="?")
    s.add_argument("--title")
    s.add_argument("--card")
    s.add_argument("--task")
    s.add_argument("--text")
    s.add_argument("--message", "-m")

    s = add("gate", cmd_gate, "what the task waits for and which decision a developer makes there (for Claude Code)")
    s.add_argument("card", nargs="?")
    s.add_argument("--json", action="store_true")

    s = add("verdict", cmd_verdict, "a developer sets the final verdict of the signoff (developers only)")
    s.add_argument("card", nargs="?")
    s.add_argument("verdict", choices=["approved", "approved_with_reservations", "rejected"])
    s.add_argument("--reason", help="why, in the developer's words")

    s = add("accept", cmd_accept, "a developer accepts review findings with a reason (developers only)")
    s.add_argument("card", nargs="?")
    s.add_argument("findings", nargs="+", metavar="FINDING-n")
    s.add_argument("--reason", help="why it is accepted, if the developer said more than the finding already says")

    s = add("deploy", cmd_deploy, "a developer records a deploy: homologação first, then production (developers only)")
    s.add_argument("card", nargs="?")
    s.add_argument("--env", required=True, help="homolog or production")
    s.add_argument("--version", help="the version, tag or build that was published")
    s.add_argument("--flag", help="feature flag turned on, if any")
    s.add_argument("--rollout", help="how much got it, e.g. 10%%")
    s.add_argument("--pipeline", help="link or id of the pipeline")

    s = add(
        "validate", cmd_validate, "the developer validates criteria in homologação, with evidence (developers only)"
    )
    s.add_argument("card", nargs="?")
    s.add_argument("items", nargs="+", metavar="CRITERION-n|regression")
    s.add_argument("--evidence", help="file or link that proves it")
    s.add_argument("--note", help="what was checked, or what failed")
    s.add_argument("--failed", action="store_true", help="it did not work in homologação")

    s = add("serve", cmd_serve, "Orch Studio: the browser app for every project and card, on 127.0.0.1")
    s.add_argument("--port", type=int, default=None, help="default 4317; the Orch Studio app uses 47317")
    s.add_argument("--project", help="project folder to open (default: the orch repository you are in)")
    s.add_argument("--no-open", action="store_true", help="do not open the browser")
    s.add_argument("--desktop", action="store_true", help=argparse.SUPPRESS)  # started by the Orch Studio app

    s = add("update", cmd_update, "check for a newer orch (the update runs from Orch Studio)")
    s.add_argument("--record", choices=["checkout", "index"], help=argparse.SUPPRESS)  # install.sh
    s.add_argument("--path", help=argparse.SUPPRESS)
    s.add_argument("--index", help=argparse.SUPPRESS)
    s.add_argument("--spec", help=argparse.SUPPRESS)

    s = add("app", cmd_app, "Orch Studio for macOS: install or remove the desktop app around orch serve")
    s.add_argument("action", nargs="?", choices=["install", "uninstall", "path"], default="install")
    s.add_argument("--dir", help="where the .app goes (default: ~/Applications)")
    s.add_argument("--open", action="store_true", help="open the app after installing")
    s.add_argument(
        "--no-login-shell",
        action="store_true",
        help="start the server without the login shell (when your shell profile misbehaves without a terminal)",
    )

    s = add("rollout", cmd_rollout, "where the change is: homologação, validation of each criterion, production")
    s.add_argument("card", nargs="?")

    s = add("models", cmd_models, "which LLM runs each step: show, set (yours or the team's), reset, check")
    s.add_argument("action", nargs="?", choices=["show", "set", "reset", "check"])
    s.add_argument(
        "--scope",
        choices=["mine", "team"],
        default="mine",
        help="mine: only you, on this machine (default); team: .orch/config.json, a change to commit",
    )
    s.add_argument(
        "--mode",
        choices=["auto", "fixed", "custom"],
        help="auto: the studio picks the model of each step when it runs; fixed: one model; custom: a model per step",
    )
    s.add_argument("--fixed", help="the model for everything (haiku, sonnet, opus, fable); implies --mode fixed")
    s.add_argument("--skill", help="the step to change (specify, plan, implement, review...)")
    s.add_argument("--model", help="with --skill: haiku, sonnet, opus, fable, or auto to follow the layer below")
    s.add_argument("--json", action="store_true")

    s = add("fix", cmd_fix, "send review findings to the build, minor and nit included (a developer's choice)")
    s.add_argument("card", nargs="?")
    s.add_argument("findings", nargs="+", metavar="FINDING-n")
    s.add_argument("--reason", help="what to fix, in the developer's words")

    s = add("questions", cmd_questions, "list the open questions of a task (what a developer must answer)")
    s.add_argument("card", nargs="?")
    s.add_argument("--all", action="store_true", help="include the answered ones")
    s.add_argument("--json", action="store_true")

    s = add("answer", cmd_answer, "answer the open questions of a task, one by one (developers only)")
    s.add_argument("card", nargs="?")
    s.add_argument("question", nargs="?", help="QUESTION-n; without it, asks every open question in turn")
    s.add_argument("--text", help="the answer (needed outside a terminal, e.g. in Claude Code)")
    s.add_argument("--artifact", help="the artifact of the question when the id repeats (bug, plan, release, PROMPT-2)")

    s = add("reject", cmd_reject, "send an artifact back to draft")
    s.add_argument("card", nargs="?")
    s.add_argument("target", nargs="?")
    s.add_argument("--reason")

    s = add("event", cmd_event, "record the start or end of a skill run")
    s.add_argument("card")
    s.add_argument("--skill", required=True)
    s.add_argument("--phase", choices=["start", "end"], required=True)
    s.add_argument("--version")
    s.add_argument("--artifact")
    s.add_argument("--task", dest="step")
    s.add_argument("--outcome", choices=["ok", "blocked", "failed"])
    s.add_argument("--note")
    s.add_argument("--tokens-in", type=int)
    s.add_argument("--tokens-out", type=int)
    s.add_argument("--cost", type=float)

    s = add("verify", cmd_verify, "run the verification of a step and store sanitized evidence")
    s.add_argument("card", nargs="?")
    s.add_argument("step", nargs="?")
    s.add_argument("command", nargs=argparse.REMAINDER)

    s = add("test-run", cmd_test_run, "bring the application up, run a test suite, map results to cases, tear down")
    s.add_argument("card", nargs="?")
    s.add_argument("suite", nargs="?")
    s.add_argument("--keep-up", action="store_true", help="do not run the 'down' command (debugging)")
    s.add_argument("--list", action="store_true", help="list the configured suites")

    s = add("run", cmd_run, "orchestrate a task: run skills and suites until the next human gate")
    s.add_argument("card", nargs="?")
    s.add_argument("--until", help="stop before this stage (e.g. implement)")
    s.add_argument("--dry-run", action="store_true", help="show the next activities without running them")
    s.add_argument("--model", help="the model for this run only: haiku, sonnet, opus, fable (default: the settings)")
    s.add_argument(
        "--detach",
        action="store_true",
        help="run in the background (log in .orch/cache/runs/<card>.log); the Claude Code mod uses it",
    )

    s = add("workflow", cmd_workflow, "workflow of a task: status, history, cancel, retry, unlock, list")
    s.add_argument("action", nargs="?", choices=["status", "history", "cancel", "retry", "unlock", "list"])
    s.add_argument("card", nargs="?")

    s = add("code-scan", cmd_code_scan, "static analysis for the review: SonarQube and SARIF tools, quality gate")
    s.add_argument("card", nargs="?")

    s = add("skills", cmd_skills, "skill versions: list, check, history, release (no name: every changed skill)")
    s.add_argument("action", nargs="?", choices=["list", "check", "history", "release"])
    s.add_argument("name", nargs="?")
    s.add_argument("--bump", choices=["major", "minor", "patch"], default="patch")
    s.add_argument("--note", help="what changed and why (required to release)")
    s.add_argument("--yes", action="store_true", help="release without asking (every changed skill when no name)")

    s = add("next", cmd_next, "optional: where the task stopped and what comes next")
    s.add_argument("card", nargs="?")

    s = add("trace", cmd_trace, "build the trace matrix")
    s.add_argument("card", nargs="?")

    add("index", cmd_index, "rebuild .orch/orch.db from the files")

    s = add("report", cmd_report, "print metrics, including DORA")
    s.add_argument("--card")
    s.add_argument("--no-index", action="store_true")

    s = add("mr-check", cmd_mr_check, "CI gate: require human approval on the GitLab merge request")
    s.add_argument("--min", type=int, default=1)
    s.add_argument("--token-env", default="ORCH_GITLAB_TOKEN")

    s = add("tracker", cmd_tracker, "the card in the project management tool: show it or post the task status")
    s.add_argument("action", nargs="?", choices=["show", "sync"])
    s.add_argument("card", nargs="?")
    s.add_argument("--attach", action="store_true", help="attach signoff, test report and review")
    s.add_argument("--dry-run", action="store_true")

    s = add("eval", cmd_eval, "evaluate skill versions against reference artifacts")
    s.add_argument("action", choices=["compare", "report"])
    s.add_argument("ref", nargs="?")
    s.add_argument("cand", nargs="?")
    s.add_argument("--skill")
    s.add_argument("--skill-version")
    s.add_argument("--case")

    s = add("hook", cmd_hook, "Claude Code hooks (wired in .claude/settings.json); reads the hook JSON on stdin")
    s.add_argument("event", choices=["pre-tool-use", "post-tool-use", "user-prompt-submit", "session-start", "stop"])
    s.add_argument(
        "--allow-write",
        action="append",
        metavar="GLOB",
        help="pre-tool-use: deny writes outside these paths (used by the review subagents)",
    )
    s.add_argument(
        "--no-grants",
        action="store_true",
        help="pre-tool-use: ignore the developer's approval grants (subagents never approve)",
    )

    s = add(
        "mod", cmd_mod, "the orch-studio mod of Claude Code: install it, or (for the mod itself) state, approve, usage"
    )
    s.add_argument(
        "action",
        choices=[
            "install",
            "uninstall",
            "path",
            "state",
            "brief",
            "approve",
            "grant",
            "answer",
            "usage",
            "commit-context",
            "pane",
            "git",
            "open",
        ],
    )
    s.add_argument("card", nargs="?")
    s.add_argument("target", nargs="?")
    s.add_argument("--tokens-in", type=int, default=0)
    s.add_argument("--tokens-out", type=int, default=0)
    s.add_argument("--cache-read", type=int, default=0)
    s.add_argument("--cache-write", type=int, default=0)
    s.add_argument("--ms", type=int, default=0)
    s.add_argument("--model")
    s.add_argument("--session", help="commit-context: the session the commit belongs to (SESSION-n)")
    s.add_argument("--text", help="answer: exactly what the developer chose or typed")
    s.add_argument("--targets", nargs="*", help="grant: artifacts, FINDING-n or validation items")
    s.add_argument("--value", help="grant: the verdict or the environment chosen")
    s.add_argument("--staged", action="store_true", help="pane diff: the staged version of the file")
    s.add_argument("--period", choices=["today", "7d", "30d", "sprint", "custom"], help="pane usage: the period")
    s.add_argument("--start", help="pane usage --period custom: first day, YYYY-MM-DD")
    s.add_argument("--end", help="pane usage --period custom: last day, YYYY-MM-DD")
    s.add_argument("--sprint", help="pane usage --period sprint: which sprint (default: the current one)")

    s = add(
        "doctor", cmd_doctor, "check this machine and repository; orch runs nothing else while something is pending"
    )
    s.add_argument("--fix", action="store_true", help="solve what orch can (asks before what it only suggests)")
    s.add_argument(
        "fix_only",
        nargs="*",
        metavar="CHECK",
        help="with --fix: only these checks (for example: files hooks subagents mod)",
    )
    s.add_argument("--yes", action="store_true", help="with --fix: accept the suggestions too (the first sprint)")
    s.add_argument("--json", action="store_true")

    s = add("ask", cmd_ask, "print as JSON what a command would ask (for assistants such as Claude Code)")
    s.add_argument("target_command", choices=sorted(FIELDS))
    s.add_argument("rest", nargs=argparse.REMAINDER, help="the values already known, as in the command itself")
    return p


KNOWLEDGE_CARD = "__knowledge__"
# What runs while orch doctor has something pending: the doctor and what fixes or shows the pending items.
# hook: Claude Code calls it on every event and a refusal there would break the session (the band shows the items).
NOT_GATED = {
    "doctor",
    "whoami",
    "init",
    "sprint",
    "skills",
    "mod",
    "serve",
    "app",
    "update",
    "completion",
    "ask",
    "hook",
}


def _health_gate(c: Container, command: str) -> int | None:
    """None when the command may run; otherwise prints why it may not and returns the exit code (3).
    CI runs the pipeline's own checks and has no developer at the terminal, so it is not gated."""
    if command in NOT_GATED or c.env.get("CI"):
        return None
    status = c.health().blocked()
    if status is None:
        return None
    from ..domain.health import blocked_message

    if "pending" in status["reasons"]:
        for line in blocked_message(status["pending"], status["checked"][:16].replace("T", " ")):
            print(line, file=sys.stderr)
    elif "never" in status["reasons"]:
        print(
            f"orch {status['version']} has not been checked here yet: run orch doctor (orch doctor --fix solves "
            "what it can). No other command runs before it.",
            file=sys.stderr,
        )
    else:
        print("orch, Python or your git user changed since the last check: run orch doctor.", file=sys.stderr)
    return 3


OUTSIDE_REPOSITORY = {"init", "completion", "ask", "hook", "doctor", "serve", "app", "update", "mod", "whoami"}


# Commands that only read: they leave the SQLite index as it is (report and index rebuild it themselves).
READ_ONLY = {
    "whoami",
    "app",
    "update",
    "next",
    "lint",
    "questions",
    "gate",
    "models",
    "report",
    "index",
    "trace",
    "ask",
    "hook",
    "doctor",
    "completion",
}


def _refresh_index(c: Container, args) -> None:
    """Keep .orch/orch.db in step with the task files after every command that may change them.

    The files (events.jsonl, workflow.jsonl, the artifacts) are the source of truth and the database is an index of
    them, so it is rebuilt, never edited. A failure here never fails the command: it is reported and orch index
    rebuilds it later."""
    if args.command_name in READ_ONLY or getattr(args, "dry_run", False) or c.env.get("ORCH_NO_INDEX"):
        return
    if args.command_name == "mod" and args.action not in ("approve", "answer", "grant", "git"):
        return
    if args.command_name == "mcp" and args.action == "list":
        return
    if not c.config.orch_dir.is_dir():
        return
    from ..infrastructure.project_files import is_studio_source

    if is_studio_source(c.config.root):  # Orch Studio is not a project: no index of cards ships with it
        return
    try:
        c.rebuild_index().execute()
        c.rebuild_studio_projection().execute()
    except Exception as error:
        print(f"WARN: SQLite index not updated ({error}); run: orch index", file=sys.stderr)


def main(argv: list[str] | None = None, container: Container | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv[:2] == ["mcp", "token"]:  # Claude Code's headersHelper: fast, outside any repository, no questions
        return mcp_token_main(argv[2:])
    args = build_parser().parse_args(argv)
    try:
        c = container or Container()
        if args.command_name not in OUTSIDE_REPOSITORY and not c.config.orch_dir.is_dir():
            print(
                f"ERROR: {c.config.root} is not an orch repository (no .orch/ here or above). Run: orch init",
                file=sys.stderr,
            )
            return 2
        refused = _health_gate(c, args.command_name)
        if refused is not None:
            return refused
        questionnaire = Questionnaire(interactive_session(c.env, args.no_input))
        answers = questionnaire.fill(c, args.command_name, args)
        if answers:
            print(f"Same as: {equivalent(argv, answers)}")
        try:
            return args.handler(c, args)
        finally:
            _refresh_index(c, args)
    except FlowError as error:
        for line in error.details:
            print(line)
        print(f"ERROR: {error}", file=sys.stderr)
        return error.exit_code
