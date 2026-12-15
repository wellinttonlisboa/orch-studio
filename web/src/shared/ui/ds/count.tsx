import { STATUS_TONE, type StatusTone } from "./tones.ts";
import { cn } from "../../lib/cn.ts";

/** A count badge: outlined, or filled (the tone's ink as background, dark text) as in the list toolbars. */
export function Count({
  n,
  tone = "neutral",
  filled = false,
  className,
}: {
  n: number | string;
  tone?: StatusTone;
  filled?: boolean;
  className?: string;
}) {
  const t = STATUS_TONE[tone];
  return (
    <span
      className={cn(
        "inline-grid min-w-5 place-items-center rounded-md border px-1.5 py-0 text-xs font-bold tabular-nums",
        filled && "text-bg",
        className,
      )}
      style={
        filled
          ? { background: t.ink, borderColor: t.ink }
          : { color: t.ink, borderColor: tone === "neutral" ? "#3a4570" : t.bd }
      }
    >
      {n}
    </span>
  );
}
