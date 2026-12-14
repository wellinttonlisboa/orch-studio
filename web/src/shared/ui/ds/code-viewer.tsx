import { cn } from "../../lib/cn.ts";

export function codeViewerClassName(className?: string) {
  return cn(
    "ds-code-viewer flex-1 overflow-auto pb-10 pt-2.5 font-mono text-[12.5px] leading-5 text-[var(--code-fg)]",
    "bg-[var(--code-bg)]",
    className,
  );
}

/** File viewer with line selection (Sessions). */
export function codeViewerSelectableClassName(className?: string) {
  return cn(
    codeViewerClassName("relative"),
    "[&_.ds-code-line.sel]:bg-[#12203a] [&_.ds-code-line.sel]:shadow-[inset_3px_0_0_var(--agent)]",
    "[&_.ds-code-gutter]:cursor-pointer [&_.ds-code-gutter]:border-0 [&_.ds-code-gutter]:bg-transparent",
    className,
  );
}

export function codeDiffViewerClassName(className?: string) {
  return cn(codeViewerClassName("overflow-x-auto px-0 pb-4 pt-1"), className);
}

export function codeLineClassName(className?: string) {
  return cn("ds-code-line group/ds-code-line flex whitespace-pre hover:bg-[var(--code-hl)]", className);
}

export function codeLineGutterClassName(className?: string) {
  return cn(
    "ds-code-gutter w-14 shrink-0 select-none pr-4 text-right text-[var(--code-gutter)]",
    "group-hover/ds-code-line:text-[var(--code-gutteron)]",
    className,
  );
}

export function codeDiffLineClassName(kind?: "add" | "del", className?: string) {
  return cn(
    codeLineClassName(),
    kind === "add" && "bg-[rgba(46,160,67,0.16)] hover:bg-[rgba(46,160,67,0.24)]",
    kind === "del" && "bg-[rgba(248,81,73,0.14)] hover:bg-[rgba(248,81,73,0.2)]",
    className,
  );
}

export function codeDiffGutterClassName(className?: string) {
  return cn(codeLineGutterClassName("w-[46px] pr-2.5"), className);
}

export function codeDiffSignClassName(kind?: "add" | "del", className?: string) {
  return cn(
    "w-[18px] shrink-0 select-none text-center text-xs text-[var(--code-gutter)]",
    kind === "add" && "text-ok-ink",
    kind === "del" && "text-bad-ink",
    className,
  );
}

export function diffCollapsedGapClassName(className?: string) {
  return cn(
    "flex h-[26px] w-full cursor-pointer items-center gap-2 border-0 border-y border-line bg-[color-mix(in_srgb,var(--code-bg)_80%,#3b82f6_8%)] py-0 pl-[66px] pr-0",
    "font-inherit text-xs text-[var(--code-gutter)] hover:text-[var(--code-fg)]",
    className,
  );
}

export function diffInlineNoteClassName(open?: boolean, className?: string) {
  return cn(
    "my-0.5 mb-1.5 ml-[120px] mr-3 flex items-center gap-2 whitespace-normal rounded-lg border border-line bg-panel-2 px-2.5 py-[7px]",
    "font-sans text-[12.5px] text-text-2",
    open && "border-you-line bg-you-bg text-you-ink",
    className,
  );
}
