import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { t } from "../../i18n/index.ts";

/** Phone: browsing diffs and git history only — commit/push stay on desktop. */
export function ReviewMobileReadOnlyBanner() {
  return (
    <div
      className="flex gap-3 rounded-xl border border-line border-l-[3px] border-l-faint bg-panel px-3.5 py-3"
      role="status"
      data-testid="review-mobile-readonly-banner"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line-2 bg-raised text-muted">
        <DsIcon name="monitor" size={20} />
      </span>
      <div className="min-w-0">
        <div className="text-[13.5px] font-semibold text-text">{t("ui.files.mobile.commit_on_desktop.title")}</div>
        <div className="mt-0.5 text-[12.5px] leading-snug text-muted">
          {t("ui.files.mobile.commit_on_desktop.text")}
        </div>
      </div>
    </div>
  );
}
