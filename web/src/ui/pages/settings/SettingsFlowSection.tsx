import { t as tr } from "../../i18n/index.ts";
import { prefs, usePrefs } from "../../prefs.ts";
import { SettingsRow } from "../../../shared/ui/ds/settings-row.tsx";
import { Toggle } from "../../../shared/ui/ds/toggle.tsx";

export function SettingsFlowSection() {
  const { autoContinue, startOnCreate } = usePrefs();

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{tr("Fluxo dos agentes")}</h3>
        <p className="mt-1 text-[13px] text-muted">
          {tr("Como os agentes andam pelo card. Nenhuma das duas aprova nada por você.")}
        </p>
      </div>

      <SettingsRow
        icon="card"
        title={tr("Começar o refinamento ao criar um card")}
        description={
          startOnCreate
            ? tr("Ligado: os agentes leem o pedido e escrevem a spec assim que o card nasce.")
            : tr("Desligado: o card fica no Início, esperando você começar.")
        }
      >
        <Toggle
          checked={startOnCreate}
          onCheckedChange={prefs.setStartOnCreate}
          label={tr("Começar o refinamento ao criar")}
          id="settings-start-on-create"
        />
      </SettingsRow>

      <SettingsRow
        icon="play"
        title={tr("Seguir com os agentes depois de aprovar")}
        description={
          autoContinue
            ? tr("Ligado: ao aprovar uma etapa, os agentes começam a próxima sozinhos.")
            : tr("Desligado: o card espera você clicar em Continuar com os agentes.")
        }
      >
        <Toggle
          checked={autoContinue}
          onCheckedChange={prefs.setAutoContinue}
          label={tr("Seguir depois de aprovar")}
          id="settings-auto-continue"
        />
      </SettingsRow>
    </>
  );
}
