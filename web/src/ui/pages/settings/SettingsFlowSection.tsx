import { t } from "../../i18n/index.ts";
import { prefs, usePrefs } from "../../prefs.ts";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { Toggle } from "../../../shared/ui/ds/toggle.tsx";

export function SettingsFlowSection() {
  const { autoContinue, startOnCreate } = usePrefs();

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.agents.flow")}</h3>
        <p className="mt-1 text-[13px] text-muted">
          {t("ui.how.agents.move.through.the.card")}
        </p>
      </div>

      <SettingsRow
        icon="card"
        title={t("ui.start.refinement.when.a.card.is")}
        description={
          startOnCreate
            ? t("ui.on.agents.read.the.request.and")
            : t("ui.off.the.card.stays.on.home")
        }
      >
        <Toggle
          checked={startOnCreate}
          onCheckedChange={prefs.setStartOnCreate}
          label={t("ui.start.refinement.on.create")}
          id="settings-start-on-create"
        />
      </SettingsRow>

      <SettingsRow
        icon="play"
        title={t("ui.keep.the.agents.going.after.approving")}
        description={
          autoContinue
            ? t("ui.on.when.you.approve.a.stage")
            : t("ui.off.the.card.waits.until.you")
        }
      >
        <Toggle
          checked={autoContinue}
          onCheckedChange={prefs.setAutoContinue}
          label={t("ui.continue.after.approve")}
          id="settings-auto-continue"
        />
      </SettingsRow>
    </>
  );
}
