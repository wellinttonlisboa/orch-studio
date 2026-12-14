import { cn } from "../../lib/cn.ts";

export type TlMarkTone =
  | "done"
  | "you"
  | "unchecked"
  | "bad"
  | "k-criterion"
  | "k-task"
  | "k-test"
  | "k-decision"
  | "k-rule"
  | "k-deviation"
  | "k-finding"
  | "k-note"
  | string;

export function blockRailClassName(className?: string) {
  return cn("flex flex-col pt-1", className);
}

export function blockRailItemClassName(className?: string) {
  return cn(
    "grid grid-cols-[22px_minmax(0,1fr)] gap-x-3.5",
    "[&:not(:last-child)_[data-rail-mark]]:after:my-1 [&:not(:last-child)_[data-rail-mark]]:after:flex-1",
    "[&:not(:last-child)_[data-rail-mark]]:after:w-0.5 [&:not(:last-child)_[data-rail-mark]]:after:bg-line-2",
    "[&:not(:last-child)_[data-rail-mark]]:after:content-['']",
    className,
  );
}

export function blockRailMarkColClassName(className?: string) {
  return cn("flex flex-col items-center", className);
}

export function blockRailMarkClassName(tone?: TlMarkTone, className?: string) {
  return cn(
    "grid size-[22px] shrink-0 place-items-center rounded-[11px] border-[1.5px] border-[#3a4468] bg-bg text-xs font-semibold text-muted",
    tone === "done" && "border-text-2 bg-text-2 text-bg",
    tone === "you" && "border-you text-you-ink",
    tone === "unchecked" && "border-dashed border-[#4d5778] bg-transparent",
    tone === "bad" && "border-bad text-bad-ink",
    tone === "k-criterion" && "border-[#2f6b49] text-ok-ink",
    tone === "k-task" && "border-[#2c4a7a] text-[#93c5fd]",
    tone === "k-test" && "border-[#1f5f68] text-[#67e8f9]",
    tone === "k-decision" && "border-[#3d3f86] text-[#a5b4fc]",
    (tone === "k-rule" || tone === "k-deviation") && "border-[#6b4a22] text-[#fdba74]",
    tone === "k-finding" && "border-bad-line text-bad-ink",
    tone === "k-note" && "border-[#3a4468] text-faint",
    className,
  );
}

export function blockRailCardClassName(className?: string) {
  return cn(
    "mb-2.5 flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-panel px-3.5 py-3",
    "transition-[border-color,box-shadow] duration-150 hover:border-line-2",
    className,
  );
}

/** Toggle with `classList` when scrolling to a focused block. */
export const BLOCK_RAIL_CARD_FLASH = "block-rail-flash";

export function blockRailHeadClassName(className?: string) {
  return cn("flex flex-wrap items-center gap-2 text-xs text-faint", className);
}

export function blockRailIdClassName(className?: string) {
  return cn("font-mono text-xs font-semibold tracking-wide text-text-2", className);
}

export function blockRailTitleClassName(className?: string) {
  return cn("text-sm leading-snug text-text [&_p]:m-0", className);
}

export function blockRailFootClassName(className?: string) {
  return cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5", className);
}

export function blockRailProseClassName(className?: string) {
  return cn("block-rail-prose text-sm leading-relaxed text-text [&_p]:mb-2 [&_p:last-child]:mb-0", className);
}

export type RefChipKind =
  "criterion" | "task" | "test" | "decision" | "rule" | "deviation" | "prompt" | "finding" | string;

export function refGroupClassName(className?: string) {
  return cn("inline-flex flex-wrap items-center gap-1.5", className);
}

export function refLabelClassName(className?: string) {
  return cn("mr-0.5 text-xs uppercase tracking-wide text-faint", className);
}

export function refChipClassName(kind: RefChipKind, link?: boolean, className?: string) {
  const k = kind.toLowerCase();
  return cn(
    "inline-block whitespace-nowrap rounded-md border border-line-2 bg-[#131a33] px-[7px] py-0.5 font-mono text-xs leading-snug text-muted",
    "mx-px align-[1px]",
    link && "cursor-pointer hover:brightness-125 hover:underline hover:underline-offset-2",
    k === "criterion" && "border-[#1d3a2b] bg-[#0f1f17] text-ok-ink",
    k === "task" && "border-[#1e3354] bg-[#0f1726] text-[#93c5fd]",
    k === "test" && "border-[#164049] bg-[#0b1d21] text-[#67e8f9]",
    k === "decision" && "border-[#2c2e63] bg-[#14152b] text-[#a5b4fc]",
    (k === "rule" || k === "deviation") && "border-[#4a3418] bg-[#1c140b] text-[#fdba74]",
    k === "prompt" && "border-[#34343b] bg-raised text-text-2",
    k === "finding" && "border-bad-line bg-bad-bg text-bad-ink",
    className,
  );
}

export function coverageRowClassName(className?: string) {
  return cn("flex flex-col gap-2 border-t border-line py-2.5", className);
}

export function coverageGroupsClassName(className?: string) {
  return cn("flex flex-col gap-1.5 pl-0.5", className);
}

export function coverageGroupClassName(className?: string) {
  return cn("inline-flex flex-wrap items-center gap-1.5 [&>:first-child]:w-11", className);
}
