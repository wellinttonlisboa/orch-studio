import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { SplashMark } from "../../shared/ui/icons/splash-mark.tsx";
import { cn } from "../../shared/lib/cn.ts";
import { SPLASH_STEPS } from "../splash/steps.ts";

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

function usePrefersReducedMotion(): boolean {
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
  const sysReduced = usePrefersReducedMotion();
  const reduced = reducedMotion || sysReduced;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const failed = mode === "error";
  const tokenMode = mode === "token";
  const stepCount = SPLASH_STEPS.length;
  const showProgress = !tokenMode && !failed;
  const pct = Math.round((Math.min(stepIndex, stepCount) / stepCount) * 100);
  const stepTitle = SPLASH_STEPS[Math.min(stepIndex, stepCount - 1)]?.title ?? "Iniciando";
  const label = failed
    ? "Sem resposta do orch serve"
    : stepsDone
      ? "Pronto · abrindo seus projetos"
      : `${stepTitle}…`;

  useEffect(() => {
    setDetailsOpen(false);
  }, [replayKey, mode]);

  useEffect(() => {
    if (failed) {
      document.getElementById("splash-retry")?.focus();
    }
  }, [failed]);

  const detailText =
    errorDetail ??
    "GET /api/session → net::ERR_CONNECTION_REFUSED\ntentativas: 3\n\nNo terminal do projeto, rode:\n  orch serve\ne abra o link que ele mostrar.";

  return (
    <div
      key={`${replayKey}-${mode}-${String(reduced)}`}
      className={cn("splash-screen color-scheme-dark", reduced && "splash-static")}
      role="status"
      aria-live="polite"
      aria-busy={showProgress && !stepsDone}
    >
      <div className="splash-center">
        <div className="splash-brand" aria-label="Orch Studio">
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
              aria-label="Iniciando o Orch Studio"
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
                  <DsIcon name="wifioff" size={18} />
                </span>
              }
              title="Não consegui falar com o orch serve"
              text="O servidor não respondeu em 127.0.0.1:4317. Ele pode ter sido fechado no terminal."
            />
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Button id="splash-retry" variant="primary" size={36} icon="refresh" type="button" onClick={onRetry}>
                Tentar de novo
              </Button>
              <Button
                variant="ghost"
                size={36}
                type="button"
                aria-expanded={detailsOpen}
                aria-controls="splash-det"
                iconRight="chevdown"
                onClick={() => setDetailsOpen((o) => !o)}
                className={cn(detailsOpen && "[&_svg]:rotate-180")}
              >
                Ver detalhes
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
                  <DsIcon name="key" size={18} />
                </span>
              }
              title="Abra o link que o orch serve mostrou no terminal"
              text="Ele traz a chave desta sessão, e só quem abriu o servidor tem esse link. Esta aba não tem a chave."
            />
            <div className="splash-cmd mt-3.5 font-mono">
              <span className="text-faint">$</span> orch serve
              <span className="ml-auto truncate text-faint">http://127.0.0.1:4317/#token=…</span>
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
        <div className="font-semibold text-text">{title}</div>
        <div className="mt-0.5 text-[13px] text-muted">{text}</div>
      </div>
    </div>
  );
}
