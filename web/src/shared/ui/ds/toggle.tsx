import { cn } from "../../lib/cn.ts";

/**
 * The one switch of the studio. Track 44 x 24 px with a 1 px border, thumb 18 px.
 * The thumb is vertically centred with a 3 px inset from the outer track edge in both states;
 * the on state moves it by track width - thumb - 2 * inset = 20 px.
 * Off: raised track with the neutral border. On: the shared selected violet gradient.
 */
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
        "relative h-6 w-11 shrink-0 rounded-full border p-0 transition-colors color-scheme-dark",
        checked ? "border-transparent bg-gradient-to-br from-[#6c57ff] to-[#4e61ff]" : "border-line-2 bg-raised",
        disabled && "cursor-not-allowed border-line bg-raised opacity-100",
        className,
      )}
      onClick={() => onCheckedChange(!checked)}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-[18px] rounded-full transition-transform",
          checked ? "translate-x-5 bg-white" : "bg-text-2",
          disabled && "bg-faint",
        )}
        aria-hidden
      />
    </button>
  );
}
