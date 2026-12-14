import { cn } from "../../lib/cn.ts";
import { cardClassName } from "./surface.tsx";

export function commitHeadSectionClassName(className?: string) {
  return cardClassName(
    undefined,
    cn("flex items-start gap-3.5 border-[#3a2f12] bg-[#15120a] px-[18px] py-4", className),
  );
}

export function commitMarkClassName(className?: string) {
  return cn("grid size-8 shrink-0 place-items-center rounded-[10px] bg-[#2a2210] text-you-ink", className);
}

export function commitMessageClassName(className?: string) {
  return cn("flex max-w-[720px] flex-col gap-1", className);
}

export function commitBodyClassName(withChat?: boolean, className?: string) {
  return cn(
    "grid items-start gap-3.5 max-[1150px]:grid-cols-1",
    withChat ? "grid-cols-[minmax(0,1fr)_minmax(340px,420px)]" : "grid-cols-1",
    className,
  );
}
