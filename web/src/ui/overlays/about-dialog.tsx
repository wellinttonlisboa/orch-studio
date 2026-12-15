import { t } from "../i18n/index.ts";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { UpdateAboutActions, UpdateAboutBody, useUpdateAbout } from "./update-about.tsx";

/** Full dialog (status bar); the rail icon uses `UpdateRailPopover`. Same body and actions, different frame. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  const about = useUpdateAbout();
  return (
    <Dialog
      drawer
      title={t("overlay.update.title")}
      subtitle={t("overlay.update.dialogSubtitle")}
      icon={<DsIcon name="update" size={20} />}
      onClose={onClose}
      footer={<UpdateAboutActions about={about} onInstall={onClose} />}
      footerClassName="justify-end"
    >
      <UpdateAboutBody about={about} />
    </Dialog>
  );
}
