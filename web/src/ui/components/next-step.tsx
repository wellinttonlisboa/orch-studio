// "Next step" at the top of a card's screen: what happens now and the one action that moves the card. It is the
// only place for that action on the screen: when the card is ready and the step offers nothing else, it is
// "Continue with the agents" (the action bar below then stays out of the way).
import { t } from "../i18n/index.ts";
import type { ReactNode } from "react";
import type { CardDetail } from "../../domain/card.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { actionButtonClassName } from "../../shared/ui/ds/action-button.tsx";
import { nextStepClassName, nextStepIconClassName } from "../../shared/ui/ds/refine-flow.tsx";
import { DsIcon, type DsIconName } from "../../shared/ui/icons/index.ts";

export interface Next {
  icon: DsIconName;
  tone: string;
  title: string;
  text: string;
  action?: ReactNode;
}

export function NextStep({ pid, card, next }: { pid: string; card: CardDetail; next: Next }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const action =
    next.action ??
    (card.situation === "ready" && !card.running ? (
      <button
        className={actionButtonClassName({ variant: "primary" })}
        disabled={busy === "run"}
        onClick={() => studio.run(pid, card.id)}
      >
        <DsIcon name="play" size={16} />
        {t("ui.continue.with.agents")}
      </button>
    ) : null);
  return (
    <section className={nextStepClassName(next.tone)}>
      <span className={nextStepIconClassName(next.tone)}>
        <DsIcon name={next.icon} size={16} className={next.icon === "spinner" ? "animate-spin" : undefined} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="text-[12.5px] text-faint">{t("ui.next.step")}</span>
        <h2 style={{ fontSize: 17 }}>{next.title}</h2>
        <span className="text-muted" style={{ fontSize: 13 }}>
          {next.text}
        </span>
      </div>
      {action}
    </section>
  );
}

/** The screens that open with a next step: the action bar leaves the run and the retry to it. */
export const SCREENS_WITH_NEXT_STEP = ["specify", "plan"];
