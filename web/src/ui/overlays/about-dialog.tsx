import { t as tr } from "../i18n/index.ts";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { UpdateAboutPanel } from "./update-about.tsx";

/** Full dialog (status bar / shortcuts); the rail icon uses `UpdateRailPopover`. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title={tr("overlay.update.title")}
      subtitle={tr("overlay.update.dialogSubtitle")}
      icon={<DsIcon name="update" size={18} />}
      onClose={onClose}
    >
      <UpdateAboutPanel onInstall={onClose} />
    </Dialog>
  );
}
