import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { DsIcon } from "../icons/index.ts";
import { cn } from "../../lib/cn.ts";
import { Button } from "./button.tsx";
import { MenuContent, MenuRoot, MenuTrigger, menuItemVariants } from "./menu.tsx";

export type SortOption<K extends string> = { k: K; label: string };

/** The sort of a list as a menu button at the right of its toolbar: "Sort: Newest". */
export function SortMenu<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** Trigger text, with the current option in it. */
  label: string;
  value: K;
  options: SortOption<K>[];
  onChange: (k: K) => void;
}) {
  return (
    <MenuRoot>
      <MenuTrigger asChild>
        <Button variant="neutral" icon="list" iconRight="chevdown">
          {label}
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as K)}>
          {options.map((o) => (
            <DropdownMenu.RadioItem key={o.k} value={o.k} className={cn(menuItemVariants({ size: "md" }))}>
              <DsIcon name="check" size={16} className={o.k === value ? "text-text" : "invisible"} />
              {o.label}
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </MenuContent>
    </MenuRoot>
  );
}
