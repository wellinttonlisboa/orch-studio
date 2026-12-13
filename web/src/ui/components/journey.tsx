// The steps of a card, one component wherever they show: the card's header and the review. Done steps are
// checked, the current one rings in the tone of the card (red when blocked, amber when it waits for you), and a
// step opens when the card reached it or its document already exists.
import { t } from "../i18n/index.ts";
import type { ReactNode } from "react";
import {
  journey,
  PHASE_SCREEN,
  STEP_LABEL,
  stepOfPhase,
  stepReachable,
  type CardDetail,
  type PhaseKey,
} from "../../domain/card.ts";
import { Icon } from "../icons.tsx";
import { href, Link } from "../router/index.ts";

export function Journey({
  pid,
  card,
  step,
  meta,
}: {
  pid: string;
  card: CardDetail;
  step: PhaseKey | null;
  meta?: ReactNode;
}) {
  const steps = journey(card.phases);
  const visible = steps.filter((s) => s.state !== "skipped"); // a bug has no analysis or test plan: not shown
  const skipped = steps.filter((s) => s.state === "skipped");
  const here = step ? stepOfPhase(step) : null;
  return (
    <nav className={`journey tone-${card.situation}`} aria-label={t("ui.card.steps")}>
      <ol>
        {visible.map((s, i) => {
          const on = s.key === here;
          const label = t(STEP_LABEL[s.key]);
          const reachable = s.phases.some((p) => stepReachable(card, p));
          const mark = (
            <span className="journey-mark" aria-hidden="true">
              {s.state === "done" ? (
                <Icon name="check" size={11} stroke={3} />
              ) : s.state === "current" ? (
                <span className="journey-core" />
              ) : (
                i + 1
              )}
            </span>
          );
          const state =
            s.state === "done"
              ? t("ui.done.3")
              : s.state === "current"
                ? t("ui.current.step")
                : reachable
                  ? t("ui.draft.written")
                  : t("ui.not.started.yet");
          return (
            <li key={s.key} className={`journey-step ${s.state} ${on ? "on" : ""}`}>
              {i > 0 && (
                <span className={`journey-line ${visible[i - 1]!.state === "done" ? "done" : ""}`} aria-hidden="true" />
              )}
              {reachable ? (
                <Link
                  to={href.card(pid, card.id, PHASE_SCREEN[s.target], s.target)}
                  aria-current={on ? "step" : undefined}
                  className="journey-pill"
                  data-hint={label}
                  data-hint-sub={state}
                >
                  {mark}
                  <span className="journey-label">{label}</span>
                </Link>
              ) : (
                <span
                  className="journey-pill"
                  aria-disabled="true"
                  data-hint={label}
                  data-hint-sub={t("ui.the.card.hasn.t.reached.this")}
                >
                  {mark}
                  <span className="journey-label">{label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {skipped.length > 0 && (
        <span className="journey-skipped" data-hint={skipped.map((s) => t(STEP_LABEL[s.key])).join(", ")}>
          {t("ui.step.doesn.t.apply.to.a", { n: skipped.length, type: card.type })}
        </span>
      )}
      {meta}
    </nav>
  );
}
