import { cn } from "../../lib/cn.ts";

export function filterFieldBoxClassName(className?: string) {
  return cn(
    "flex h-8 w-full items-center gap-1.5 rounded-[9px] border border-line-2 bg-[#0d1224] px-1.5 pl-2.5 text-muted transition-[border-color] duration-150 focus-within:border-[#4c3f8f]",
    className,
  );
}

export function filterFieldInputClassName(className?: string) {
  return cn("h-full min-w-0 flex-1 border-0 bg-transparent text-xs text-text outline-none", className);
}

export function filterFieldClearClassName(className?: string) {
  return cn(
    "grid size-6 shrink-0 place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-line-2 hover:text-text",
    className,
  );
}

/** Plain controls inside FilterField (Tailwind preflight is off; native button chrome must be cleared). */
export function filterFieldPlainButtonClassName(className?: string) {
  return cn("appearance-none border-0 bg-transparent p-0", className);
}
