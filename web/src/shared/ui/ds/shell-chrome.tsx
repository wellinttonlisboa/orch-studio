import { cn } from "../../lib/cn.ts";

/** Desktop column: logo, project sections, terminal, update control. */
export function shellRailNavClassName(className?: string) {
  return cn(
    "flex h-auto w-[76px] shrink-0 flex-col items-center gap-2",
    "my-3.5 ml-3.5 rounded-[22px] border border-line bg-[var(--rail-float)] py-4",
    "shadow-[0_20px_50px_-20px_#000]",
    className,
  );
}

export function shellRailLogoClassName(className?: string) {
  return cn(
    "shell-rail-mark relative -mt-1 mb-0.5 grid size-[46px] place-items-center overflow-visible rounded-xl",
    className,
  );
}

export function shellRailBtnClassName(on?: boolean, className?: string) {
  return cn(
    "shell-rail-mark group relative grid size-[46px] place-items-center rounded-[14px] border-0 bg-transparent text-[#7d87a8] no-underline",
    "transition-[background,color,transform] duration-150",
    "hover:bg-[#ffffff0d] hover:text-[#e6e9f5]",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b7bff88]",
    "[&_svg]:transition-transform [&_svg]:duration-150 hover:[&_svg]:scale-[1.06] active:[&_svg]:scale-[0.96]",
    on && [
      "bg-[#8b7bff1f] text-[#d9d3ff] shadow-[inset_0_0_0_1px_#8b7bff2e]",
      "hover:bg-[#8b7bff29]",
      "before:absolute before:-left-4 before:top-1/2 before:h-[22px] before:w-1 before:-translate-y-1/2",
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
    "absolute right-[3px] top-1 grid min-w-[15px] place-items-center rounded-lg px-1 py-0",
    "text-xs font-bold text-bg shadow-[0_0_0_2px_var(--rail-float)]",
    termCount ? "bg-agent" : "bg-you",
    className,
  );
}

export function shellRailDotClassName(className?: string) {
  return cn(
    "absolute right-2 top-2 size-[7px] rounded-full bg-agent",
    "shadow-[0_0_0_2px_var(--rail-float)]",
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
  return cn("shell-topbar topbar min-h-16 gap-1.5 border-b-0 bg-transparent px-[30px] py-2.5 pl-[26px]", className);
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
    "statusbar mx-[26px] mb-3.5 ml-[30px] flex h-11 shrink-0 items-center gap-1.5",
    "rounded-[14px] border border-line bg-panel px-3.5 text-xs text-faint",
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
  return cn("sb-sep mx-1 h-[18px] w-px shrink-0 bg-line-2", className);
}

export function shellStatusBarUpdateClassName(className?: string) {
  return cn(
    shellStatusBarBtnClassName(),
    "sb-update inline-flex items-center gap-1.5 text-[#93c5fd]",
    "before:size-1.5 before:rounded-full before:bg-agent before:content-['']",
    className,
  );
}

export function shellStatusBarTermClassName(className?: string) {
  return cn(
    shellStatusBarItemClassName(),
    "sb-term rounded-lg bg-[#18203d] px-2.5 text-text hover:bg-[#151c36]",
    className,
  );
}

/** Primary column beside the rail (topbar + page + status). */
export function shellMainClassName(className?: string) {
  return cn("main bg-transparent", className);
}

/** Scrollable page region on mobile/tablet shell. */
export function shellContentClassName(className?: string) {
  return cn("content min-h-0 flex-1 overflow-auto bg-transparent", className);
}
