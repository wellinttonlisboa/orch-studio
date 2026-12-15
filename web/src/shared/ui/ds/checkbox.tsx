import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { DsIcon } from "../icons/index.ts";

/**
 * The one checkbox: a 20px box with a 6px radius, the selected gradient when checked, and the label beside it. The
 * native input stays in the page (hidden) so keyboard, form and screen reader behaviour is the browser's own.
 */
export function Checkbox({
  checked,
  onChange,
  disabled,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-9 min-w-0 cursor-pointer items-center gap-3 text-[13.5px] text-text-2",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-md border border-[#5a6694] bg-rail text-white",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-line-2",
          checked && "border-transparent bg-gradient-to-br from-[#6c57ff] to-[#4e61ff]",
        )}
      >
        {checked && <DsIcon name="check" size={16} />}
      </span>
      {children}
    </label>
  );
}
