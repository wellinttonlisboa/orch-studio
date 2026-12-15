import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { useProfile } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import type { SettingsSection } from "./SettingsDialog.tsx";
import { SettingsProfileSection } from "./SettingsProfileSection.tsx";
import { SettingsInterfaceSection } from "./SettingsInterfaceSection.tsx";
import { SettingsModelsSection } from "./SettingsModelsSection.tsx";
import { SettingsFlowSection } from "./SettingsFlowSection.tsx";
import { SettingsDevicesSection } from "./SettingsDevicesSection.tsx";
import { SettingsNotificationsSection } from "./SettingsNotificationsSection.tsx";

export function SettingsSectionBody({
  section,
  pid,
  loadingPreview,
  saveError,
  setSaveError,
  saved,
  setSaved,
  saving,
  setSaving,
  validationPreview,
}: {
  section: SettingsSection;
  pid: string | null;
  loadingPreview?: boolean;
  saveError: string;
  setSaveError: (v: string) => void;
  saved: boolean;
  setSaved: (v: boolean) => void;
  saving: boolean;
  setSaving: (v: boolean) => void;
  validationPreview?: boolean;
}) {
  const profile = useProfile();
  const loading = loadingPreview || (!profile && section === "profile");

  if (loading) {
    return (
      <>
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-[76px] rounded-[14px]" />
        <Skeleton className="h-[76px] rounded-[14px]" />
        <Skeleton className="h-[76px] rounded-[14px]" />
      </>
    );
  }

  return (
    <>
      {section === "profile" && (
        <SettingsProfileSection
          onSaveError={setSaveError}
          onSaved={() => {
            setSaved(true);
            setSaveError("");
          }}
          saving={saving}
          setSaving={setSaving}
          forceInvalidEmail={validationPreview}
        />
      )}
      {section === "ui" && <SettingsInterfaceSection />}
      {section === "devices" && <SettingsDevicesSection />}
      {section === "notifications" && <SettingsNotificationsSection />}
      {section === "models" && <SettingsModelsSection pid={pid} />}
      {section === "flow" && <SettingsFlowSection />}

      {section === "profile" && saveError && (
        <Banner
          tone="bad"
          icon="alert"
          actions={
            <Button variant="primary" size={36} icon="refresh" onClick={() => setSaveError("")}>
              {t("ui.try.again")}
            </Button>
          }
        >
          {saveError}
        </Banner>
      )}

      {section === "profile" && saved && !saveError && (
        <p className="text-xs text-ok-ink" role="status">
          {t("ui.profile.saved")}
        </p>
      )}
    </>
  );
}
