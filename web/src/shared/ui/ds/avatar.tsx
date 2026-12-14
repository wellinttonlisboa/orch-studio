import { cn } from "../../lib/cn.ts";

export function avatarClassName(initials?: boolean, className?: string) {
  return cn(
    "inline-flex shrink-0 rounded-full object-cover shadow-[0_0_0_1px_#262f52]",
    initials && "items-center justify-center bg-[#1e3a5f] font-semibold tracking-wide text-[#bfdbfe]",
    className,
  );
}
