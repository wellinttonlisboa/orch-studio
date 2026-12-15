import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cn } from "../../lib/cn.ts";
import { DsIcon, type DsIconName } from "../icons/index.ts";
import { Button } from "./button.tsx";
import { MenuContent, menuItemVariants, MenuRoot, MenuTrigger } from "./menu.tsx";

export type ViewMenuItem<K extends string> = { k: K; label: string; icon?: DsIconName };

/**
 * The view or group menu of a list toolbar: one neutral 36px (44px on touch) button that reads "Group: Date" and
 * opens a short radio menu. Use it for how the list is arranged (group, sort, layout), never for filters.
 * `triggerLabel` is the whole visible text of the button, `label` the accessible name of the menu.
 */
export function ViewMenu<K extends string>({
  label,
  triggerLabel,
  icon = "layers",
  value,
  items,
  onChange,
  className,
}: {
  label: string;
  triggerLabel: string;
  icon?: DsIconName;
  value: K;
  items: ViewMenuItem<K>[];
  onChange: (k: K) => void;
  className?: string;
}) {
  return (
    <MenuRoot>
      <MenuTrigger asChild>
        <Button
          variant="neutral"
          size={36}
          icon={icon}
          iconRight="chevdown"
          className={cn("max-md:min-h-11 max-md:min-w-11", className)}
        >
          {triggerLabel}
        </Button>
      </MenuTrigger>
      <MenuContent align="end" aria-label={label}>
        <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as K)}>
          {items.map((it) => (
            <DropdownMenu.RadioItem
              key={it.k}
              value={it.k}
              className={cn(menuItemVariants({ size: "md" }), "justify-between data-[state=checked]:text-text")}
            >
              <span className="flex items-center gap-2">
                {it.icon ? <DsIcon name={it.icon} size={16} className="text-muted" /> : null}
                {it.label}
              </span>
              <DropdownMenu.ItemIndicator>
                <DsIcon name="check" size={16} />
              </DropdownMenu.ItemIndicator>
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </MenuContent>
    </MenuRoot>
  );
}
