import { cn } from "../../lib/cn.ts";

export type ActionButtonVariant = "default" | "primary" | "danger" | "ghost";
export type ActionButtonSize = "sm" | "md" | "lg";

export type ActionButtonOpts = {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  selected?: boolean;
  glow?: boolean;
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
    variant === "primary" &&
      "border-text bg-text font-semibold text-bg hover:enabled:border-text hover:enabled:bg-white",
    variant === "danger" && "border-bad-line bg-bad-bg text-bad-ink",
    variant === "ghost" &&
      "border-transparent bg-transparent text-muted hover:enabled:border-transparent hover:enabled:bg-transparent hover:enabled:text-text",
    opts?.selected && "border-[#4c3f8f] bg-[#8b7bff1f] text-[#d9d3ff]",
    opts?.glow && "shadow-[0_0_0_3px_#60a5fa33]",
    className,
  );
}
