import { cn } from "../../lib/cn.ts";

/** Small square status marker (toolbar tabs, KPIs, doc rows). */
export function statusDotClassName(className?: string, pulse?: boolean) {
  return cn("inline-block size-[7px] shrink-0 rounded-[4px]", pulse && "animate-pulse", className);
}

/** Vertical rule between topbar clusters. */
export function toolbarDividerClassName(className?: string) {
  return cn("mx-1.5 h-[18px] w-px shrink-0 bg-line-2", className);
}

/** Scrollable monospace log panel on card screens. */
export function monoLogClassName(className?: string) {
  return cn(
    "max-h-[420px] overflow-auto rounded-xl border border-line bg-bg px-3.5 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-text-2",
    className,
  );
}
