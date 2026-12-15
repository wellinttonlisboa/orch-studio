import { t } from "../i18n/index.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { PopoverContent, PopoverRoot, PopoverTrigger } from "../../shared/ui/ds/popover.tsx";
import { RailTip } from "../components/rail-tip.tsx";
import { countBadgeDotClassName, shellRailBtnClassName } from "../../shared/ui/ds/shell-chrome.tsx";
import { useUpdateCheck } from "../components/update.tsx";
import { UpdateAboutPanel } from "./update-about.tsx";

export function UpdateRailPopover() {
  const [check] = useUpdateCheck();
  return (
    <PopoverRoot>
      <PopoverTrigger asChild>
        <button type="button" className={shellRailBtnClassName()} aria-label={t("overlay.update.railLabel")}>
          <DsIcon name="update" size={20} />
          <RailTip
            label={t("overlay.update.railLabel")}
            sub={check?.available ? t("overlay.update.railSubAvailable") : t("overlay.update.railSubDefault")}
          />
          {check?.available && <span className={countBadgeDotClassName("status")} aria-hidden="true" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        className="w-[368px] gap-0 p-4"
        role="dialog"
        aria-label={t("overlay.update.railLabel")}
      >
        <UpdateAboutPanel />
      </PopoverContent>
    </PopoverRoot>
  );
}
