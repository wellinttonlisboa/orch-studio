"""What a task cost and where the money and the time went.

Pure functions over what the flow already records: the workflow journal (one `activity_completed` per skill or tool
run, with cost and tokens) and the event log (developers' decisions). Nothing is estimated: a run that reported no cost
counts as zero.

Each activity gets a *phase* (planning, implementation, quality, release) and is either *first pass* or *rework*.
Rework is any run the task would not have needed if everything had been right the first time:
  - fixes asked by the review or by failing tests (`build:fix-*`);
  - a failed run, or a retry of one;
  - running again something that had already finished, because a developer rejected it, answered its open questions,
    asked for fixes, or because the previous run was itself rework (the review that checks a fix).
"""

from __future__ import annotations

from datetime import datetime

from .models import PHASES, phase_of

DEVELOPER_CAUSES = {
    "reject": "rejected",
    "question_answered": "answers",
    "answers_complete": "answers",
    "fix_requested": "review",
}
DECISIONS = ("approve", "reject", "question_answered", "finding_accepted", "verdict", "fix_requested")


def parse_ts(value) -> datetime | None:
    try:
        return datetime.fromisoformat(str(value))
    except (TypeError, ValueError):
        return None


def _seconds(start, end) -> float:
    a, b = parse_ts(start), parse_ts(end)
    return max(0.0, (b - a).total_seconds()) if a and b else 0.0


def _union(intervals: list[tuple[datetime, datetime]]) -> float:
    total, current = 0.0, None
    for a, b in sorted(intervals):
        if current and a <= current[1]:
            current = (current[0], max(current[1], b))
            continue
        if current:
            total += (current[1] - current[0]).total_seconds()
        current = (a, b)
    if current:
        total += (current[1] - current[0]).total_seconds()
    return total


def activities(journal: list[dict], events: list[dict]) -> list[dict]:
    """Every completed run, in order, with phase, duration and whether (and why) it was rework."""
    developers = sorted(
        (e for e in events if e.get("type") in DEVELOPER_CAUSES and parse_ts(e.get("ts"))),
        key=lambda e: parse_ts(e["ts"]),
    )
    rows, finished, failed = [], {}, set()
    previous = None
    for e in journal:
        if e.get("type") != "activity_completed":
            continue
        key = str(e.get("key") or "")
        start, end = e.get("started_at") or e.get("ts"), e.get("ts")
        cause = ""
        if ":fix-review" in key or key.startswith("fix-review"):
            cause = "review"
        elif ":fix-" in key:
            cause = "defects"
        elif int(e.get("attempt") or 1) > 1 or key in failed:
            cause = "retry"
        elif key in finished:
            since, began = parse_ts(finished[key]), parse_ts(start)
            asked = [p for p in developers if since and began and since <= parse_ts(p["ts"]) <= began]
            if asked:
                cause = DEVELOPER_CAUSES[asked[-1]["type"]]
            elif previous and previous["rework"]:
                cause = previous["cause"]
            else:
                cause = "rerun"
        if not e.get("ok"):
            cause = cause or "failure"
        row = {
            "key": key,
            "skill": e.get("skill") or key.split(":", 1)[0],
            "step": e.get("step") or "",
            "phase": phase_of(key),
            "start": start,
            "end": end,
            "seconds": round(_seconds(start, end), 1),
            "ok": bool(e.get("ok")),
            "attempt": int(e.get("attempt") or 1),
            "cost": round(float(e.get("cost") or 0), 6),
            "tokens_in": int(e.get("tokens_in") or 0),
            "tokens_out": int(e.get("tokens_out") or 0),
            "rework": bool(cause),
            "cause": cause,
            "cache_read": int(e.get("cache_read") or 0),
            "cache_write": int(e.get("cache_write") or 0),
            "model": str(e.get("model") or ""),
            "model_rule": str(e.get("model_rule") or ""),
            "models": usage_by_model(e),
        }
        rows.append(row)
        previous = row
        if e.get("ok"):
            finished[key] = end
            failed.discard(key)
        else:
            failed.add(key)
    return rows


def usage_by_model(entry: dict) -> dict:
    """What each model used in one run. Runs journaled before the engine recorded models, or by an agent that does
    not report them, go whole to the model the engine asked for, or to "unrecorded"."""
    reported = entry.get("models") or {}
    if reported:
        return {
            str(k): {
                "cost": float(v.get("cost") or 0),
                "tokens_in": int(v.get("tokens_in") or 0),
                "tokens_out": int(v.get("tokens_out") or 0),
                "cache_read": int(v.get("cache_read") or 0),
                "cache_write": int(v.get("cache_write") or 0),
            }
            for k, v in reported.items()
        }
    if not entry.get("cost") and not entry.get("skill"):
        return {}  # a tool run (code scan, test suite): no model
    return {
        str(entry.get("model") or "unrecorded"): {
            "cost": float(entry.get("cost") or 0),
            "tokens_in": int(entry.get("tokens_in") or 0),
            "tokens_out": int(entry.get("tokens_out") or 0),
            "cache_read": int(entry.get("cache_read") or 0),
            "cache_write": int(entry.get("cache_write") or 0),
        }
    }


def waits(journal: list[dict]) -> list[dict]:
    """Stretches where the flow stood still until a developer acted: a gate waiting for a decision, or a block."""
    out, current = [], None
    for e in journal:
        kind = e.get("type")
        if kind in ("workflow_waiting", "workflow_blocked") and current is None:
            current = {
                "kind": "gate" if kind == "workflow_waiting" else "blocked",
                "gate": str(e.get("gate") or ""),
                "start": e.get("ts"),
                "message": str(e.get("message") or ""),
            }
        elif kind in ("activity_started", "workflow_done", "workflow_reset") and current is not None:
            current["end"] = e.get("ts")
            current["seconds"] = round(_seconds(current["start"], current["end"]), 1)
            out.append(current)
            current = None
    return out


def summary(acts: list[dict], gaps: list[dict], events: list[dict], first: str, last: str) -> dict:
    """Totals the page shows as headline numbers and charts."""
    cost = sum(a["cost"] for a in acts)
    rework = sum(a["cost"] for a in acts if a["rework"])
    by_phase = {
        p: {"cost": 0.0, "rework": 0.0, "runs": 0, "seconds": 0.0, "tokens_out": 0} for p in PHASES + ("other",)
    }
    by_cause: dict[str, dict] = {}
    by_skill: dict[str, dict] = {}
    for a in acts:
        p = by_phase[a["phase"]]
        p["cost"] += a["cost"]
        p["runs"] += 1
        p["seconds"] += a["seconds"]
        p["tokens_out"] += a["tokens_out"]
        if a["rework"]:
            p["rework"] += a["cost"]
            c = by_cause.setdefault(a["cause"], {"cost": 0.0, "runs": 0})
            c["cost"] += a["cost"]
            c["runs"] += 1
        s = by_skill.setdefault(a["skill"], {"cost": 0.0, "rework": 0.0, "runs": 0, "phase": a["phase"]})
        s["cost"] += a["cost"]
        s["runs"] += 1
        s["rework"] += a["cost"] if a["rework"] else 0
    by_model: dict[str, dict] = {}
    for a in acts:
        for name, used in a["models"].items():
            m = by_model.setdefault(
                name,
                {
                    "cost": 0.0,
                    "rework": 0.0,
                    "runs": 0,
                    "tokens_in": 0,
                    "tokens_out": 0,
                    "cache_read": 0,
                    "cache_write": 0,
                    "phases": {},
                    "requested": 0,
                },
            )
            m["cost"] += used["cost"]
            m["rework"] += used["cost"] if a["rework"] else 0
            m["runs"] += 1
            m["requested"] += 1 if a["model"] and a["model"] in name else 0
            for k in ("tokens_in", "tokens_out", "cache_read", "cache_write"):
                m[k] += used[k]
            m["phases"][a["phase"]] = round(m["phases"].get(a["phase"], 0.0) + used["cost"], 6)
    if not by_phase["other"]["runs"]:
        del by_phase["other"]
    intervals = [
        (parse_ts(a["start"]), parse_ts(a["end"])) for a in acts if parse_ts(a["start"]) and parse_ts(a["end"])
    ]
    decisions = {d: sum(e.get("type") == d for e in events) for d in DECISIONS}
    keys = {a["key"] for a in acts}
    clean = {a["key"] for a in acts if not a["rework"] and a["ok"]} - {a["key"] for a in acts if a["rework"]}
    rounded = lambda d: {k: (round(v, 4) if isinstance(v, float) else v) for k, v in d.items()}
    return {
        "cost": round(cost, 4),
        "rework_cost": round(rework, 4),
        "rework_share": round(rework / cost, 4) if cost else 0.0,
        "tokens_in": sum(a["tokens_in"] for a in acts),
        "tokens_out": sum(a["tokens_out"] for a in acts),
        "runs": len(acts),
        "rework_runs": sum(a["rework"] for a in acts),
        "first_pass_yield": round(len(clean) / len(keys), 4) if keys else 1.0,
        "lead_seconds": round(_seconds(first, last), 1),
        "agent_seconds": round(_union(intervals), 1),
        "waiting_seconds": round(sum(g.get("seconds", 0) for g in gaps if g["kind"] == "gate"), 1),
        "blocked_seconds": round(sum(g.get("seconds", 0) for g in gaps if g["kind"] == "blocked"), 1),
        "decisions": decisions,
        "phases": {k: rounded(v) for k, v in by_phase.items()},
        "causes": {k: rounded(v) for k, v in sorted(by_cause.items(), key=lambda kv: -kv[1]["cost"])},
        "skills": {k: rounded(v) for k, v in sorted(by_skill.items(), key=lambda kv: -kv[1]["cost"])},
        "models": {k: rounded(v) for k, v in sorted(by_model.items(), key=lambda kv: -kv[1]["cost"])},
        "cache_read": sum(a["cache_read"] for a in acts),
        "cache_write": sum(a["cache_write"] for a in acts),
    }
