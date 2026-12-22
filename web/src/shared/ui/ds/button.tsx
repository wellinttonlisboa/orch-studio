import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { Button as PrimitiveButton, type buttonVariants as primitiveVariants } from "../primitives/button.tsx";
import { DsIcon, type DsIconName } from "../icons/index.ts";

export const dsButtonVariants = cva("", {
  variants: {
    variant: {
      primary: "",
      you: "",
      neutral: "",
      ghost: "",
      danger: "",
      destructive: "",
    },
    size: {
      md: "",
      sm: "",
      "36": "",
      "32": "",
    },
  },
});

export type DsButtonVariant = "primary" | "you" | "neutral" | "ghost" | "danger" | "destructive";

export type DsButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: DsButtonVariant;
  size?: 36 | 32 | "md" | "sm";
  icon?: DsIconName;
  iconRight?: DsIconName;
  children?: ReactNode;
  asChild?: boolean;
};

function mapVariant(v: DsButtonVariant): VariantProps<typeof primitiveVariants>["variant"] {
  if (v === "you") return "attention";
  if (v === "destructive") return "danger";
  return v === "danger" ? "danger" : v;
}

function mapSize(s: DsButtonProps["size"]) {
  if (s === 32 || s === "sm") return "sm" as const;
  return "md" as const;
}

export function Button({
  variant = "neutral",
  size = 36,
  icon,
  iconRight,
  className,
  children,
  ...props
}: DsButtonProps) {
  const iconSize = 16;
  return (
    <PrimitiveButton
      variant={mapVariant(variant)}
      size={mapSize(size)}
      className={cn(
        dsButtonVariants({ variant, size: size === 32 ? "32" : "36" }),
        (size === 36 || size === undefined || size === "md") && "min-h-9 max-lg:min-h-11",
        size === 32 || size === "sm" ? "min-h-8" : null,
        className,
      )}
      {...props}
    >
      {icon && <DsIcon name={icon} size={iconSize} />}
      {children}
      {iconRight && <DsIcon name={iconRight} size={iconSize} />}
    </PrimitiveButton>
  );
}
