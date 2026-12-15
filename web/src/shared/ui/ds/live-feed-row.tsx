import { cn } from "../../lib/cn.ts";

export function liveFeedRowClassName(active?: boolean, className?: string) {
  return cn("flex items-start gap-3 rounded-[9px] px-2.5 py-2", active && "bg-agent-bg", className);
}

export function liveFeedRowIconClassName(className?: string) {
  return cn("grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-raised text-muted", className);
}

/** Grid for run-history rows on the Implementation step (list + detail layout). */
export function runHistoryGridClassName(className?: string) {
  return cn(
    "grid min-h-11 items-center gap-x-3 gap-y-1 px-5",
    "grid-cols-[20px_minmax(0,1fr)]",
    "min-[1024px]:grid-cols-[20px_minmax(0,1.6fr)_minmax(0,1fr)_90px_minmax(132px,auto)]",
    className,
  );
}

export function runHistoryHeaderClassName(className?: string) {
  return cn(
    "hidden min-h-9 items-center gap-x-3 border-b border-line px-5 text-xs font-semibold text-faint",
    "min-[1024px]:grid min-[1024px]:grid-cols-[20px_minmax(0,1.6fr)_minmax(0,1fr)_90px_minmax(132px,auto)]",
    className,
  );
}
