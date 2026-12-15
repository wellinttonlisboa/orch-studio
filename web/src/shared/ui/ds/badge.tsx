import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone: StatusTone;
  /** Filled: the tone colour behind dark text. Outline: the tone colour on the surface, for the off state. */
  filled?: boolean;
  children: ReactNode;
};

/** A compact state badge: filled for "on" states, outline for neutral "off" states. */
export function Badge({ tone, filled = false, className, children, ...props }: BadgeProps) {
  const t = STATUS_TONE[tone];
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 py-0 text-xs font-bold whitespace-nowrap",
        filled ? "text-bg" : "",
        className,
      )}
      style={filled ? { background: t.ink, borderColor: t.ink } : { color: t.ink, borderColor: t.bd }}
      {...props}
    >
      {children}
    </span>
  );
}
