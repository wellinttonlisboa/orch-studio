import type { ReactNode } from "react";
import { doctorHeadline, doctorHeadlineChecking, type DoctorHeadTone } from "../../../domain/doctor-page.ts";
import type { Health } from "../../../domain/health.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { cn } from "../../../shared/lib/cn.ts";
import { t as tr } from "../../i18n/index.ts";

const ICON: Record<DoctorHeadTone | "checking", DsIconName> = {
  ok: "shield",
  warn: "alert",
  bad: "lock",
  unknown: "shield",
  violet: "shield",
  checking: "heart",
};

export function DoctorHeadBanner({
  health,
  checking,
  done,
  total,
  actions,
  stackActions,
}: {
  health: Health;
  checking?: boolean;
  done?: number;
  total?: number;
  actions?: ReactNode;
  /** Full-width touch targets on phone/tablet. */
  stackActions?: boolean;
}) {
  const head = checking ? doctorHeadlineChecking(done ?? 0, total ?? flatCount(health)) : doctorHeadline(health);
  const toneKey: DoctorHeadTone | "checking" = checking ? "checking" : head.tone;
  const t =
    STATUS_TONE[
      toneKey === "checking"
        ? "violet"
        : toneKey === "unknown"
          ? "you"
          : toneKey === "ok"
            ? "ok"
            : toneKey === "warn"
              ? "you"
              : toneKey === "bad"
                ? "bad"
                : "violet"
    ];
  return (
    <div
      className={cn("doctor-head flex flex-wrap items-center gap-4 rounded-2xl border p-5")}
      style={{ borderColor: t.bd, background: t.bg }}
    >
      <span
        className="grid size-12 shrink-0 place-items-center rounded-[14px] border"
        style={{ borderColor: t.bd, background: t.bg, color: t.ink }}
      >
        <DsIcon name={ICON[toneKey]} size={20} />
      </span>
      <div className="min-w-0 flex-1 basis-[280px] lg:basis-[360px]">
        <h1 className="text-[17px] font-semibold text-text lg:text-[19px]">{tr(head.title, head.titleVars)}</h1>
        <p className="text-[13px] text-muted lg:text-[13.5px]">{tr(head.text, head.textVars)}</p>
      </div>
      {actions && (
        <div
          className={cn(
            "flex flex-wrap gap-2",
            stackActions && "w-full basis-full flex-col [&_button]:min-h-11 [&_button]:w-full",
          )}
        >
          {actions}
        </div>
      )}
    </div>
  );
}

function flatCount(health: Health): number {
  return health.checks.length || 8;
}
