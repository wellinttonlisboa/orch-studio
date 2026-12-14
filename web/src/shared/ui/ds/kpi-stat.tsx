import { cn } from "../../lib/cn.ts";

export type StatTileTone = "you" | "agent" | "ok" | "bad" | "staging" | "muted";

export function statTileClassName(className?: string) {
  return cn(
    "relative flex min-w-0 flex-col gap-0.5 rounded-[11px] border border-line-2 bg-[#111832] p-2.5 pb-[11px] pt-[10px]",
    className,
  );
}

export function statRingClassName(complete?: boolean, className?: string) {
  return cn("absolute right-[9px] top-[9px] text-[var(--tc,currentColor)]", complete && "text-ok", className);
}

export function statLabelClassName(className?: string) {
  return cn("text-[10.5px] uppercase tracking-[0.06em] text-[#7c84a3]", className);
}

export function statValueClassName(complete?: boolean, tone?: StatTileTone, className?: string) {
  return cn(
    "text-[17px] font-semibold tabular-nums tracking-tight",
    complete && "text-[#86efac]",
    !complete && tone === "ok" && "text-ok-ink",
    !complete && tone === "bad" && "text-bad-ink",
    !complete && tone === "you" && "text-you-ink",
    !complete && tone === "agent" && "text-[#93c5fd]",
    className,
  );
}

export function statSubClassName(className?: string) {
  return cn("truncate text-xs text-[#7c84a3]", className);
}

export function statLinkClassName(className?: string) {
  return cn(
    "cursor-pointer border-line text-left font-[inherit] text-text no-underline transition-[border-color,background] duration-150 hover:border-[#3a4468] hover:bg-[#151c38]",
    className,
  );
}
