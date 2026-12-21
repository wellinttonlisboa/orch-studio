import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { SplashMark } from "../../shared/ui/icons/splash-mark.tsx";
import { SplashRing } from "../../shared/ui/icons/splash-ring.tsx";
import { cn } from "../../shared/lib/cn.ts";
import { t, type I18nKey } from "../i18n/index.ts";
import { RING_DESKTOP, RING_TOUCH, ringPercent } from "../splash/ring.ts";
import { isOrchDesktopShell, notifyDesktopHandoff } from "../splash/desktop-handoff.ts";
import { SPLASH_REVEAL_DELAY_MS, SPLASH_SLOW_AFTER_MS, SPLASH_STEPS } from "../splash/steps.ts";
import { useViewportTier } from "../shell/viewport.ts";

function loc(keyOrText: string): string {
  return keyOrText.startsWith("ui.") || keyOrText.startsWith("overlay.") ? t(keyOrText as I18nKey) : keyOrText;
}

/** A step title without its trailing ellipsis, for use inside a sentence. */
function plainTitle(keyOrText: string): string {
  return loc(keyOrText).replace(/…$/, "");
}

export type SplashScreenMode = "booting" | "token" | "error";

export type SplashScreenProps = {
  mode: SplashScreenMode;
  /** The step being run (booting) or the step that failed (error). */
  stepIndex: number;
  version: string;
  reducedMotion: boolean;
  replayKey: number;
  errorDetail?: string;
  onRetry?: () => void;
  /** How long a booting splash stays invisible, so a fast boot never flashes it. */
  revealDelayMs?: number;
  /** How long one step may take before the status line says it is slow. */
  slowAfterMs?: number;
};

export function usePrefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
}

export function SplashScreen({
  mode,
  stepIndex,
  version,
  reducedMotion,
  replayKey,
  errorDetail,
  onRetry,
  revealDelayMs = SPLASH_REVEAL_DELAY_MS,
  slowAfterMs = SPLASH_SLOW_AFTER_MS,
}: SplashScreenProps) {
  const tier = useViewportTier();
  const touch = tier !== "desktop";
  const actionClass = touch ? "mobile-touch min-h-11 w-full sm:w-auto flex-1 sm:flex-initial" : undefined;
  const sysReduced = usePrefersReducedMotion();
  const reduced = reducedMotion || sysReduced;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const failed = mode === "error";
  const tokenMode = mode === "token";
  const booting = mode === "booting";
  const stepCount = SPLASH_STEPS.length;
  const step = Math.max(0, Math.min(stepIndex, stepCount - 1));
  const stepTitle = SPLASH_STEPS[step]?.title ?? "ui.starting";
  const pct = tokenMode ? 0 : ringPercent(stepIndex, failed);
  const ringSize = touch ? RING_TOUCH : RING_DESKTOP;

  const revealLatch = useRef(revealDelayMs <= 0);
  const [revealed, setRevealed] = useState(!booting || revealDelayMs <= 0);

  useEffect(() => {
    revealLatch.current = revealDelayMs <= 0;
    setRevealed(!booting || revealDelayMs <= 0);
  }, [replayKey]);

  useEffect(() => {
    if (!booting) {
      setRevealed(true);
      return;
    }
    if (revealLatch.current) {
      setRevealed(true);
      return;
    }
    if (revealDelayMs <= 0) {
      revealLatch.current = true;
      setRevealed(true);
      return;
    }
    setRevealed(false);
    const id = setTimeout(() => {
      revealLatch.current = true;
      setRevealed(true);
    }, revealDelayMs);
    return () => clearTimeout(id);
  }, [booting, revealDelayMs, replayKey]);

  useEffect(() => {
    if (!booting || !revealed) return;
    const desktop = isOrchDesktopShell();
    // Fade the native overlay only once the web splash matches server startup (step ≥ 1).
    if (!desktop || stepIndex >= 1) notifyDesktopHandoff("splash-visible");
  }, [booting, revealed, stepIndex]);

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!booting) return;
    const id = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(id);
  }, [booting, stepIndex, slowAfterMs, replayKey]);

  useEffect(() => {
    setDetailsOpen(false);
  }, [replayKey, mode]);

  useEffect(() => {
    if (failed && revealed) {
      document.getElementById("splash-retry")?.focus();
    }
  }, [failed, revealed]);

  const statusLabel = slow ? t("ui.splash.slow") : `${plainTitle(stepTitle)}…`;
  const detailText = errorDetail ?? t("ui.splash.connection.refused.detail");
  const failedText = `${t("ui.splash.failed.at.step", { step: plainTitle(stepTitle) })} ${t("ui.orch.serve.no.response.on.port")}`;

  return (
    <div
      key={`${replayKey}-${mode}-${String(reduced)}`}
      className={cn("splash-screen color-scheme-dark", touch && "splash-screen-touch", reduced && "splash-static")}
      data-testid={touch ? "splash-mobile" : undefined}
      role="status"
      aria-live="polite"
      aria-busy={booting}
    >
      {revealed && (
        <>
          <div className="splash-center">
            <div className="splash-brand" aria-label={t("ui.orch.studio")}>
              <SplashRing
                size={ringSize}
                pct={pct}
                failed={failed}
                glow={booting}
                aria={
                  booting
                    ? {
                        role: "progressbar",
                        "aria-label": t("ui.splash.starting.orch.studio"),
                        "aria-valuenow": pct,
                        "aria-valuemin": 0,
                        "aria-valuemax": 100,
                        "aria-valuetext": t("ui.splash.progress.aria", { done: step + 1, total: stepCount }),
                      }
                    : undefined
                }
              >
                <SplashMark size={ringSize.mark} animated={!reduced} key={replayKey} />
              </SplashRing>
              <p className="splash-word">
                <img className="splash-orch" src="/orch-logo.png" alt="" />
                <img className="splash-studio" src="/orch-logo.png" alt="" />
              </p>
            </div>
            {booting && (
              <div className="splash-prog">
                <p className="splash-status">{statusLabel}</p>
                <div className="splash-dots" aria-hidden="true">
                  {SPLASH_STEPS.map((s, i) => (
                    <span
                      key={s.key}
                      className="splash-dot"
                      data-state={i < stepIndex ? "done" : i === stepIndex ? "active" : "todo"}
                    />
                  ))}
                </div>
              </div>
            )}
            {failed && (
              <div className="splash-card splash-card-bad" role="alert">
                <StandardAlert
                  icon={
                    <span className="splash-icon splash-icon-bad">
                      <DsIcon name="wifioff" size={20} />
                    </span>
                  }
                  title={t("ui.could.not.talk.to.orch.serve")}
                  text={failedText}
                />
                <div
                  className={cn("splash-actions mt-3.5 flex flex-wrap gap-2", touch && "splash-actions-touch flex-col")}
                >
                  <Button
                    id="splash-retry"
                    variant="primary"
                    size={36}
                    icon="refresh"
                    type="button"
                    onClick={onRetry}
                    className={actionClass}
                  >
                    {t("ui.try.again")}
                  </Button>
                  <Button
                    variant="neutral"
                    size={36}
                    type="button"
                    aria-expanded={detailsOpen}
                    aria-controls="splash-det"
                    iconRight="chevdown"
                    onClick={() => setDetailsOpen((o) => !o)}
                    className={cn(detailsOpen && "[&_svg]:rotate-180", actionClass)}
                  >
                    {t("ui.show.details")}
                  </Button>
                </div>
                {detailsOpen && (
                  <pre id="splash-det" className="splash-pre font-mono">
                    {detailText}
                  </pre>
                )}
              </div>
            )}
            {tokenMode && (
              <div className="splash-card">
                <StandardAlert
                  icon={
                    <span className="splash-icon">
                      <DsIcon name="key" size={20} />
                    </span>
                  }
                  title={t("ui.open.the.link.orch.serve.printed")}
                  text={t("ui.splash.tab.has.no.session.key")}
                />
                <div className={cn("splash-cmd mt-3.5 font-mono", touch && "splash-cmd-touch")}>
                  <span className="splash-cmd-line shrink-0">
                    <span className="text-faint">$</span> orch serve
                  </span>
                  <span className="splash-cmd-url min-w-0 text-faint">http://127.0.0.1:4317/#token=…</span>
                </div>
              </div>
            )}
          </div>
          {version ? (
            <div className="splash-foot font-mono">orch {version}</div>
          ) : (
            <div className="splash-foot font-mono text-transparent" aria-hidden>
              orch
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StandardAlert({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      {icon}
      <div className="min-w-0">
        <div className="font-semibold text-text">{loc(title)}</div>
        <div className="mt-0.5 text-[13px] text-muted">{loc(text)}</div>
      </div>
    </div>
  );
}
