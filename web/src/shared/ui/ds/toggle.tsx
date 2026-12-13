import { cn } from "../../lib/cn.ts";

export function Toggle({
  checked,
  onCheckedChange,
  label,
  id,
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border border-line-2 bg-panel transition-colors color-scheme-dark",
        checked && "border-violet/50 bg-violet/25",
        disabled && "opacity-50",
        className,
      )}
      onClick={() => onCheckedChange(!checked)}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-5 rounded-full bg-text-2 shadow transition-transform",
          checked && "translate-x-5 bg-violet",
        )}
        aria-hidden
      />
    </button>
  );
}
