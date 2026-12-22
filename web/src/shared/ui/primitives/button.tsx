import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

/** Destructive action: tinted bad surface with bad ink and icon; distinct from neutral outline buttons. */
export const destructiveButtonClassName =
  "border border-bad/45 bg-bad/15 text-bad-ink hover:border-bad/70 hover:bg-bad/25 active:bg-bad/30 focus-visible:outline-bad [&_svg]:text-bad";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-[filter,background-color,border-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted disabled:pointer-events-none disabled:border disabled:border-line disabled:bg-raised disabled:bg-none disabled:text-faint disabled:opacity-100 disabled:shadow-none disabled:[&_svg]:text-faint",
  {
    variants: {
      variant: {
        attention: "border border-you bg-you text-bg hover:brightness-110 focus-visible:outline-you-ink",
        primary:
          "border-0 bg-gradient-to-br from-violet to-violet-2 text-white shadow-[0_6px_20px_-6px_#7c6cffb3] hover:brightness-110 focus-visible:outline-violet",
        neutral: "border border-line-2 bg-panel-2 text-text-2 hover:border-[#3a4468] focus-visible:outline-muted",
        ghost: "border border-transparent bg-transparent text-text-2 hover:bg-white/[0.05]",
        danger: destructiveButtonClassName,
      },
      size: {
        sm: "h-8 rounded-[7px] px-[11px] text-[12.5px]",
        md: "h-9 rounded-[10px] px-3.5 text-[13px]",
      },
    },
    defaultVariants: {
      variant: "neutral",
      size: "md",
    },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild = false, type = "button", ...props }: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} type={asChild ? undefined : type} {...props} />
  );
}
