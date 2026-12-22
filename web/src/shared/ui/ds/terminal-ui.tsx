import { cn } from "../../lib/cn.ts";
import { selectedWithChildrenClassName } from "./selected.ts";

/** Toolbar icon control on terminal and journal chrome. */
export function termBtnClassName(on?: boolean, className?: string) {
  return cn(
    "grid size-[30px] place-items-center rounded-lg border-0 bg-transparent p-0 text-muted",
    "hover:enabled:bg-[#18203d] hover:enabled:text-text",
    on && selectedWithChildrenClassName,
    "disabled:opacity-35",
    className,
  );
}

/** PTY screen container. */
/** The horizontal and vertical padding of termScreenClassName (px-4, py-3), taken off the grid size. */
export const TERM_PAD_X = 32;
export const TERM_PAD_Y = 24;

export function termScreenClassName(className?: string) {
  return cn(
    "relative min-h-0 flex-1 cursor-text overflow-auto bg-[#070a16] px-4 py-3 font-mono text-[12.5px] leading-5 text-[#e3e7f3] whitespace-pre outline-none",
    "focus-visible:shadow-[inset_0_0_0_1px_#8b7bff55]",
    "[&_[data-term-cursor]]:rounded-sm",
    "[&:focus_[data-term-cursor]]:!bg-[#8b7bff] [&:focus_[data-term-cursor]]:!text-[#070a16]",
    "[&:not(:focus)_[data-term-cursor]]:!bg-transparent [&:not(:focus)_[data-term-cursor]]:!text-inherit [&:not(:focus)_[data-term-cursor]]:shadow-[inset_0_0_0_1px_#8b7bff]",
    className,
  );
}

export function termProbeClassName(className?: string) {
  return cn("pointer-events-none absolute invisible whitespace-pre font-[inherit]", className);
}

export function termLineClassName(className?: string) {
  return cn("min-h-5", className);
}

/** Marks the caret cell (styled via termScreenClassName focus selectors). */
export const TERM_CURSOR_ATTR = "data-term-cursor";

export function termPickIconClassName(className?: string) {
  return cn("grid size-7 shrink-0 place-items-center rounded-lg bg-[#8b7bff1f] text-[#c4b5fd]", className);
}

export function termSepClassName(className?: string) {
  return cn("h-[18px] w-px bg-line-2", className);
}

export function journalRootClassName(className?: string) {
  return cn("flex min-h-0 flex-1 flex-col", className);
}

export function journalToolbarClassName(className?: string) {
  return cn("flex min-h-[46px] items-center gap-2.5 border-b border-line py-2 pl-4 pr-3 text-[12.5px]", className);
}

export function journalBackClassName(className?: string) {
  return cn(
    "inline-flex h-7 items-center gap-1 rounded-lg border-0 bg-transparent py-0 pl-1 pr-2 text-[12.5px] text-muted hover:bg-white/[0.05] hover:text-text",
    className,
  );
}

export function journalTermChipClassName(className?: string) {
  return cn(
    "inline-flex items-center gap-1.5 font-mono text-xs",
    "[&_button]:grid [&_button]:place-items-center [&_button]:border-0 [&_button]:bg-transparent [&_button]:p-0 [&_button]:text-muted hover:[&_button]:text-text",
    className,
  );
}

export function journalBodyClassName(className?: string) {
  return cn("flex min-h-0 flex-1", className);
}

/** The filter panel at the left of the journal: search, projects, cards and who. */
export function journalPanelClassName(className?: string) {
  return cn("flex w-[280px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-line p-4", className);
}

export function journalPanelHeadClassName(className?: string) {
  return cn("flex min-h-8 items-center justify-between gap-2", className);
}

export function journalPanelFieldClassName(className?: string) {
  return cn(
    "flex flex-col gap-2 [&>span:first-child]:text-xs [&>span:first-child]:font-semibold [&>span:first-child]:text-muted",
    className,
  );
}

export function journalSearchClassName(className?: string) {
  return cn(
    "flex h-9 items-center gap-2 rounded-[10px] border border-line-2 bg-bg px-3 text-muted focus-within:border-[#6c57ff]",
    "[&_input]:h-full [&_input]:min-w-0 [&_input]:flex-1 [&_input]:border-0 [&_input]:bg-transparent [&_input]:text-[13px] [&_input]:text-text [&_input]:outline-none placeholder:[&_input]:text-faint",
    className,
  );
}

export function journalMainClassName(className?: string) {
  return cn("flex min-h-0 min-w-0 flex-1 flex-col", className);
}

/** @deprecated Journal no longer uses a chip row; kept for compatibility. */
export function journalChipsClassName(className?: string) {
  return cn("flex flex-wrap items-center gap-2 border-b border-line px-4 py-2", className);
}

/** The rows scroll under a sticky header; the bottom padding keeps the last row clear of the footer. */
export function journalTableClassName(className?: string) {
  return cn("min-h-0 min-w-0 flex-1 overflow-auto pb-4 [scroll-padding-bottom:16px]", className);
}

const JOURNAL_ROW_GRID =
  "grid grid-cols-[84px_180px_minmax(0,1fr)_120px_180px_150px] items-center gap-3 border-b border-line px-4 text-[12.5px]";

/** Shared height shell so the journal table header and Detail drawer header borders align. */
export function journalColumnHeadShellClassName(className?: string) {
  return cn("box-border min-h-10 shrink-0 items-center border-b border-line py-0", className);
}

export function journalRowHeadClassName(className?: string) {
  return cn(
    JOURNAL_ROW_GRID,
    journalColumnHeadShellClassName(),
    "journal-table-head-row sticky top-0 z-[1] bg-[#0a0e1e] text-xs text-faint",
    className,
  );
}

export function journalRowClassName(on?: boolean, className?: string) {
  return cn(
    JOURNAL_ROW_GRID,
    "py-2.5",
    "cursor-pointer transition-colors hover:bg-white/[0.024] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#8b7bff66]",
    on && selectedWithChildrenClassName,
    className,
  );
}

export function journalWhoClassName(who: string, className?: string) {
  return cn(
    "grid size-[22px] shrink-0 place-items-center rounded-full text-xs font-bold",
    who === "agent" ? "bg-[#60a5fa22] text-agent" : "bg-[#60a5fa33] text-[#93c5fd]",
    className,
  );
}

/** The result as a filled badge by meaning: green done, red failed, neutral sent; dark text. */
export function journalResultClassName(result: string, className?: string) {
  return cn(
    "inline-flex h-[22px] items-center self-start rounded-md px-2 text-xs font-bold text-bg",
    result === "ok" ? "bg-ok" : result === "failed" ? "bg-bad" : "bg-[#c5cbe0]",
    className,
  );
}

/** The footer under the rows, outside the scroll: "Showing 1–100 of 1284 rows" and "Load more". */
export function journalFootClassName(className?: string) {
  return cn(
    "flex min-h-11 shrink-0 items-center gap-3 border-t border-line bg-bg px-4 py-1 text-xs text-faint",
    className,
  );
}

export function journalDetailClassName(className?: string) {
  return cn("flex w-[360px] shrink-0 flex-col overflow-auto border-l border-line bg-[#0d1328]", className);
}

export function jdHeadClassName(className?: string) {
  return cn("flex", journalColumnHeadShellClassName(), "journal-detail-head pr-2.5 pl-4 text-[13px]", className);
}

export function jdTitleClassName(className?: string) {
  return cn("flex flex-col gap-1 px-4 pt-4 pb-2.5 [&_b]:break-words [&_b]:text-sm [&_.text-faint]:text-xs", className);
}

export function jdKindClassName(kind: "agent" | "decision" | "developer", className?: string) {
  return cn(
    "text-xs font-semibold uppercase tracking-wide",
    kind === "agent" && "text-agent",
    kind === "decision" && "text-[#c4b5fd]",
    kind === "developer" && "text-[#93c5fd]",
    className,
  );
}

export function jdFactsClassName(className?: string) {
  return cn("px-4", className);
}

export function jdFactClassName(className?: string) {
  return cn(
    "flex items-baseline justify-between gap-3.5 border-b border-line py-2 text-[12.5px] [&>b]:min-w-0 [&>b]:truncate [&>b]:text-right [&>b]:font-medium [&>span]:shrink-0 [&>span]:text-faint [&_b.font-mono]:text-xs",
    className,
  );
}

export function jdDotClassName(className?: string) {
  return cn("mr-1.5 inline-block size-[7px] rounded-full bg-current align-[1px]", className);
}

export function jdNoteClassName(className?: string) {
  return cn(
    "mx-4 mt-3.5 rounded-[10px] border border-line bg-[#111832] p-2.5 text-xs leading-normal text-muted",
    className,
  );
}

export function jdErrorClassName(className?: string) {
  return cn(
    "mx-4 mt-3.5 max-h-[180px] overflow-auto rounded-[10px] border border-[#5b2330] bg-[#1f1016] p-2.5 text-xs leading-snug whitespace-pre-wrap text-[#fca5a5]",
    className,
  );
}

export function jdActionsClassName(className?: string) {
  return cn(
    "grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-2 border-t border-line p-3.5 px-4 [&_.btn]:h-[34px] [&_.btn]:justify-center [&_.btn]:px-2.5 [&_.btn]:text-[12.5px] [&_.btn]:whitespace-nowrap",
    className,
  );
}
