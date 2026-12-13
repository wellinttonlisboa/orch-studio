import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

const iconButtonVariants = cva(
  "inline-grid shrink-0 place-items-center rounded-[10px] border-0 text-icon-ink transition-[filter,background-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted disabled:pointer-events-none disabled:opacity-[0.55] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      size: {
        sm: "size-8 [&_svg]:size-4",
        md: "size-[34px] [&_svg]:size-[18px]",
      },
      tone: {
        open: "bg-text text-icon-ink shadow-[0_0_0_1px_#ffffff55,0_6px_18px_-6px_#8b7bff99] hover:brightness-105",
        closed: "bg-transparent text-muted hover:bg-white/[0.08] hover:text-text",
      },
    },
    defaultVariants: {
      size: "md",
      tone: "closed",
    },
  },
);

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof iconButtonVariants> & {
    asChild?: boolean;
    label: string;
  };

export function IconButton({
  className,
  size,
  tone,
  asChild = false,
  label,
  type = "button",
  ...props
}: IconButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      type={asChild ? undefined : type}
      aria-label={label}
      className={cn(iconButtonVariants({ size, tone }), className)}
      {...props}
    />
  );
}
