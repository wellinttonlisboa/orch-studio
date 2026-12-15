import { useEffect, useState } from "react";
import { t } from "../../i18n/index.ts";
import { useProfile, useSessionVersion } from "../../context.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { SettingsAvatar } from "./settings-avatar.tsx";
import { SETTINGS_SECTIONS } from "./settings-sections.ts";
import { SettingsSectionBody } from "./SettingsSectionBody.tsx";

export type SettingsSection = "profile" | "ui" | "devices" | "notifications" | "models" | "flow";

export function SettingsDialog({
  onClose,
  section = "profile",
  pid = null,
  loadingPreview,
  saveErrorPreview,
  validationPreview,
  savedPreview,
}: {
  onClose: () => void;
  section?: SettingsSection;
  pid?: string | null;
  /** Storybook / capturas: força skeleton no corpo. */
  loadingPreview?: boolean;
  saveErrorPreview?: string;
  validationPreview?: boolean;
  savedPreview?: boolean;
}) {
  const [open, setOpen] = useState<SettingsSection>(section);
  const [saveError, setSaveError] = useState(saveErrorPreview ?? "");
  const [saved, setSaved] = useState(savedPreview ?? false);
  const [saving, setSaving] = useState(false);
  const profile = useProfile();
  const version = useSessionVersion();
  const loading = loadingPreview || (!profile && open === "profile");
  const nav = SETTINGS_SECTIONS.map((n) => ({ key: n.key, icon: n.icon, label: t(n.labelKey) }));

  useEffect(() => setOpen(section), [section]);
  useEffect(() => {
    if (saveErrorPreview !== undefined) setSaveError(saveErrorPreview);
  }, [saveErrorPreview]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-bg/80 px-4 pt-10 pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("ui.settings")}
        className="settings-shell grid h-[min(600px,90vh)] w-full max-w-[900px] grid-cols-1 overflow-hidden rounded-[10px] border border-line bg-panel shadow-[0_30px_80px_-10px_rgb(0_0_0/0.6)] md:grid-cols-[230px_minmax(0,1fr)]"
      >
        <nav
          aria-label={t("ui.sections")}
          className="settings-nav flex flex-col border-b border-line bg-rail md:border-r md:border-b-0"
        >
          <div className="flex flex-col gap-0.5 p-3">
            <div className="flex items-center gap-2 px-2 pb-3 text-[13px] font-semibold tracking-wide text-muted uppercase">
              <DsIcon name="gear" size={20} />
              {t("ui.settings")}
            </div>
            {nav.map((n) => (
              <button
                key={n.key}
                type="button"
                className={`settings-nav-btn ${open === n.key ? "is-on" : ""}`}
                aria-current={open === n.key ? "page" : undefined}
                onClick={() => {
                  setOpen(n.key);
                  setSaveError("");
                  setSaved(false);
                }}
              >
                <DsIcon name={n.icon} size={16} />
                {n.label}
              </button>
            ))}
          </div>
          <div className="settings-nav-me mt-auto flex h-[60px] shrink-0 items-center gap-2.5 border-t border-line px-5">
            {profile ? (
              <SettingsAvatar profile={profile} size={32} />
            ) : (
              <span className="size-8 rounded-full border border-line-2 bg-raised" />
            )}
            <span className="min-w-0">
              <b className="block truncate text-[13px] text-text">{profile?.name ?? "—"}</b>
              <span className="font-mono text-xs text-faint">orch {version}</span>
            </span>
          </div>
        </nav>

        <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          <div className="flex shrink-0 justify-end px-3 pt-2.5">
            <IconButton icon="x" label={t("ui.close")} onClick={onClose} />
          </div>
          <div className="settings-body settings-body--stack flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-6">
            <SettingsSectionBody
              section={open}
              pid={pid}
              loadingPreview={loading}
              saveError={saveError}
              setSaveError={setSaveError}
              saved={saved}
              setSaved={setSaved}
              saving={saving}
              setSaving={setSaving}
              validationPreview={validationPreview}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
