import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

/** Dark field; keeps color-scheme dark when the OS uses a light theme. */
export function Input({ className, type = "text", ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        "h-9 w-full min-w-0 max-md:h-11 max-md:min-h-11 rounded-[10px] ds-field-dark border px-3 text-[13.5px] outline-none placeholder:text-faint",
        className,
      )}
      {...props}
    />
  );
}
