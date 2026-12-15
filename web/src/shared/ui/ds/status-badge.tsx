import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";

export type StatusBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone: StatusTone;
  children: ReactNode;
};

/**
 * The filled state badge: a pill of 20px with dark 12px bold text, filled by meaning (blue status, green done, red
 * error, amber needs you, neutral otherwise). The outlined StatusChip is for tags; this one says the state.
 */
export function StatusBadge({ tone, className, children, style, ...props }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-4 items-center justify-center rounded-full px-2 text-xs font-bold whitespace-nowrap text-[#070a16]",
        className,
      )}
      style={{ background: STATUS_TONE[tone].ink, ...style }}
      {...props}
    >
      {children}
    </span>
  );
}
