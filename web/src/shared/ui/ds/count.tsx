import { STATUS_TONE, type StatusTone } from "./tones.ts";
import { cn } from "../../lib/cn.ts";

export function Count({
  n,
  tone = "neutral",
  className,
}: {
  n: number | string;
  tone?: StatusTone;
  className?: string;
}) {
  const t = STATUS_TONE[tone];
  return (
    <span
      className={cn(
        "inline-grid min-w-5 place-items-center rounded-md border px-1.5 py-0 text-[11px] font-bold tabular-nums",
        className,
      )}
      style={{ color: t.ink, borderColor: tone === "neutral" ? "#3a4570" : t.bd }}
    >
      {n}
    </span>
  );
}
