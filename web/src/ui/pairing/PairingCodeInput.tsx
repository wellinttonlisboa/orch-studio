import { useCallback, useId, useRef, type KeyboardEvent } from "react";
import { formatPairingCode } from "../../domain/device-pairing.ts";
import { cn } from "../../shared/lib/cn.ts";

export function PairingCodeInput({
  value,
  onChange,
  disabled,
  invalid,
  label,
}: {
  value: string;
  onChange: (digits: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  label: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const digits = value.replace(/\D/g, "").slice(0, 6);
  const cells = Array.from({ length: 6 }, (_, i) => digits[i] ?? "");

  const setDigits = useCallback(
    (next: string) => {
      onChange(next.replace(/\D/g, "").slice(0, 6));
    },
    [onChange],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && digits.length > 0 && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
      setDigits(digits.slice(0, -1));
      e.preventDefault();
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12.5px] font-medium text-muted">
        {label}
      </label>
      <button
        type="button"
        className="grid grid-cols-6 gap-2 border-0 bg-transparent p-0 text-left"
        onClick={() => inputRef.current?.focus()}
        disabled={disabled}
      >
        {cells.map((c, i) => (
          <div
            key={i}
            className={cn(
              "flex h-14 items-center justify-center rounded-[10px] border bg-bg text-[22px] font-semibold tabular-nums text-text",
              invalid ? "border-bad" : i === digits.length && !disabled ? "border-lilac" : "border-line-3",
              disabled && "text-muted",
            )}
            aria-hidden
          >
            {c}
          </div>
        ))}
      </button>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        className="sr-only"
        value={formatPairingCode(digits)}
        disabled={disabled}
        onChange={(e) => setDigits(e.target.value)}
        onKeyDown={onKeyDown}
        aria-invalid={invalid || undefined}
      />
    </div>
  );
}
