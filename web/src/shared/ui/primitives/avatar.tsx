import * as AvatarPrimitive from "@radix-ui/react-avatar";
import type { ComponentPropsWithoutRef, HTMLAttributes } from "react";
import { cn } from "../../lib/cn.ts";

export function Avatar({ className, ...props }: ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        "relative flex size-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[1.5px] border-text bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

export function AvatarImage({ className, ...props }: ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>) {
  return <AvatarPrimitive.Image className={cn("aspect-square size-full object-cover", className)} {...props} />;
}

export function AvatarFallback({ className, ...props }: ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      className={cn("text-[12.5px] font-semibold tracking-wide text-[#c4b5fd]", className)}
      {...props}
    />
  );
}

export type AvatarStackProps = HTMLAttributes<HTMLDivElement> & {
  initials: string[];
  max?: number;
};

export function AvatarStack({ className, initials, max = 4, ...props }: AvatarStackProps) {
  const shown = initials.slice(0, max);
  const extra = initials.length - shown.length;
  return (
    <div className={cn("flex items-center", className)} {...props}>
      {shown.map((label, i) => (
        <Avatar key={`${label}-${i}`} className={cn(i > 0 && "-ml-2")} style={{ zIndex: shown.length - i }}>
          <AvatarFallback>{label}</AvatarFallback>
        </Avatar>
      ))}
      {extra > 0 ? (
        <span className="ml-1.5 text-xs font-medium text-faint" aria-label={`${extra} a mais`}>
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
