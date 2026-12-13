import { useMemo } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { Panel } from "../../../shared/ui/ds/panel.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { money, t } from "../../i18n/index.ts";

export function CardActivityPanel({ card }: { card: CardDetail }) {
  const workflow = useMemo(() => [...card.workflow.activities].reverse().slice(0, 20), [card.workflow.activities]);
  const timeline = useMemo(
    () =>
      card.timeline
        .filter((e) => e.ts)
        .slice()
        .reverse()
        .slice(0, 24),
    [card.timeline],
  );

  if (!workflow.length && !timeline.length) {
    return <p className="py-10 text-center text-[13px] text-faint">{t("ui.no.runs.yet")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {workflow.length > 0 && (
        <Panel title={t("ui.activities")} icon="history">
          <div className="flex flex-col gap-2">
            {workflow.map((a, i) => (
              <div key={`${a.key}-${i}`} className="flex items-start gap-2 text-[13px]">
                <DsIcon
                  name={a.ok === false ? "alert" : "check"}
                  size={14}
                  className={a.ok === false ? "mt-0.5 shrink-0 text-bad-ink" : "mt-0.5 shrink-0 text-ok-ink"}
                />
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[12.5px] text-text">{a.key}</span>
                  <span className="text-[12px] text-faint">
                    {[a.model, a.cost != null ? money(a.cost) : null, a.ts?.slice(0, 16).replace("T", " ")]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {timeline.length > 0 && (
        <Panel title={t("ui.activity.2")} icon="pulse">
          {timeline.map((e, i) => (
            <div key={i} className="flex gap-2 py-1 text-[12.5px]">
              <span className="w-[92px] shrink-0 font-mono text-[11.5px] text-faint">
                {e.ts?.slice(5, 16).replace("T", " ")}
              </span>
              <span className="min-w-0 flex-1 text-text-2">
                {e.type ? String(e.type) : t("ui.activity")}
                {e.artifact ? ` · ${e.artifact}` : ""}
              </span>
              {e.actor && <span className="shrink-0 text-faint">{e.actor}</span>}
            </div>
          ))}
        </Panel>
      )}
    </div>
  );
}
