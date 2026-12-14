import { cn } from "../../lib/cn.ts";

export function planDocMetaClassName(className?: string) {
  return cn("min-h-6", className);
}

export function planDocRowClassName(className?: string) {
  return cn("flex min-h-8 items-center gap-2", className);
}

export function planDocRowLinkClassName(active?: boolean, className?: string) {
  return cn(
    "flex-1 text-[13px] text-text-2 no-underline hover:text-text hover:underline",
    active && "font-semibold text-text",
    className,
  );
}
