import { cn } from "../../lib/cn.ts";

export function hintTooltipClassName(side: "below" | "above", className?: string) {
  return cn(
    "pointer-events-none fixed z-[200] flex max-w-[280px] -translate-x-1/2 animate-[hint-in_0.12s_ease-out] flex-col gap-0.5",
    "rounded-[9px] border border-[#2b3560] bg-[#1a2140] px-[11px] py-[7px] shadow-[0_12px_30px_-8px_#000c]",
    side === "above" && "-translate-y-full",
    className,
  );
}

export function hintTooltipTitleClassName(className?: string) {
  return cn("text-xs font-semibold whitespace-nowrap text-[#eef0fa]", className);
}

export function hintTooltipSubClassName(className?: string) {
  return cn("text-xs leading-snug text-[#8f98b8]", className);
}
