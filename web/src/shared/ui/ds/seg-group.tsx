import * as ToggleGroup from "@radix-ui/react-toggle-group";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export type SegItem<K extends string> = {
  k: K;
  label?: string;
  icon?: ReactNode;
  bar?: string;
  ink?: string;
  count?: number;
  aria?: string;
  title?: string;
};

export type SegGroupProps<K extends string> = {
  items: SegItem<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  tabs?: boolean;
  scroll?: boolean;
  className?: string;
};

export function SegGroup<K extends string>({
  items,
  value,
  onChange,
  label,
  tabs,
  scroll,
  className,
}: SegGroupProps<K>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as K)}
      aria-label={label}
      className={cn(
        "inline-flex h-9 max-w-full items-center gap-2 rounded-[10px] border border-line bg-panel p-0.5 color-scheme-dark",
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
            aria-label={o.aria ?? o.label}
            title={o.title}
            className={cn(
              "inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-[7px] border-0 px-2.5 text-[13px] font-medium text-muted transition-colors",
              "hover:bg-white/[0.04] hover:text-text",
              "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-muted",
              "data-[state=on]:bg-raised data-[state=on]:text-text data-[state=on]:shadow-[inset_0_0_0_1px_#3a4570]",
              !o.label && "w-8 px-0",
            )}
          >
            {o.bar && (
              <span className="h-3.5 w-[3px] shrink-0 rounded-[2px]" style={{ background: o.bar }} aria-hidden />
            )}
            {o.icon}
            {o.label && <span>{o.label}</span>}
            {o.count !== undefined && (
              <span
                className={cn(
                  "inline-grid min-w-5 place-items-center rounded-md border border-line-2 bg-raised px-1.5 text-[11px] font-semibold tabular-nums text-text-2",
                  on && "bg-panel",
                )}
                style={o.ink ? { color: o.ink } : undefined}
              >
                {o.count}
              </span>
            )}
          </ToggleGroup.Item>
        );
      })}
    </ToggleGroup.Root>
  );
}
