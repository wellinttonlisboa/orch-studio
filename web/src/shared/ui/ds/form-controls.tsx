import type { SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";
import { DsIcon } from "../icons/index.ts";

const fieldClass =
  "ds-field-dark w-full min-w-0 rounded-[10px] border text-[13.5px] outline-none placeholder:text-faint color-scheme-dark max-md:min-h-11";

export function FieldSelect({ className, disabled, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(fieldClass, "h-9 appearance-none py-0 pl-3 pr-9 max-md:h-11", className)}
        disabled={disabled}
        {...props}
      />
      <DsIcon
        name="chevdown"
        size={16}
        className={cn(
          "pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted",
          disabled && "text-[var(--field-disabled-text)]",
        )}
      />
    </div>
  );
}

export function FieldTextarea({ className, disabled, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(fieldClass, "min-h-24 resize-y px-3 py-2.5 max-md:min-h-11", className)}
      disabled={disabled}
      {...props}
    />
  );
}
