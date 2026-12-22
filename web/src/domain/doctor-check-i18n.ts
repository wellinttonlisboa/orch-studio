import type { HealthCheck } from "./health.ts";
import { t, type I18nKey } from "../ui/i18n/index.ts";

const CHECK_NAMES: Partial<Record<string, I18nKey>> = {
  python: "ui.doctor.checks.python.name",
  git: "ui.doctor.checks.git.name",
  "git-user": "ui.doctor.checks.git-user.name",
  claude: "ui.doctor.checks.claude.name",
  mod: "ui.doctor.checks.mod.name",
  "web-ui": "ui.doctor.checks.web-ui.name",
  files: "ui.orch.studio.files",
  hooks: "ui.doctor.checks.hooks.name",
  subagents: "ui.doctor.checks.subagents.name",
  skills: "ui.doctor.checks.skills.name",
  models: "ui.doctor.checks.models.name",
  agent: "ui.doctor.checks.agent.name",
  sprint: "ui.doctor.checks.sprint.name",
  "git-repository": "ui.doctor.checks.git-repository.name",
  "test-suites": "ui.doctor.checks.test-suites.name",
  "code-analysis": "ui.doctor.checks.code-analysis.name",
  stack: "ui.doctor.checks.stack.name",
  tracker: "ui.doctor.checks.tracker.name",
  context: "ui.doctor.checks.context.name",
  repository: "ui.doctor.checks.repository.name",
  mcp: "ui.doctor.checks.mcp.name",
};

export function doctorCheckName(check: HealthCheck): string {
  const key = CHECK_NAMES[check.key];
  return key ? t(key) : check.name;
}

export function doctorCheckDetail(check: HealthCheck): string {
  if (check.key === "context" && !check.ok && check.detail.includes("missing in AGENTS.md")) {
    return t("ui.doctor.checks.context.detail.missing");
  }
  return check.detail;
}
