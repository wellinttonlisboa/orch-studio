import { cn } from "../../lib/cn.ts";
import { destructiveButtonClassName } from "../primitives/button.tsx";
import { selectedClassName } from "./selected.ts";

export type ActionButtonVariant = "default" | "primary" | "danger" | "ghost";
export type ActionButtonSize = "sm" | "md" | "lg";

export type ActionButtonOpts = {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  selected?: boolean;
};

export function actionButtonClassName(opts?: ActionButtonOpts, className?: string) {
  const variant = opts?.variant ?? "default";
  const size = opts?.size ?? "md";
  return cn(
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-line-2 bg-panel-2 px-[13px] text-[13px] text-[#e3e6f0]",
    "hover:enabled:border-[#3a4468] disabled:cursor-default disabled:opacity-55",
    size === "sm" && "h-7 rounded-[7px] px-2.5 text-xs",
    size === "md" && "h-[34px]",
    size === "lg" && "h-10 rounded-[10px] px-4",
    // The one primary of the design system: the violet gradient of the Button primitive.
    variant === "primary" &&
      "border-transparent bg-gradient-to-br from-violet to-violet-2 font-semibold text-white shadow-[0_6px_20px_-6px_#7c6cffb3] hover:enabled:border-transparent hover:brightness-110 focus-visible:outline-violet",
    // Destructive: the same neutral outline with a red icon as the Button primitive.
    variant === "danger" && cn(destructiveButtonClassName, "hover:enabled:border-[#3a4468]"),
    variant === "ghost" &&
      "border-transparent bg-transparent text-muted hover:enabled:border-transparent hover:enabled:bg-transparent hover:enabled:text-text",
    opts?.selected && cn(selectedClassName, "border-transparent"),
    className,
  );
}
