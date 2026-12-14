import type { ButtonHTMLAttributes, ReactNode } from "react";
import { IconButton as PrimitiveIconButton } from "../primitives/icon-button.tsx";
import { DsIcon, type DsIconName } from "../icons/index.ts";

export type DsIconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: DsIconName;
  label: string;
  open?: boolean;
  size?: 36 | 32;
  kbd?: string;
  children?: ReactNode;
};

export function IconButton({ icon, label, open, size = 36, kbd, className, children, ...props }: DsIconButtonProps) {
  const iconSize = size === 32 ? 16 : 20;
  return (
    <PrimitiveIconButton
      label={label}
      tone={open ? "open" : "closed"}
      size={size === 32 ? "sm" : "md"}
      data-kbd={kbd}
      className={className}
      {...props}
    >
      {children ?? <DsIcon name={icon} size={iconSize} className={open ? "text-white" : undefined} />}
    </PrimitiveIconButton>
  );
}
