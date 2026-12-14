import { cn } from "../../lib/cn.ts";
import { cardClassName } from "./surface.tsx";

export function codeReviewClassName(className?: string) {
  return cn("grid items-start gap-3.5 max-[1000px]:grid-cols-1 grid-cols-[280px_minmax(0,1fr)]", className);
}

export function changeListNavClassName(className?: string) {
  return cardClassName(
    undefined,
    cn("sticky top-3 max-h-[calc(100vh-220px)] overflow-auto p-2 px-1.5 text-[13px]", className),
  );
}

export function changeFolderClassName(className?: string) {
  return cn("truncate px-2 pb-1 pt-2.5 text-xs", className);
}

export function diffPanelSectionClassName(className?: string) {
  return cardClassName(undefined, cn("flex flex-col overflow-hidden", className));
}

export function diffHeadClassName(className?: string) {
  return cn("flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2.5", className);
}
