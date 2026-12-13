import { t as tr } from "../i18n/index.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "../../shared/ui/ds/popover.tsx";
import { RailTip } from "../components/rail-tip.tsx";
import { useUpdateCheck } from "../components/update.tsx";
import { UpdateAboutPanel } from "./update-about.tsx";

export function UpdateRailPopover() {
  const [check] = useUpdateCheck();
  return (
    <PopoverRoot>
      <PopoverTrigger asChild>
        <button type="button" className="rail-btn" aria-label={tr("overlay.update.railLabel")}>
          <DsIcon name="update" size={21} />
          <RailTip
            label={tr("overlay.update.railLabel")}
            sub={check?.available ? tr("overlay.update.railSubAvailable") : tr("overlay.update.railSubDefault")}
          />
          {check?.available && <span className="rail-dot" aria-hidden="true" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        className="w-[368px] gap-0 p-4"
        role="dialog"
        aria-label={tr("overlay.update.railLabel")}
      >
        <UpdateAboutPanel />
      </PopoverContent>
    </PopoverRoot>
  );
}
