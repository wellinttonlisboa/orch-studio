// One segmented control for the whole studio: views (Grade/Lista), filters (Todas/Abertas), tabs (Arquivos/Git),
// choices (Só para mim/Time). Same look, hover, icons and hints everywhere; tabs or radio buttons for screen readers.
import type { CSSProperties, ReactNode } from "react";
import {
  segmentedItemClassName,
  segmentedRootClassName,
  type SegmentedSize,
} from "../../shared/ui/ds/segmented-control.tsx";
import { Icon, type IconName } from "../icons.tsx";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: IconName;
  hint?: string; // shown by the hint layer (data-hint)
  hintSub?: string;
  after?: ReactNode; // a count or a badge after the label
  disabled?: boolean;
  className?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  tabs = false,
  size = "md",
  className,
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  tabs?: boolean; // role tablist/tab (switches a view); otherwise radiogroup/radio (a choice)
  size?: SegmentedSize;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={segmentedRootClassName(size, className)}
      role={tabs ? "tablist" : "radiogroup"}
      aria-label={label}
      style={style}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={tabs ? "tab" : "radio"}
            disabled={o.disabled}
            {...(tabs ? { "aria-selected": on } : { "aria-checked": on })}
            className={segmentedItemClassName(on, size, o.className)}
            onClick={() => {
              if (!on) onChange(o.value);
            }}
            data-hint={o.hint}
            data-hint-sub={o.hintSub}
          >
            {o.icon && <Icon name={o.icon} size={size === "lg" ? 16 : 13} />}
            {o.label}
            {o.after}
          </button>
        );
      })}
    </div>
  );
}
