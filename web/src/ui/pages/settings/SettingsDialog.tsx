import { useEffect, useState } from "react";
import { t as tr } from "../../i18n/index.ts";
import { useProfile, useSessionVersion } from "../../context.tsx";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { SettingsAvatar } from "./settings-avatar.tsx";
import { SettingsProfileSection } from "./SettingsProfileSection.tsx";
import { SettingsInterfaceSection } from "./SettingsInterfaceSection.tsx";
import { SettingsModelsSection } from "./SettingsModelsSection.tsx";
import { SettingsFlowSection } from "./SettingsFlowSection.tsx";

export type SettingsSection = "profile" | "ui" | "models" | "flow";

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
  const nav: { key: SettingsSection; icon: DsIconName; label: string }[] = [
    { key: "profile", icon: "user", label: tr("Perfil") },
    { key: "ui", icon: "palette", label: tr("Interface") },
    { key: "models", icon: "sparkle", label: tr("Modelos") },
    { key: "flow", icon: "play", label: tr("Fluxo dos agentes") },
  ];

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
      className="fixed inset-0 z-[60] flex items-start justify-center bg-[#04060c]/80 px-4 pt-10 pb-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr("Configurações")}
        className="settings-shell grid h-[min(600px,90vh)] w-full max-w-[900px] grid-cols-1 overflow-hidden rounded-[18px] border border-line-2 bg-panel-2 shadow-[0_30px_80px_-10px_#000] md:grid-cols-[230px_minmax(0,1fr)]"
      >
        <nav
          aria-label={tr("Seções")}
          className="settings-nav flex flex-col gap-0.5 border-b border-line bg-rail p-3 md:border-r md:border-b-0"
        >
          <div className="flex items-center gap-2 px-2 pb-3 text-[13px] font-semibold tracking-wide text-faint uppercase">
            <DsIcon name="gear" size={17} />
            {tr("Configurações")}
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
          <div className="settings-nav-me mt-auto flex items-center gap-2.5 border-t border-line px-2 pt-2.5">
            {profile ? (
              <SettingsAvatar profile={profile} size={32} className="border-[1.5px]" />
            ) : (
              <span className="size-8 rounded-full border border-line-2 bg-raised" />
            )}
            <span className="min-w-0">
              <b className="block truncate text-[13px] text-text">{profile?.name ?? "—"}</b>
              <span className="font-mono text-[11.5px] text-faint">orch {version}</span>
            </span>
          </div>
        </nav>

        <div className="flex min-w-0 flex-col">
          <div className="flex justify-end px-3 pt-2.5">
            <IconButton icon="x" label={tr("Fechar")} onClick={onClose} />
          </div>
          <div className="flex flex-1 flex-col gap-3.5 overflow-auto px-6 pb-5">
            {loading ? (
              <>
                <Skeleton className="h-7 w-44" />
                <Skeleton className="h-[76px] rounded-[14px]" />
                <Skeleton className="h-[76px] rounded-[14px]" />
                <Skeleton className="h-[76px] rounded-[14px]" />
              </>
            ) : (
              <>
                {open === "profile" && (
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
                {open === "ui" && <SettingsInterfaceSection />}
                {open === "models" && <SettingsModelsSection pid={pid} />}
                {open === "flow" && <SettingsFlowSection />}
              </>
            )}

            {open === "profile" && saveError && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-xl border border-bad-ink/30 bg-bad-ink/10 px-3 py-2.5 text-[13px] text-text"
              >
                <DsIcon name="alert" size={16} className="text-bad-ink shrink-0" />
                <span className="flex-1">{saveError}</span>
                <Button variant="primary" size={36} icon="refresh" onClick={() => setSaveError("")}>
                  {tr("Tentar de novo")}
                </Button>
              </div>
            )}

            {open === "profile" && saved && !saveError && (
              <p className="text-xs text-ok-ink" role="status">
                {tr("Perfil salvo")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
