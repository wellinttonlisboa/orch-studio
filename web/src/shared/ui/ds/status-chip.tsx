import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { STATUS_TONE, type StatusTone } from "./tones.ts";

export type StatusChipProps = HTMLAttributes<HTMLSpanElement> & {
  tone: StatusTone;
  noBar?: boolean;
  children: ReactNode;
};

export function StatusChip({ tone, noBar, className, children, ...props }: StatusChipProps) {
  const t = STATUS_TONE[tone];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-[7px] border border-line-2 bg-raised px-2 py-0 text-xs font-semibold whitespace-nowrap",
        className,
      )}
      style={{ color: t.ink }}
      {...props}
    >
      {!noBar && <span className="h-3 w-[3px] shrink-0 rounded-[2px]" style={{ background: t.dot }} aria-hidden />}
      {children}
    </span>
  );
}
