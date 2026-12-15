import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { selectedStateOnClassName } from "./selected.ts";
import { countPillClassName, type CountBadgeTone } from "./shell-chrome.tsx";

export type SegItem<K extends string> = {
  k: K;
  label?: string;
  icon?: ReactNode;
  bar?: string;
  ink?: string;
  count?: number;
  /** Fills the count by meaning (blue status, amber needs you, red error, green done); zero is outline only. */
  tone?: CountBadgeTone;
  aria?: string;
  title?: string;
};

export type SegGroupProps<K extends string> = {
  items: SegItem<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  /** Underline strip instead of the boxed control (navigation rows). */
  tabs?: boolean;
  /** Announce the group as a tablist and the items as tabs, for a control that switches a view. */
  tabRole?: boolean;
  scroll?: boolean;
  /** Segments share the row width evenly (flex-1 min-w-0 on each item). */
  fill?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * The one segmented/toggle control of the studio: views, filters, choices and tabs.
 * 36 px high (44 px on touch), 8 px gap, border-line on bg-panel. Unselected items are transparent with a neutral
 * label and icon, raised on hover; the selected item is the shared violet gradient.
 */
export function SegGroup<K extends string>({
  items,
  value,
  onChange,
  label,
  tabs,
  tabRole,
  scroll,
  fill,
  disabled,
  className,
}: SegGroupProps<K>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      disabled={disabled}
      onValueChange={(v) => v && !disabled && onChange(v as K)}
      aria-label={label}
      {...(tabRole ? { role: "tablist" } : {})}
      data-seg-group=""
      className={cn(
        "inline-flex h-9 max-w-full shrink-0 items-center gap-2 rounded-[10px] border border-line bg-panel p-0.5 color-scheme-dark max-md:h-11",
        fill && "flex w-full",
        disabled &&
          "seg-group-disabled pointer-events-none border-[var(--field-disabled-border)] bg-[var(--field-disabled-bg)]",
        tabs && "rounded-none border-0 border-b border-line bg-transparent p-0",
        scroll && "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {items.map((o) => {
        const on = o.k === value;
        return (
          <ToggleGroup.Item
            key={o.k}
            value={o.k}
            disabled={disabled}
            aria-label={o.aria ?? o.label}
            title={o.title}
            {...(tabRole ? { role: "tab", "aria-selected": on, "aria-checked": undefined } : {})}
            className={cn(
              "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[7px] border-0 bg-transparent px-2.5 text-[13px] font-medium text-muted transition-colors max-md:h-[38px]",
              fill && "min-w-0 flex-1",
              disabled &&
                "text-[var(--field-disabled-text)] data-[state=off]:hover:bg-transparent data-[state=off]:hover:text-[var(--field-disabled-text)]",
              disabled &&
                on &&
                "opacity-75 data-[state=on]:from-[#6c57ff] data-[state=on]:to-[#4e61ff] data-[state=on]:text-white",
              "data-[state=off]:hover:bg-raised data-[state=off]:hover:text-text",
              "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-muted",
              selectedStateOnClassName,
              disabled && on && "opacity-75",
              !o.label && "w-8 px-0 max-md:w-10",
            )}
          >
            {o.bar && (
              <span className="h-3.5 w-[3px] shrink-0 rounded-[2px]" style={{ background: o.bar }} aria-hidden />
            )}
            {o.icon}
            {o.label && <span>{o.label}</span>}
            {o.count !== undefined &&
              (o.tone ? (
                <span
                  className={countPillClassName(
                    o.tone,
                    o.count,
                    on && o.count === 0 ? "border-white/50 text-white" : undefined,
                  )}
                >
                  {o.count}
                </span>
              ) : (
                <span
                  className={cn(
                    "inline-grid min-w-5 place-items-center rounded-md border border-line-2 bg-raised px-1.5 text-xs font-semibold tabular-nums text-text-2",
                    on && "border-white/40 bg-white/15 text-white",
                  )}
                  style={o.ink ? { color: o.ink } : undefined}
                >
                  {o.count}
                </span>
              ))}
          </ToggleGroup.Item>
        );
      })}
    </ToggleGroup.Root>
  );
}
