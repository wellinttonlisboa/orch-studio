import { cn } from "../../lib/cn.ts";

export function liveFeedRowClassName(active?: boolean, className?: string) {
  return cn("flex items-start gap-3 rounded-[9px] px-2.5 py-2", active && "bg-agent-bg", className);
}

export function liveFeedRowIconClassName(className?: string) {
  return cn("grid size-[26px] shrink-0 place-items-center rounded-[7px] bg-raised text-muted", className);
}
