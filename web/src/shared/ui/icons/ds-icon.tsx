import type { SVGProps } from "react";
import { cn } from "../../lib/cn.ts";
import { DS_ICON_GLYPHS, type DsIconName } from "./paths.tsx";

export type { DsIconName };

export type DsIconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  name: DsIconName;
  size?: number;
};

/** Ícone do design system (traço 1,5, caps arredondados). */
export function DsIcon({ name, size = 18, className, ...props }: DsIconProps) {
  const glyph = DS_ICON_GLYPHS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      className={cn("shrink-0", className)}
      {...props}
    >
      {glyph}
    </svg>
  );
}
