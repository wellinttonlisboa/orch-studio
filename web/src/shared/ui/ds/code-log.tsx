import { cn } from "../../lib/cn.ts";

export function CodeLog({ className, children }: { className?: string; children: string }) {
  return (
    <pre
      className={cn(
        "m-0 max-h-80 overflow-auto border-t border-line bg-[#0b1020] px-3.5 py-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-[#c4c4cc]",
        className,
      )}
    >
      {children}
    </pre>
  );
}
