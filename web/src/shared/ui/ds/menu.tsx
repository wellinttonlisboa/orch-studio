import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

export const menuContentClass =
  "z-[70] flex min-w-[10rem] flex-col gap-0.5 overflow-hidden rounded-2xl border border-line-2 bg-[#161c36] p-2 text-text-2 shadow-[0_18px_48px_-16px_#000000b3] color-scheme-dark";

export const MenuRoot = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;
export const MenuPortal = DropdownMenu.Portal;

export function MenuContent({
  className,
  sideOffset = 8,
  align = "start",
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenu.Content>) {
  return (
    <MenuPortal>
      <DropdownMenu.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(menuContentClass, className)}
        {...props}
      />
    </MenuPortal>
  );
}

export const menuItemVariants = cva(
  "relative flex w-full cursor-default select-none items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 text-left text-[13px] font-medium text-text-2 outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-white/[0.05] data-[highlighted]:text-text",
  {
    variants: {
      size: {
        md: "min-h-9",
        lg: "min-h-12 items-center",
      },
      danger: {
        true: "text-bad-ink data-[highlighted]:text-bad-ink",
        false: "",
      },
    },
    defaultVariants: { size: "md", danger: false },
  },
);

export function MenuItem({
  className,
  size,
  danger,
  inset,
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenu.Item> & VariantProps<typeof menuItemVariants> & { inset?: boolean }) {
  return (
    <DropdownMenu.Item className={cn(menuItemVariants({ size, danger }), inset && "pl-8", className)} {...props} />
  );
}

export function MenuLabel({ className, ...props }: ComponentPropsWithoutRef<typeof DropdownMenu.Label>) {
  return (
    <DropdownMenu.Label
      className={cn("px-2.5 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wide text-faint", className)}
      {...props}
    />
  );
}

export function MenuSeparator({ className, ...props }: ComponentPropsWithoutRef<typeof DropdownMenu.Separator>) {
  return <DropdownMenu.Separator className={cn("my-1 h-px bg-line", className)} {...props} />;
}

export function MenuHint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("px-2.5 py-1 text-[11.5px] leading-snug text-faint", className)}>{children}</p>;
}
