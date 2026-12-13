import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

/** Campo escuro; mantém color-scheme dark mesmo em tema claro do SO. */
export function Input({ className, type = "text", ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        "h-[38px] w-full min-w-0 rounded-[10px] border border-line-2 bg-rail px-3 text-[13.5px] text-text outline-none color-scheme-dark placeholder:text-faint focus:border-[#4d5778] disabled:opacity-[0.55]",
        className,
      )}
      {...props}
    />
  );
}
