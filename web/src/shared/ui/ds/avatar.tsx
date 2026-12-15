import { cn } from "../../lib/cn.ts";

/** User avatar: no ring, transparent fill, initials in #c4b5fd (photo or initials fallback). */
export function avatarClassName(className?: string) {
  return cn(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-transparent font-semibold tracking-wide text-[#c4b5fd]",
    className,
  );
}
