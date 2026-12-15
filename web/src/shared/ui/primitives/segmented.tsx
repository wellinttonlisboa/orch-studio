import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/cn.ts";
import { selectedStateOnClassName } from "../ds/selected.ts";

export type SegmentedProps = ComponentPropsWithoutRef<typeof ToggleGroup.Root>;

export function Segmented({ className, ...props }: SegmentedProps) {
  return (
    <ToggleGroup.Root
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-[10px] border border-line bg-panel p-0.5 color-scheme-dark",
        className,
      )}
      {...props}
    />
  );
}

export function SegmentedItem({ className, ...props }: ComponentPropsWithoutRef<typeof ToggleGroup.Item>) {
  return (
    <ToggleGroup.Item
      className={cn(
        "inline-flex h-7 min-w-9 items-center justify-center rounded-[7px] bg-transparent px-2.5 text-[13px] font-medium text-faint transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-muted disabled:pointer-events-none disabled:opacity-50 ",
        selectedStateOnClassName,
        className,
      )}
      {...props}
    />
  );
}
