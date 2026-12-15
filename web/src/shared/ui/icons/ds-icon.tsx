import type { SVGProps } from "react";
import { cn } from "../../lib/cn.ts";
import { DS_ICON_GLYPHS, type DsIconName } from "./paths.tsx";

export type { DsIconName };

/** The only icon sizes: 16 for text and controls, 20 for icon buttons and bars, 24 for empty states. */
export type DsIconSize = 16 | 20 | 24;

export type DsIconProps = Omit<
  SVGProps<SVGSVGElement>,
  | "children"
  | "width"
  | "height"
  | "viewBox"
  | "fill"
  | "stroke"
  | "strokeWidth"
  | "strokeLinecap"
  | "strokeLinejoin"
  | "shapeRendering"
  | "vectorEffect"
  | "transform"
> & {
  name: DsIconName;
  size?: DsIconSize;
};

/**
 * The one icon component of the studio: 24 grid glyphs drawn at a whole-pixel size (16, 20 or 24) with a 1.5 stroke,
 * round caps and joins, in the colour of the surrounding text. The size and the stroke are not overridable, so every
 * icon is drawn the same way; colour, spin and rotation come from the class name.
 */
export function DsIcon({ name, size = 16, className, ...props }: DsIconProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden={props["aria-label"] ? undefined : true}
      className={cn("shrink-0", className)}
    >
      {DS_ICON_GLYPHS[name]}
    </svg>
  );
}
