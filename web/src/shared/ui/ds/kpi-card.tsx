import { DsIcon, type DsIconName } from "../icons/index.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";
import { cn } from "../../lib/cn.ts";

export function KpiCard({
  label,
  value,
  sub,
  tone,
  icon,
  className,
}: {
  label: string;
  value: string;
  sub: string;
  tone: StatusTone;
  icon: DsIconName;
  className?: string;
}) {
  const t = STATUS_TONE[tone];
  const color = tone === "neutral" ? undefined : t.ink;
  return (
    <div
      className={cn(
        "flex h-28 min-w-0 flex-col justify-center gap-0.5 rounded-2xl border border-line bg-panel px-4 py-3.5",
        className,
      )}
      style={{ boxShadow: `inset 3px 0 0 ${t.dot}` }}
    >
      <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-text">
        <span style={{ color: tone === "neutral" ? undefined : t.dot }}>
          <DsIcon name={icon} size={16} />
        </span>
        {label}
      </span>
      <b className="text-2xl font-bold tracking-tight tabular-nums" style={{ color }}>
        {value}
      </b>
      <span className="truncate text-xs text-faint">{sub}</span>
    </div>
  );
}
