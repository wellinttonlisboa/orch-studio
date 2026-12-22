import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { Button } from "./button.tsx";
import { MenuContent, MenuRoot, MenuTrigger } from "./menu.tsx";
import { DsIcon, type DsIconName } from "../icons/index.ts";

/**
 * A primary action with a menu of other ways to do it: the label button and the chevron are one control, both in the
 * primary gradient, joined with a thin divider and the 10px radius only on the outer corners. Disabled, the two halves
 * go flat together (see the Button primitive).
 */
export function SplitButton({
  icon,
  label,
  onClick,
  disabled,
  hint,
  menuLabel,
  menuWidth = 340,
  submit = false,
  block = false,
  children,
}: {
  icon: DsIconName;
  label: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  hint?: string;
  menuLabel: string;
  menuWidth?: number;
  submit?: boolean;
  block?: boolean;
  children: ReactNode;
}) {
  return (
    <MenuRoot>
      <div className={cn("inline-flex items-stretch", block && "w-full")} data-split-button="">
        <Button
          type={submit ? "submit" : "button"}
          variant="primary"
          size={36}
          icon={icon}
          disabled={disabled}
          onClick={onClick}
          title={hint}
          className={cn(
            "h-9 min-h-9 max-lg:mobile-touch max-lg:min-h-11 !rounded-r-none",
            block && "min-w-0 flex-1 justify-center",
          )}
        >
          {label}
        </Button>
        <MenuTrigger asChild>
          <Button
            variant="primary"
            size={36}
            disabled={disabled}
            aria-label={menuLabel}
            className="h-9 min-h-9 w-9 shrink-0 max-lg:mobile-touch max-lg:min-h-11 !rounded-l-none !border-l !border-white/25 !px-0 disabled:!border-line"
          >
            <DsIcon name="chevdown" size={20} />
          </Button>
        </MenuTrigger>
      </div>
      <MenuContent style={{ width: menuWidth }} align="end">
        {children}
      </MenuContent>
    </MenuRoot>
  );
}

export function SplitMenuFooter({ children }: { children: ReactNode }) {
  return <p className="border-t border-line px-2.5 pt-2 text-xs text-faint">{children}</p>;
}

export { MenuItem, MenuLabel, MenuSeparator } from "./menu.tsx";
