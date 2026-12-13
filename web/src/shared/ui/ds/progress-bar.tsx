import { STATUS_TONE, type StatusTone } from "./tones.ts";
import { cn } from "../../lib/cn.ts";

export function ProgressBar({
  pct,
  tone = "ok",
  label,
  className,
}: {
  pct: number;
  tone?: StatusTone;
  label: string;
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, pct));
  const color = tone === "neutral" ? "#8a93b8" : STATUS_TONE[tone].dot;
  return (
    <div
      className={cn("h-1.5 overflow-hidden rounded-sm bg-line", className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span className="block h-full rounded-sm transition-[width]" style={{ width: `${width}%`, background: color }} />
    </div>
  );
}
