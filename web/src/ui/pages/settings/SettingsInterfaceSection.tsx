import { LANGS, t, type Lang } from "../../i18n/index.ts";
import { CODE_THEMES, prefs, usePrefs, type CodeTheme } from "../../prefs.ts";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { CodeThemePreview } from "./code-theme-preview.tsx";
import { SettingsPairingRow } from "../../pairing/SettingsPairingRow.tsx";

export function SettingsInterfaceSection() {
  const { lang, codeTheme } = usePrefs();

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.interface")}</h3>
        <p className="mt-1 text-[13px] text-muted">{t("ui.apply.to.every.project.in.this.2")}</p>
      </div>

      <SettingsRow icon="globe" title={t("ui.language")} description={t("ui.the.interface.changes.right.away.card")}>
        <SegGroup<Lang>
          label={t("ui.language")}
          value={lang}
          onChange={(v) => prefs.setLang(v)}
          items={LANGS.map((l) => ({ k: l.key, label: t(l.labelKey) }))}
        />
      </SettingsRow>

      <SettingsRow icon="code" title={t("ui.code.theme")} description={t("ui.code.colors.in.files.review.and")}>
        <select
          className="color-scheme-dark h-9 w-[180px] rounded-[10px] border border-line-2 bg-panel px-3 text-[13px] text-text outline-none focus:border-[#4a5688]"
          value={codeTheme}
          onChange={(e) => prefs.setCodeTheme(e.target.value as CodeTheme)}
          aria-label={t("ui.code.theme")}
        >
          {CODE_THEMES.map((th) => (
            <option key={th.key} value={th.key}>
              {th.label}
            </option>
          ))}
        </select>
      </SettingsRow>

      <CodeThemePreview theme={codeTheme} />

      <SettingsPairingRow />
    </>
  );
}
