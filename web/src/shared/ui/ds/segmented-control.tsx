import { cn } from "../../lib/cn.ts";
import { selectedClassName } from "./selected.ts";

export type SegmentedSize = "sm" | "md" | "lg";

export function segmentedRootClassName(size: SegmentedSize = "md", className?: string) {
  return cn(
    "inline-flex items-center gap-0.5 rounded-[10px] border border-line-2 bg-[#0d1224] p-0.5",
    size === "lg" && "rounded-xl p-1",
    className,
  );
}

export function segmentedItemClassName(selected: boolean, size: SegmentedSize = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-[7px] border-0 bg-transparent whitespace-nowrap text-[12.5px] text-muted transition-[background,color] duration-150",
    "h-7 px-[11px]",
    size === "sm" && "h-6 px-2 text-xs",
    size === "lg" && "h-[34px] gap-2 rounded-[9px] px-4 text-sm",
    "hover:bg-white/[0.05] hover:text-text",
    "disabled:cursor-default disabled:opacity-45",
    "focus-visible:outline-2 focus-visible:outline-offset-px focus-visible:outline-[#8b7bff88]",
    selected && selectedClassName,
    className,
  );
}

/** Full-width Files/Git tab strip in the sessions sidebar (combine with `segmentedRootClassName` via Segmented `className`). */
export function sessionsAsideTabsClassName(className?: string) {
  return cn("mb-2 flex w-full [&_button]:flex-1", className);
}
