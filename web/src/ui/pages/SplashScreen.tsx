import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { SplashMark } from "../../shared/ui/icons/splash-mark.tsx";
import { cn } from "../../shared/lib/cn.ts";
import { t, type I18nKey } from "../i18n/index.ts";
import { SPLASH_STEPS } from "../splash/steps.ts";
import { useViewportTier } from "../shell/viewport.ts";

function loc(keyOrText: string): string {
  return keyOrText.startsWith("ui.") || keyOrText.startsWith("overlay.") ? t(keyOrText as I18nKey) : keyOrText;
}

export type SplashScreenMode = "booting" | "token" | "error";

export type SplashScreenProps = {
  mode: SplashScreenMode;
  stepIndex: number;
  stepsDone: boolean;
  version: string;
  reducedMotion: boolean;
  replayKey: number;
  errorDetail?: string;
  onRetry?: () => void;
};

export function usePrefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
}

export function SplashScreen({
  mode,
  stepIndex,
  stepsDone,
  version,
  reducedMotion,
  replayKey,
  errorDetail,
  onRetry,
}: SplashScreenProps) {
  const tier = useViewportTier();
  const touch = tier !== "desktop";
  const actionClass = touch ? "mobile-touch min-h-11 w-full sm:w-auto flex-1 sm:flex-initial" : undefined;
  const sysReduced = usePrefersReducedMotion();
  const reduced = reducedMotion || sysReduced;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const failed = mode === "error";
  const tokenMode = mode === "token";
  const stepCount = SPLASH_STEPS.length;
  const showProgress = !tokenMode && !failed;
  const pct = Math.round((Math.min(stepIndex, stepCount) / stepCount) * 100);
  const stepTitle = SPLASH_STEPS[Math.min(stepIndex, stepCount - 1)]?.title ?? "ui.starting";
  const label = failed
    ? t("ui.splash.no.orch.serve.response")
    : stepsDone
      ? t("ui.splash.ready.opening.projects")
      : `${loc(stepTitle)}…`;

  useEffect(() => {
    setDetailsOpen(false);
  }, [replayKey, mode]);

  useEffect(() => {
    if (failed) {
      document.getElementById("splash-retry")?.focus();
    }
  }, [failed]);

  const detailText = errorDetail ?? t("ui.splash.connection.refused.detail");

  return (
    <div
      key={`${replayKey}-${mode}-${String(reduced)}`}
      className={cn("splash-screen color-scheme-dark", touch && "splash-screen-touch", reduced && "splash-static")}
      data-testid={touch ? "splash-mobile" : undefined}
      role="status"
      aria-live="polite"
      aria-busy={showProgress && !stepsDone}
    >
      <div className="splash-center">
        <div className="splash-brand" aria-label={t("ui.orch.studio")}>
          <SplashMark size={84} animated={!reduced} key={replayKey} />
          <p className="splash-word">
            <img className="splash-orch" src="/orch-logo.png" alt="" />
            <img className="splash-studio" src="/orch-logo.png" alt="" />
          </p>
        </div>
        {showProgress && (
          <div className="splash-prog">
            <div
              className="splash-track"
              role="progressbar"
              aria-label={t("ui.splash.starting.orch.studio")}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="splash-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="splash-line">
              <span>{label}</span>
              <span className="font-mono text-faint">
                {Math.min(stepIndex + (stepsDone ? 0 : 1), stepCount)}/{stepCount}
              </span>
            </div>
          </div>
        )}
        {failed && (
          <div className="splash-card" role="alert">
            <StandardAlert
              icon={
                <span className="splash-icon splash-icon-bad">
                  <DsIcon name="wifioff" size={20} />
                </span>
              }
              title={t("ui.could.not.talk.to.orch.serve")}
              text={t("ui.orch.serve.no.response.on.port")}
            />
            <div className={cn("splash-actions mt-3.5 flex flex-wrap gap-2", touch && "splash-actions-touch flex-col")}>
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
                variant="ghost"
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
