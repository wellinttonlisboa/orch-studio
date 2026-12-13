import type { I18nKey } from "../ui/i18n/index.ts";
import { t } from "../ui/i18n/index.ts";
import { automatic, healthTone, ordered, workBlock, type Health, type HealthCheck, type Scope } from "./health.ts";

export type DoctorHeadTone = "ok" | "warn" | "bad" | "unknown" | "violet";

export type DoctorHeadCopy = {
  tone: DoctorHeadTone;
  title: I18nKey;
  titleVars?: Record<string, string | number>;
  text: I18nKey;
  textVars?: Record<string, string | number>;
  icon: "lock" | "shield" | "heart" | "alert" | "sparkle";
};

export function flatChecks(health: Health): HealthCheck[] {
  return (["machine", "repo"] as Scope[]).flatMap((scope) => ordered(health.checks, scope));
}

export function warningCount(health: Health): number {
  return health.checks.filter((c) => !c.ok && !c.required).length;
}

export function doctorHeadline(health: Health): DoctorHeadCopy {
  const tone = healthTone(health);
  const work = workBlock(health);
  const warnings = warningCount(health);
  const unchecked = !health.ok && !health.pending.length;

  if (unchecked) {
    const never = health.reasons.includes("never");
    return {
      tone: "violet",
      icon: "shield",
      title: never ? "ui.this.machine.has.not.been.checked" : "ui.orch.or.python.changed",
      text: never ? "ui.after.installing.or.updating.orch.the" : "ui.since.the.last.check.orch.or",
    };
  }
  if (health.pending.length) {
    const n = health.pending.length;
    return {
      tone: "bad",
      icon: "lock",
      title: "ui.orch.is.stopped.in.this.project",
      text: n === 1 ? "ui.domain.doctor.requiredPending.one" : "ui.domain.doctor.requiredPending.many",
      textVars: n === 1 ? undefined : { n },
      titleVars: undefined,
    };
  }
  if (work?.key === "context") {
    return {
      tone: "warn",
      icon: "lock",
      title: "ui.the.project.s.context.is.missing",
      text: "ui.orch.runs.but.no.card.and",
    };
  }
  if (tone === "warn" || warnings > 0) {
    return {
      tone: "warn",
      icon: "alert",
      title: warnings === 1 ? "ui.domain.doctor.upToDateWithOneWarning" : "ui.up.to.date.with.warning.s",
      titleVars: warnings === 1 ? undefined : { n: warnings },
      text: "ui.nothing.blocks.the.work.the.warnings",
    };
  }
  return {
    tone: "ok",
    icon: "shield",
    title: "ui.all.caught.up",
    text: "ui.machine.and.repository.checked.cards.and",
  };
}

export function doctorHeadlineChecking(done: number, total: number): DoctorHeadCopy & { icon: "heart" } {
  return {
    tone: "violet",
    icon: "heart",
    title: "ui.domain.doctor.checking.title",
    text: "ui.domain.doctor.checking.progress",
    textVars: { done, total },
  };
}

/** Resolved headline strings for UI that still expects plain text. */
export function doctorHeadlineText(head: DoctorHeadCopy): { title: string; text: string } {
  return {
    title: t(head.title, head.titleVars),
    text: t(head.text, head.textVars),
  };
}

export function checksDoneWhileRunning(health: Health, checking: boolean): number {
  if (!checking) return flatChecks(health).filter((c) => c.ok).length;
  return flatChecks(health).filter((c) => c.ok).length;
}

export function automaticKeys(health: Health): string[] {
  return automatic(health);
}
