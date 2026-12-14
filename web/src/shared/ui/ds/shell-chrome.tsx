import { cn } from "../../lib/cn.ts";

/** Desktop column: project sections, terminal, update control (logo lives in the top bar). */
export function shellRailNavClassName(className?: string) {
  return cn(
    "rail flex h-full w-[52px] shrink-0 flex-col items-center gap-2",
    "border-r border-line bg-rail py-3.5",
    className,
  );
}

export function shellRailBtnClassName(on?: boolean, className?: string) {
  return cn(
    "shell-rail-mark group relative grid size-9 place-items-center rounded-[11px] border-0 bg-transparent text-faint no-underline",
    "transition-[background,color,transform] duration-150",
    "hover:bg-[#ffffff0d] hover:text-text-2",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b7bff88]",
    "[&_svg]:transition-transform [&_svg]:duration-150 hover:[&_svg]:scale-[1.06] active:[&_svg]:scale-[0.96]",
    on && [
      "bg-gradient-to-br from-violet to-violet-2 text-white shadow-none",
      "hover:from-violet hover:to-violet-2",
      "before:absolute before:-left-[9px] before:top-1/2 before:h-[22px] before:w-1 before:-translate-y-1/2",
      "before:rounded-r before:bg-gradient-to-b before:from-violet before:to-violet-2",
      "before:shadow-[0_0_12px_#8b7bffaa] before:content-['']",
    ],
    className,
  );
}

export function shellRailSepClassName(className?: string) {
  return cn("my-0.5 h-px w-[30px] shrink-0 bg-line-2", className);
}

export function shellRailSpacerClassName(className?: string) {
  return cn("mt-auto", className);
}

export function shellRailBadgeClassName(termCount?: boolean, className?: string) {
  return cn(
    "absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-lg px-1",
    "text-[10px] font-bold leading-none text-bg shadow-[0_0_0_2px_var(--color-rail)]",
    termCount ? "bg-agent" : "bg-you",
    className,
  );
}

export function shellRailDotClassName(className?: string) {
  return cn(
    "absolute right-1.5 top-1.5 size-2 rounded-full bg-agent",
    "shadow-[0_0_0_2px_var(--color-rail)]",
    className,
  );
}

export function shellRailTipClassName(className?: string) {
  return cn(
    "pointer-events-none invisible absolute left-[calc(100%+18px)] top-1/2 z-[60]",
    "flex -translate-x-1 translate-y-[-50%] flex-col gap-0.5 rounded-[10px]",
    "border border-[#2b3560] bg-[#1a2140] px-3 py-2 text-left whitespace-nowrap",
    "opacity-0 shadow-[0_12px_30px_-8px_#000c]",
    "transition-[opacity,transform,visibility] duration-[120ms]",
    "before:absolute before:-left-[5px] before:top-1/2 before:size-2 before:-translate-y-1/2",
    "before:rotate-45 before:border-b before:border-l before:border-[#2b3560] before:bg-[#1a2140] before:content-['']",
    "group-hover:visible group-hover:translate-x-0 group-hover:opacity-100 group-hover:delay-200",
    "group-focus-visible:visible group-focus-visible:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:delay-200",
    "group-data-[state=open]:hidden",
    className,
  );
}

export function shellRailTipTitleClassName(className?: string) {
  return cn("text-[13px] font-semibold text-[#eef0fa]", className);
}

export function shellRailTipSubClassName(className?: string) {
  return cn("text-xs font-normal text-faint", className);
}

/** Project header row (tabs, switcher, search, profile actions). */
export function shellTopbarClassName(className?: string) {
  return cn("shell-topbar topbar gap-2.5 border-b border-line bg-bg px-5 py-3", className);
}

export function shellTopbarTabCloseClassName(className?: string) {
  return cn(
    "tab-x btn ghost grid size-4 place-items-center rounded opacity-60 hover:bg-[#262f52] hover:opacity-100",
    className,
  );
}

/** Bottom connection / agents / branch strip on large screens. */
export function shellStatusBarClassName(className?: string) {
  return cn(
    "statusbar flex w-full shrink-0 flex-wrap items-center gap-y-1 border-t border-line bg-statusbar px-5 py-2",
    "text-[12.5px] text-muted",
    className,
  );
}

export type StatusBarItemTone = "default" | "agent" | "you" | "bad" | "off";

export function shellStatusBarItemClassName(tone?: StatusBarItemTone, className?: string) {
  return cn(
    "sb-item inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-inherit",
    "[&:is(a,button)]:hover:bg-[#151c36] [&:is(a,button)]:hover:text-text",
    tone === "agent" && "text-[#93c5fd]",
    tone === "you" && "text-[#fbbf24]",
    tone === "bad" && "text-bad-ink",
    tone === "off" && "text-bad-ink",
    className,
  );
}

export function shellStatusBarBtnClassName(className?: string) {
  return cn(
    "sb-btn cursor-pointer border-0 bg-transparent font-[inherit] text-xs text-inherit",
    "hover:bg-[#151c36] hover:text-text",
    className,
  );
}

export function shellStatusBarSepClassName(className?: string) {
  return cn("sb-sep mx-3 h-3 w-px shrink-0 bg-line-2", className);
}

export function shellStatusBarUpdateClassName(className?: string) {
  return cn(shellStatusBarBtnClassName(), "sb-update text-[12.5px] font-semibold text-[#c4b5fd]", className);
}

export function shellStatusBarTermClassName(className?: string) {
  return cn(
    shellStatusBarItemClassName(),
    "sb-term rounded-lg bg-[#18203d] px-2.5 text-text hover:bg-[#151c36]",
    className,
  );
}

/** Root studio shell: always a vertical stack (top bar, body row, status bar on desktop). */
export function studioAppShellClassName(className?: string) {
  return cn("app orch-app-shell flex h-dvh min-h-0 flex-col overflow-hidden bg-bg", className);
}

/** Primary column beside the rail (topbar + page + status). */
export function shellMainClassName(className?: string) {
  return cn("main min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-transparent", className);
}

/** Scrollable page region on mobile/tablet shell. */
export function shellContentClassName(className?: string) {
  return cn("content min-h-0 flex-1 overflow-auto bg-transparent", className);
}
