import { Button } from "../../shared/ui/ds/button.tsx";
import { SettingsRow } from "../../shared/ui/ds/settings-row.tsx";
import { useChromeStore } from "../chrome-store.ts";
import { t } from "../i18n/index.ts";
import { useViewportTier } from "../shell/viewport.ts";

/** Desktop entry for the Mac pairing dialog (full devices list is a later PR). */
export function SettingsPairingRow() {
  const tier = useViewportTier();
  const openPairing = useChromeStore((s) => s.openPairing);

  if (tier === "phone") return null;

  return (
    <SettingsRow
      icon="monitor"
      title={t("ui.pairing.settings.row.title")}
      description={t("ui.pairing.settings.row.description")}
    >
      <Button type="button" variant="neutral" className="shrink-0" onClick={openPairing}>
        {t("ui.pairing.settings.row.action")}
      </Button>
    </SettingsRow>
  );
}
