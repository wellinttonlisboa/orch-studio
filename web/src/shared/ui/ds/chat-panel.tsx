import { cn } from "../../lib/cn.ts";
import { cardClassName } from "./surface.tsx";

export function chatPanelClassName(_opts?: { compact?: boolean; headless?: boolean }, className?: string) {
  return cardClassName(undefined, cn("sticky top-3 flex max-h-[calc(100vh-230px)] min-h-[420px] flex-col", className));
}

/** Sessions workspace: fills the column, no card chrome, composer pinned to the bottom. */
export function sessionsChatPanelClassName(className?: string) {
  return cn("static flex h-full min-h-0 max-h-none flex-1 flex-col border-0 bg-transparent", className);
}

/** Reading column for the center chat (720px); full width in the 380px rail. */
export function sessionsChatColumnClassName(centered?: boolean, className?: string) {
  return cn("flex min-h-0 w-full flex-1 flex-col", centered && "mx-auto max-w-[720px]", className);
}

export function chatHeadClassName(className?: string) {
  return cn("flex items-center gap-2.5 border-b border-line px-3.5 py-3", className);
}

export function chatMarkClassName(className?: string) {
  return cn("grid size-7 shrink-0 place-items-center rounded-[9px] bg-[#16213a] text-[#93c5fd]", className);
}

export function chatTitleClassName(className?: string) {
  return cn("truncate text-[13px]", className);
}

export function chatScrollClassName(className?: string) {
  return cn("flex flex-1 flex-col gap-3 overflow-auto p-3.5", className);
}

export function chatEmptyClassName(className?: string) {
  return cn(
    "flex items-start gap-2.5 rounded-[10px] border border-dashed border-[#262f52] p-2.5 text-[13px] leading-normal",
    className,
  );
}

export function chatAskClassName(className?: string) {
  return cn("flex max-w-[88%] flex-col items-end gap-0.5 self-end", className);
}

export function chatBubbleClassName(className?: string) {
  return cn(
    "rounded-[12px_12px_3px_12px] border border-[#2c3a55] bg-[#1f2937] px-3 py-2 text-[13px] [&_.ds-prose_p:last-child]:mb-0",
    className,
  );
}

export function chatMetaClassName(className?: string) {
  return cn("text-xs", className);
}

export function chatEndClassName(bad?: boolean, className?: string) {
  return cn("flex items-center gap-1.5 pl-9 text-xs text-ok-ink", bad && "text-bad-ink", className);
}

export function chatInputClassName(className?: string) {
  return cn("flex flex-col gap-2 border-t border-line px-3.5 py-3", className);
}

export function chatClosedClassName(className?: string) {
  return cn("border-t border-line px-3.5 py-3 text-xs", className);
}

export function chatRefsClassName(className?: string) {
  return cn("flex flex-wrap gap-1.5", className);
}

export function chatRefClassName(className?: string) {
  return cn(
    "inline-flex items-center gap-1.5 rounded-md border border-line-2 bg-[#131a33] py-0.5 pl-[7px] pr-1 text-xs text-text-2 [&_button]:grid [&_button]:cursor-pointer [&_button]:place-items-center [&_button]:border-0 [&_button]:bg-transparent [&_button]:p-0.5 [&_button]:text-faint",
    className,
  );
}
