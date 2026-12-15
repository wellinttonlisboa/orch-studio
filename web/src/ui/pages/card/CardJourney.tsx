import { useState } from "react";
import { cn } from "../../../shared/lib/cn.ts";
import { t } from "../../i18n/index.ts";
import {
  journey,
  PHASE_SCREEN,
  STEP_KEYS,
  STEP_LABEL,
  stepOfPhase,
  stepReachable,
  type CardDetail,
  type JourneyStep,
  type PhaseKey,
  type PhaseState,
  type StepKey,
} from "../../../domain/card.ts";
import { IconButton } from "../../../shared/ui/ds/icon-button.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, Link } from "../../router/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";

const STEP_TOTAL = STEP_KEYS.length;

function stepTone(card: CardDetail, state: PhaseState): StatusTone {
  if (state === "done") return "ok";
  if (state !== "current") return "neutral";
  if (card.situation === "blocked") return "bad";
  if (card.running || card.situation === "agent") return "agent";
  if (card.situation === "you") return "you";
  return "neutral";
}

function stepSub(card: CardDetail, state: PhaseState, reachable: boolean): string {
  if (state === "done") return t("ui.done.3");
  if (state === "current") {
    if (card.running || card.situation === "agent") return t("ui.agent.2");
    if (card.situation === "you") return t("ui.need.you");
    if (card.situation === "blocked") return t("ui.blocked.2");
    return t("ui.current.step");
  }
  return reachable ? t("ui.draft.written") : t("ui.up.next");
}

function stepReachableJourney(card: CardDetail, s: JourneyStep): boolean {
  return s.phases.some((p) => stepReachable(card, p));
}

function stepAriaState(s: JourneyStep, reachable: boolean): string {
  if (s.state === "done") return t("ui.done.3");
  if (s.state === "current") return t("ui.current.step");
  return reachable ? t("ui.draft.written") : t("ui.up.next");
}

function viewedStepKey(step: PhaseKey | null, visible: JourneyStep[]): StepKey {
  if (step) return stepOfPhase(step);
  const cur = visible.find((s) => s.state === "current");
  return cur?.key ?? visible[0]?.key ?? "specify";
}

function stepNumber(key: StepKey): number {
  return STEP_KEYS.indexOf(key) + 1;
}

function adjacentStep(visible: JourneyStep[], key: StepKey, dir: -1 | 1): JourneyStep | null {
  const i = visible.findIndex((s) => s.key === key);
  const j = i + dir;
  if (j < 0 || j >= visible.length) return null;
  return visible[j] ?? null;
}

function stateInk(card: CardDetail, s: JourneyStep): string | undefined {
  const tone = stepTone(card, s.state);
  if (s.state === "done") return STATUS_TONE.ok.ink;
  if (s.state === "current") {
    if (tone === "you") return STATUS_TONE.you.ink;
    if (tone === "agent") return STATUS_TONE.agent.ink;
    if (tone === "bad") return STATUS_TONE.bad.ink;
    return undefined;
  }
  return undefined;
}

function StepNavControl({
  pid,
  card,
  target,
  icon,
  label,
}: {
  pid: string;
  card: CardDetail;
  target: JourneyStep | null;
  icon: "chevleft" | "chev";
  label: string;
}) {
  const disabled = !target || !stepReachableJourney(card, target);
  if (disabled || !target) {
    return (
      <IconButton type="button" icon={icon} label={label} disabled className="card-journey-nav-btn mobile-touch" />
    );
  }
  const to = href.card(pid, card.id, PHASE_SCREEN[target.target], target.target);
  return (
    <Link to={to} className="card-journey-nav-btn mobile-touch" aria-label={label}>
      <DsIcon name={icon} size={20} />
    </Link>
  );
}

function JourneySegment({
  pid,
  card,
  s,
  viewed,
  progress,
  showLabel,
  allowNavigate,
}: {
  pid: string;
  card: CardDetail;
  s: JourneyStep;
  viewed: boolean;
  progress: boolean;
  showLabel: boolean;
  allowNavigate: boolean;
}) {
  const label = t(STEP_LABEL[s.key]);
  const reachable = stepReachableJourney(card, s);
  const aria = t("ui.card.step.aria", {
    n: stepNumber(s.key),
    name: label,
    state: stepAriaState(s, reachable),
  });
  const barClass = cn(
    "card-journey-seg-bar",
    s.state === "done" && "card-journey-seg-bar--done",
    progress && "card-journey-seg-bar--current",
    s.state === "next" && "card-journey-seg-bar--next",
    viewed && !progress && "card-journey-seg-bar--viewed",
  );
  const body = (
    <>
      <span className={barClass} />
      {showLabel && (
        <span
          className={cn(
            "card-journey-seg-label",
            viewed && "card-journey-seg-label--viewed",
            s.state === "done" && "card-journey-seg-label--done",
          )}
        >
          {label}
        </span>
      )}
    </>
  );

  const className = cn("card-journey-seg", !reachable && "card-journey-seg--locked");
  const decor = (
    <span
      className={className}
      aria-disabled={!reachable ? true : undefined}
      aria-label={aria}
      aria-current={progress ? "step" : undefined}
    >
      {body}
    </span>
  );

  if (!allowNavigate || !reachable) return decor;

  return (
    <Link
      to={href.card(pid, card.id, PHASE_SCREEN[s.target], s.target)}
      className="card-journey-seg"
      aria-current={progress ? "step" : undefined}
      aria-label={aria}
    >
      {body}
    </Link>
  );
}

function PhoneStepList({
  pid,
  card,
  visible,
  viewedKey,
  progressKey,
}: {
  pid: string;
  card: CardDetail;
  visible: JourneyStep[];
  viewedKey: StepKey;
  progressKey: StepKey | null;
}) {
  return (
    <div className="card-journey-list" role="list">
      {visible.map((s) => {
        const on = s.key === viewedKey;
        const progress = s.key === progressKey;
        const reachable = stepReachableJourney(card, s);
        const label = t(STEP_LABEL[s.key]);
        const sub = on ? stepSub(card, s.state, reachable) : null;
        const row = (
          <>
            <span className="card-journey-list-marker" aria-hidden="true">
              {s.state === "done" ? (
                <DsIcon name="check" size={16} />
              ) : progress ? (
                <span className="card-journey-list-dot card-journey-list-dot--current" />
              ) : (
                <span className="card-journey-list-dot" />
              )}
            </span>
            <span className="card-journey-list-text">
              <span className="card-journey-list-name">{label}</span>
              {sub && <span className="card-journey-list-sub">{sub}</span>}
            </span>
          </>
        );
        const className = cn("card-journey-list-item", on && "card-journey-list-item--on");
        if (!reachable) {
          return (
            <span
              key={s.key}
              role="listitem"
              className={cn(className, "card-journey-list-item--locked")}
              aria-disabled="true"
            >
              {row}
            </span>
          );
        }
        return (
          <Link
            key={s.key}
            role="listitem"
            to={href.card(pid, card.id, PHASE_SCREEN[s.target], s.target)}
            className={className}
            aria-current={progress ? "step" : undefined}
          >
            {row}
          </Link>
        );
      })}
    </div>
  );
}

export function CardJourney({ pid, card, step }: { pid: string; card: CardDetail; step: PhaseKey | null }) {
  const tier = useViewportTier();
  const compactLayout = tier !== "desktop";
  const [listOpen, setListOpen] = useState(false);

  const steps = journey(card.phases);
  const visible = steps.filter((s) => s.state !== "skipped");
  const skipped = steps.filter((s) => s.state === "skipped");
  const viewedKey = viewedStepKey(step, visible);
  const viewed = visible.find((s) => s.key === viewedKey) ?? visible[0]!;
  const progressKey = visible.find((s) => s.state === "current")?.key ?? null;
  const viewedN = stepNumber(viewedKey);
  const viewedLabel = t(STEP_LABEL[viewedKey]);
  const viewedReachable = stepReachableJourney(card, viewed);
  const viewedSub = stepSub(card, viewed.state, viewedReachable);
  const viewedInk = stateInk(card, viewed);
  const nextStep = adjacentStep(visible, viewedKey, 1);
  const prevStep = adjacentStep(visible, viewedKey, -1);

  const barCols = { gridTemplateColumns: `repeat(${Math.max(visible.length, 1)}, minmax(0, 1fr))` };

  const bar = (compact: boolean, allowNavigate: boolean) => (
    <div className={cn("card-journey-bar", compact && "card-journey-bar--compact")} style={barCols}>
      {visible.map((s) => (
        <JourneySegment
          key={s.key}
          pid={pid}
          card={card}
          s={s}
          viewed={s.key === viewedKey}
          progress={s.key === progressKey}
          showLabel={!compact}
          allowNavigate={allowNavigate}
        />
      ))}
    </div>
  );

  return (
    <nav className="card-journey" aria-label={t("ui.card.steps")}>
      <div className={cn("card-journey-panel", compactLayout && "card-journey-panel--compact")}>
        <div className="card-journey-head">
          <div className="card-journey-head-main">
            <span className="card-journey-head-count">
              {t("ui.card.step.of.total", { n: viewedN, total: STEP_TOTAL })}
            </span>
            <h2 className="card-journey-head-title">{viewedLabel}</h2>
            <span className="card-journey-head-state" style={viewedInk ? { color: viewedInk } : undefined}>
              {viewedSub}
            </span>
          </div>
          <div className="card-journey-head-nav">
            {nextStep && (
              <span className="card-journey-next-hint hidden lg:inline">
                {t("ui.next.colon", { name: t(STEP_LABEL[nextStep.key]) })}
              </span>
            )}
            <StepNavControl pid={pid} card={card} target={prevStep} icon="chevleft" label={t("ui.previous.step")} />
            <StepNavControl pid={pid} card={card} target={nextStep} icon="chev" label={t("ui.next.step")} />
          </div>
        </div>

        {compactLayout ? (
          <>
            <button
              type="button"
              className="card-journey-bar-toggle mobile-touch"
              aria-expanded={listOpen}
              aria-controls="card-journey-step-list"
              id="card-journey-compact-bar"
              onClick={() => setListOpen((o) => !o)}
            >
              {bar(true, false)}
              <DsIcon
                name="chevdown"
                size={16}
                className={cn("card-journey-bar-chev", listOpen && "card-journey-bar-chev--open")}
              />
            </button>
            {listOpen && (
              <div id="card-journey-step-list">
                <PhoneStepList
                  pid={pid}
                  card={card}
                  visible={visible}
                  viewedKey={viewedKey}
                  progressKey={progressKey}
                />
              </div>
            )}
          </>
        ) : (
          bar(false, true)
        )}
      </div>

      {skipped.length > 0 && (
        <p className="card-journey-skipped" data-hint={skipped.map((s) => t(STEP_LABEL[s.key])).join(", ")}>
          {t("ui.step.doesn.t.apply.to.a", { n: skipped.length, type: card.type })}
        </p>
      )}
    </nav>
  );
}
