import { useState } from "react";
import { t } from "../i18n/index.ts";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { CloseButton } from "../../shared/ui/ds/close-button.tsx";
import { PopoverClose, PopoverContent, PopoverRoot, PopoverTrigger } from "../../shared/ui/ds/popover.tsx";
import { RailTip } from "../components/rail-tip.tsx";
import { countBadgeDotClassName, shellRailBtnClassName } from "../../shared/ui/ds/shell-chrome.tsx";
import { useUpdateCheck } from "../components/update.tsx";
import { UpdateAboutActions, UpdateAboutBody, useUpdateAbout } from "./update-about.tsx";

function UpdatePopoverPanel({ onInstall }: { onInstall: () => void }) {
  const about = useUpdateAbout();
  return (
    <>
      <div className="flex items-center gap-2 border-b border-line py-1.5 pr-2 pl-4">
        <DsIcon name="update" size={20} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text">{t("overlay.update.title")}</span>
        <PopoverClose asChild>
          <CloseButton label={t("ui.close")} />
        </PopoverClose>
      </div>
      <div className="p-4">
        <UpdateAboutBody about={about} />
      </div>
      <div className="flex justify-end border-t border-line bg-panel-2 px-4 py-3">
        <UpdateAboutActions about={about} onInstall={onInstall} />
      </div>
    </>
  );
}

export function UpdateRailPopover() {
  const [check] = useUpdateCheck();
  const [open, setOpen] = useState(false);
  return (
    <PopoverRoot open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={shellRailBtnClassName()} aria-label={t("overlay.update.railLabel")}>
          <DsIcon name="update" size={20} />
          <RailTip
            label={t("overlay.update.railLabel")}
            sub={check?.available ? t("overlay.update.railSubAvailable") : t("overlay.update.railSubDefault")}
          />
          {check?.error ? (
            <span className={countBadgeDotClassName("error")} aria-hidden="true" />
          ) : (
            check?.available && <span className={countBadgeDotClassName("status")} aria-hidden="true" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="end"
        className="w-[368px] gap-0 rounded-[10px] p-0"
        role="dialog"
        aria-label={t("overlay.update.railLabel")}
      >
        <UpdatePopoverPanel onInstall={() => setOpen(false)} />
      </PopoverContent>
    </PopoverRoot>
  );
}
