import { cn } from "../../lib/cn.ts";

export function kpiTileClassName(className?: string) {
  return cn(
    "flex min-w-0 flex-col gap-1 rounded-[14px] border border-line bg-panel px-4 py-3.5 text-left font-[inherit] text-text",
    className,
  );
}

export function kpiTileInteractiveClassName(className?: string) {
  return cn(
    kpiTileClassName(),
    "cursor-pointer no-underline transition-[border-color,background] duration-150 hover:border-[#3a4468] hover:bg-[#151c38]",
    className,
  );
}

export function kpiTileLabelClassName(className?: string) {
  return cn(
    "inline-flex items-center gap-[7px] overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px] text-muted",
    className,
  );
}

export function kpiTileValueClassName(tone?: string, compact?: boolean, className?: string) {
  return cn(
    "text-[26px] font-semibold tracking-tight tabular-nums",
    compact && "text-lg",
    tone === "you" && "text-you",
    tone === "agent" && "text-agent",
    tone === "ok" && "text-ok",
    tone === "bad" && "text-bad-ink",
    className,
  );
}

export function kpiTileSubClassName(className?: string) {
  return cn("overflow-hidden text-ellipsis whitespace-nowrap text-xs text-faint", className);
}
