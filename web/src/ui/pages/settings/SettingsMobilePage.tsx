import { useEffect, useState } from "react";
import type { SettingsRouteSection } from "../../router/types.ts";
import { selectedWithChildrenClassName } from "../../../shared/ui/ds/selected.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SettingsAvatar } from "./settings-avatar.tsx";
import { SETTINGS_SECTIONS } from "./settings-sections.ts";
import { SettingsSectionBody } from "./SettingsSectionBody.tsx";
import type { SettingsSection } from "./SettingsDialog.tsx";
import { useProfile, useSessionVersion } from "../../context.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { t } from "../../i18n/index.ts";
import { href, Link, navigate } from "../../router/index.ts";

function sectionFromRoute(section: SettingsRouteSection | null): SettingsSection | null {
  return section;
}

function SettingsNavList({
  active,
  onSelect,
}: {
  active: SettingsSection | null;
  onSelect?: (key: SettingsSection) => void;
}) {
  const profile = useProfile();
  const version = useSessionVersion();

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div>
        <h1 className="m-0 text-[20px] font-bold text-text md:sr-only">{t("ui.settings")}</h1>
        <p className="mt-1 text-[13px] text-muted md:sr-only">{t("ui.apply.to.every.project.in.this.2")}</p>
      </div>

      <section>
        <h2 className="mb-2 text-[12.5px] font-medium text-muted">{t("ui.sections")}</h2>
        <div className="overflow-hidden rounded-[14px] border border-line bg-panel">
          {SETTINGS_SECTIONS.map((n) => {
            const label = t(n.labelKey);
            const className = [
              "settings-mobile-row mobile-touch flex min-h-11 w-full items-center gap-3 border-b border-line px-3 py-2 text-left text-[14.5px] font-semibold last:border-b-0",
              active === n.key ? selectedWithChildrenClassName : "text-text-2",
            ].join(" ");
            const inner = (
              <>
                <DsIcon name={n.icon} size={18} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <DsIcon name="arrow" size={16} className="shrink-0 text-faint" aria-hidden />
              </>
            );
            if (onSelect) {
              return (
                <button key={n.key} type="button" className={className} onClick={() => onSelect(n.key)}>
                  {inner}
                </button>
              );
            }
            return (
              <Link
                key={n.key}
                to={href.settings(n.key)}
                className={className}
                aria-current={active === n.key ? "page" : undefined}
              >
                {inner}
              </Link>
            );
          })}
        </div>
      </section>

      <div className="settings-mobile-me flex items-center gap-2.5 rounded-[14px] border border-line bg-panel px-3 py-3">
        {profile ? (
          <SettingsAvatar profile={profile} size={36} className="border-[1.5px]" />
        ) : (
          <span className="size-9 rounded-full border border-line-2 bg-raised" />
        )}
        <span className="min-w-0">
          <b className="block truncate text-[13px] text-text">{profile?.name ?? "—"}</b>
          <span className="font-mono text-xs text-faint">orch {version}</span>
        </span>
      </div>
    </div>
  );
}

/** lg:hidden — phone list / section routes; tablet two-pane. */
export function SettingsMobilePage({ section, pid }: { section: SettingsRouteSection | null; pid: string | null }) {
  const tier = useViewportTier();
  const active = sectionFromRoute(section);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSaveError("");
    setSaved(false);
  }, [active]);

  if (tier === "tablet") {
    const paneSection: SettingsSection = active ?? "ui";
    return (
      <div
        className="settings-mobile settings-mobile--tablet flex min-h-0 flex-1 gap-4 px-4 pb-8 pt-3 lg:hidden"
        data-testid="settings-mobile"
      >
        <aside className="settings-mobile-tablet-nav w-[min(100%,240px)] shrink-0 overflow-auto">
          <SettingsNavList active={paneSection} onSelect={(key) => navigate(href.settings(key))} />
        </aside>
        <div className="settings-mobile-tablet-detail min-w-0 flex-1 overflow-auto">
          <div className="flex flex-col gap-3.5 pb-6">
            <SettingsSectionBody
              section={paneSection}
              pid={pid}
              saveError={saveError}
              setSaveError={setSaveError}
              saved={saved}
              setSaved={setSaved}
              saving={saving}
              setSaving={setSaving}
            />
          </div>
        </div>
      </div>
    );
  }

  if (active) {
    return (
      <div
        className="settings-mobile flex flex-col gap-3.5 px-4 pb-8 pt-3 lg:hidden"
        data-testid="settings-mobile-section"
      >
        <SettingsSectionBody
          section={active}
          pid={pid}
          saveError={saveError}
          setSaveError={setSaveError}
          saved={saved}
          setSaved={setSaved}
          saving={saving}
          setSaving={setSaving}
        />
      </div>
    );
  }

  return (
    <div className="settings-mobile flex flex-col px-4 pb-8 pt-3 lg:hidden" data-testid="settings-mobile">
      <SettingsNavList active={null} />
    </div>
  );
}
