"""Static analysis in the review: issues from SonarQube and SARIF tools, severities and the quality gate."""

from __future__ import annotations

from dataclasses import dataclass, field

SEVERITIES = ("blocker", "major", "minor", "nit")

# SARIF result level -> review severity.
SARIF_LEVELS = {"error": "major", "warning": "minor", "note": "nit", "none": "nit"}
# SonarQube classic severity and the newer software-quality impact severity -> review severity.
SONAR_SEVERITIES = {
    "BLOCKER": "blocker",
    "CRITICAL": "major",
    "HIGH": "major",
    "MAJOR": "minor",
    "MEDIUM": "minor",
    "MINOR": "nit",
    "LOW": "nit",
    "INFO": "nit",
}


@dataclass(frozen=True)
class CodeIssue:
    tool: str
    rule: str
    severity: str
    file: str
    line: int
    message: str

    @property
    def fingerprint(self) -> str:
        return f"scan:{self.tool}:{self.rule}:{self.file}:{self.line}"

    @property
    def blocking(self) -> bool:
        return self.severity in ("blocker", "major")

    def to_dict(self) -> dict:
        return {
            "tool": self.tool,
            "rule": self.rule,
            "severity": self.severity,
            "file": self.file,
            "line": self.line,
            "message": self.message,
        }

    @classmethod
    def from_dict(cls, d: dict) -> CodeIssue:
        return cls(
            str(d.get("tool", "")),
            str(d.get("rule", "")),
            str(d.get("severity", "nit")),
            str(d.get("file", "")),
            int(d.get("line") or 0),
            str(d.get("message", "")),
        )


@dataclass(frozen=True)
class QualityGatePolicy:
    max_blocker: int = 0
    max_major: int = 0
    require_sonar_ok: bool = True


@dataclass
class CodeScan:
    id: str
    ran_at: str
    issues: list[CodeIssue] = field(default_factory=list)
    tools: dict = field(default_factory=dict)  # tool -> {"exit_code": int, "issues": int, "error": str}
    sonar_status: str | None = None  # OK, WARN, ERROR or None when not configured
    sonar_conditions: list[dict] = field(default_factory=list)

    def count(self, severity: str) -> int:
        return sum(1 for i in self.issues if i.severity == severity)

    def gate_failures(self, policy: QualityGatePolicy) -> list[str]:
        failures = []
        if self.count("blocker") > policy.max_blocker:
            failures.append(f"{self.count('blocker')} blocker issue(s) (max {policy.max_blocker})")
        if self.count("major") > policy.max_major:
            failures.append(f"{self.count('major')} major issue(s) (max {policy.max_major})")
        if policy.require_sonar_ok and self.sonar_status not in (None, "OK"):
            failed = [
                f"{c.get('metricKey')} {c.get('actualValue')} (limit {c.get('errorThreshold')})"
                for c in self.sonar_conditions
                if c.get("status") == "ERROR"
            ]
            failures.append(
                "SonarQube quality gate " + str(self.sonar_status) + (": " + ", ".join(failed) if failed else "")
            )
        for tool, info in self.tools.items():
            if info.get("error"):
                failures.append(f"{tool}: {info['error']}")
        return failures

    def to_dict(self, policy: QualityGatePolicy) -> dict:
        return {
            "id": self.id,
            "ran_at": self.ran_at,
            "tools": self.tools,
            "sonar_status": self.sonar_status,
            "sonar_conditions": self.sonar_conditions,
            "totals": {s: self.count(s) for s in SEVERITIES},
            "gate_failures": self.gate_failures(policy),
            "issues": [i.to_dict() for i in self.issues],
        }

    @classmethod
    def from_dict(cls, d: dict) -> CodeScan:
        return cls(
            str(d.get("id", "")),
            str(d.get("ran_at", "")),
            [CodeIssue.from_dict(i) for i in d.get("issues", [])],
            dict(d.get("tools") or {}),
            d.get("sonar_status"),
            list(d.get("sonar_conditions") or []),
        )


def from_sarif(document: dict, default_tool: str) -> list[CodeIssue]:
    issues = []
    for run in document.get("runs", []):
        tool = ((run.get("tool") or {}).get("driver") or {}).get("name") or default_tool
        for result in run.get("results", []):
            location = (result.get("locations") or [{}])[0].get("physicalLocation") or {}
            uri = (location.get("artifactLocation") or {}).get("uri", "")
            line = (location.get("region") or {}).get("startLine", 0)
            level = result.get("level") or "warning"
            message = (result.get("message") or {}).get("text", "")
            issues.append(
                CodeIssue(
                    str(tool).lower(),
                    str(result.get("ruleId") or "-"),
                    SARIF_LEVELS.get(level, "minor"),
                    str(uri).replace("file://", ""),
                    int(line or 0),
                    " ".join(message.split())[:300],
                )
            )
    return issues


def from_sonar(issues: list[dict]) -> list[CodeIssue]:
    out = []
    for issue in issues:
        impacts = issue.get("impacts") or []
        raw = issue.get("severity") or (impacts[0].get("severity") if impacts else "MAJOR")
        component = str(issue.get("component", ""))
        out.append(
            CodeIssue(
                "sonarqube",
                str(issue.get("rule", "-")),
                SONAR_SEVERITIES.get(str(raw).upper(), "minor"),
                component.split(":", 1)[-1],
                int(issue.get("line") or 0),
                " ".join(str(issue.get("message", "")).split())[:300],
            )
        )
    return out
