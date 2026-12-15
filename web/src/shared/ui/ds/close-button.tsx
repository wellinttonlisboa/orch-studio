import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";
import { DsIcon } from "../icons/index.ts";
import { IconButton } from "../primitives/icon-button.tsx";

export type CloseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** The accessible name, already translated. */
  label: string;
  /** 36 on desktop, 44 where the control is touched (a sheet or a drawer). */
  size?: 36 | 44;
};

/** The one close control of dialogs, sheets and popovers: the x icon at 16px in a 36px (44px touch) button, top right. */
export function CloseButton({ label, size = 36, className, ...props }: CloseButtonProps) {
  return (
    <IconButton label={label} className={cn("[&_svg]:size-4", size === 44 && "size-11", className)} {...props}>
      <DsIcon name="x" size={16} />
    </IconButton>
  );
}
