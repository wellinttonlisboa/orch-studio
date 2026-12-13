import { t as tr } from "../../i18n/index.ts";
import {
  journey,
  PHASE_SCREEN,
  STEP_LABEL,
  stepOfPhase,
  stepReachable,
  type CardDetail,
  type PhaseKey,
  type PhaseState,
} from "../../../domain/card.ts";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, Link } from "../../router/index.ts";

function stepTone(card: CardDetail, state: PhaseState): StatusTone {
  if (state === "done") return "ok";
  if (state !== "current") return "neutral";
  if (card.situation === "blocked") return "bad";
  if (card.running || card.situation === "agent") return "agent";
  if (card.situation === "you") return "you";
  return "neutral";
}

function stepSub(card: CardDetail, state: PhaseState, reachable: boolean): string {
  if (state === "done") return tr("concluída");
  if (state === "current") {
    if (card.running || card.situation === "agent") return tr("agente");
    if (card.situation === "you") return tr("espera você");
    if (card.situation === "blocked") return tr("bloqueado");
    return tr("etapa atual");
  }
  return reachable ? tr("rascunho escrito") : tr("a seguir");
}

export function CardJourney({ pid, card, step }: { pid: string; card: CardDetail; step: PhaseKey | null }) {
  const steps = journey(card.phases);
  const visible = steps.filter((s) => s.state !== "skipped");
  const skipped = steps.filter((s) => s.state === "skipped");
  const here = step ? stepOfPhase(step) : null;

  return (
    <nav className="card-journey" aria-label={tr("Etapas do card")}>
      <div
        className="card-journey-grid"
        style={{ gridTemplateColumns: `repeat(${Math.max(visible.length, 1)}, minmax(0, 1fr))` }}
      >
        {visible.map((s) => {
          const on = s.key === here;
          const label = tr(STEP_LABEL[s.key]);
          const reachable = s.phases.some((p) => stepReachable(card, p));
          const tone = stepTone(card, s.state);
          const col = STATUS_TONE[tone].dot;
          const sub = stepSub(card, s.state, reachable);
          const pulse = s.state === "current" && (card.running || card.situation === "agent");
          const body = (
            <>
              <span className="card-journey-strip" style={{ background: col }} />
              <span className="card-journey-title">
                {s.state === "done" ? (
                  <span className="card-journey-check">
                    <DsIcon name="check" size={14} />
                  </span>
                ) : (
                  <span
                    className={`card-journey-dot ${pulse ? "card-journey-dot--pulse" : ""}`}
                    style={{
                      background: s.state === "next" ? "transparent" : col,
                      borderColor: s.state === "next" ? col : "transparent",
                    }}
                  />
                )}
                <span className="card-journey-label">{label}</span>
              </span>
              <span
                className="card-journey-sub"
                style={{
                  color: tone === "you" ? STATUS_TONE.you.ink : tone === "agent" ? STATUS_TONE.agent.ink : undefined,
                }}
              >
                {sub}
              </span>
            </>
          );
          return reachable ? (
            <Link
              key={s.key}
              to={href.card(pid, card.id, PHASE_SCREEN[s.target], s.target)}
              aria-current={on ? "step" : undefined}
              className={`card-journey-step ${on ? "card-journey-step--on" : ""}`}
              data-hint={label}
              data-hint-sub={sub}
            >
              {body}
            </Link>
          ) : (
            <span
              key={s.key}
              className={`card-journey-step card-journey-step--locked ${on ? "card-journey-step--on" : ""}`}
              aria-disabled="true"
              data-hint={label}
              data-hint-sub={tr("O card ainda não chegou nesta etapa")}
            >
              {body}
            </span>
          );
        })}
      </div>
      {skipped.length > 0 && (
        <span className="card-journey-skipped" data-hint={skipped.map((s) => tr(STEP_LABEL[s.key])).join(", ")}>
          {tr("{n} etapa(s) não se aplicam a {type}", { n: skipped.length, type: card.type })}
        </span>
      )}
    </nav>
  );
}
