import type { ReactNode } from "react";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";
import { cn } from "../../lib/cn.ts";

export function ActionBar({
  tone,
  icon,
  message,
  sub,
  children,
  className,
}: {
  tone: StatusTone;
  icon: DsIconName;
  message: string;
  sub?: string;
  children?: ReactNode;
  className?: string;
}) {
  const t = STATUS_TONE[tone];
  return (
    <div
      className={cn(
        "card-action-bar sticky bottom-0 z-[5] flex min-h-16 flex-wrap items-center gap-3 border-t border-line bg-[#0c0c0eeb] px-8 py-3 backdrop-blur-md",
        className,
      )}
      style={{ borderColor: t.bd, boxShadow: `inset 3px 0 0 ${t.dot}` }}
    >
      <span className="grid text-current" style={{ color: t.ink }}>
        <DsIcon name={icon} size={18} />
      </span>
      <div className="min-w-[260px] flex-1">
        <div className="font-semibold text-text">{message}</div>
        {sub && <div className="text-[12.5px] text-faint">{sub}</div>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
