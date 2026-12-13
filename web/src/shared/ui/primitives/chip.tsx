import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

export const chipVariants = cva(
  "inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11.5px] font-medium",
  {
    variants: {
      variant: {
        neutral: "border-line-2 bg-raised text-text-2",
        you: "border-[#33291a] bg-[#1c1810] text-you-ink",
        ok: "border-[#173026] bg-[#0f1f17] text-ok-ink",
        bad: "border-[#3b1d1d] bg-[#2a1517] text-bad-ink",
        status: "border-[#1e3150] bg-[#0f1522] text-agent-ink",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export type ChipProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof chipVariants>;

export function Chip({ className, variant, ...props }: ChipProps) {
  return <span className={cn(chipVariants({ variant }), className)} {...props} />;
}
