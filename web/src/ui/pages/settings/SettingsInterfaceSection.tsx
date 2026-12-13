import { LANGS, t as tr, type Lang } from "../../i18n/index.ts";
import { CODE_THEMES, prefs, usePrefs, type CodeTheme } from "../../prefs.ts";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { CodeThemePreview } from "./code-theme-preview.tsx";

export function SettingsInterfaceSection() {
  const { lang, codeTheme } = usePrefs();

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{tr("Interface")}</h3>
        <p className="mt-1 text-[13px] text-muted">
          {tr("Valem para todos os projetos, neste navegador ou no Orch Studio.")}
        </p>
      </div>

      <SettingsRow
        icon="globe"
        title={tr("Idioma")}
        description={tr("A interface muda na hora. Os documentos dos cards continuam no idioma do projeto.")}
      >
        <SegGroup<Lang>
          label={tr("Idioma")}
          value={lang}
          onChange={(v) => prefs.setLang(v)}
          items={LANGS.map((l) => ({ k: l.key, label: l.label }))}
        />
      </SettingsRow>

      <SettingsRow
        icon="code"
        title={tr("Tema do código")}
        description={tr("Cores do código em Arquivos, Revisão e nos blocos dos documentos.")}
      >
        <select
          className="color-scheme-dark h-9 w-[180px] rounded-[10px] border border-line-2 bg-panel px-3 text-[13px] text-text outline-none focus:border-[#4a5688]"
          value={codeTheme}
          onChange={(e) => prefs.setCodeTheme(e.target.value as CodeTheme)}
          aria-label={tr("Tema do código")}
        >
          {CODE_THEMES.map((th) => (
            <option key={th.key} value={th.key}>
              {th.label}
            </option>
          ))}
        </select>
      </SettingsRow>

      <CodeThemePreview theme={codeTheme} />
    </>
  );
}
