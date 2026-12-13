import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

export const badgeVariants = cva(
  "inline-flex min-w-[15px] items-center justify-center rounded-lg px-1 font-bold tabular-nums",
  {
    variants: {
      variant: {
        you: "bg-you text-bg",
        ok: "bg-ok text-bg",
        bad: "bg-bad text-bg",
        neutral: "bg-raised text-text-2 border border-line-2",
      },
      size: {
        sm: "h-[15px] text-[9.5px]",
        md: "h-[18px] min-w-[18px] text-[10px]",
      },
    },
    defaultVariants: {
      variant: "neutral",
      size: "sm",
    },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}
