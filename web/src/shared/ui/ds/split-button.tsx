import type { ReactNode } from "react";
import { cn } from "../../lib/cn.ts";
import { Button } from "./button.tsx";
import { IconButton } from "./icon-button.tsx";
import { MenuContent, MenuRoot, MenuTrigger } from "./menu.tsx";
import type { DsIconName } from "../icons/index.ts";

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
      <div className={cn("inline-flex items-stretch", block && "w-full")}>
        <Button
          type={submit ? "submit" : "button"}
          variant="primary"
          size={36}
          icon={icon}
          disabled={disabled}
          onClick={onClick}
          title={hint}
          className={cn("!rounded-r-none", block && "min-w-0 flex-1 justify-center")}
        >
          {label}
        </Button>
        <MenuTrigger asChild>
          <IconButton
            icon="chevdown"
            label={menuLabel}
            size={36}
            disabled={disabled}
            className="!rounded-l-none border-l border-white/15"
          />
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
