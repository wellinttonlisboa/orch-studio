import { useEffect, useState } from "react";
import { Button } from "../shared/ui/ds/button.tsx";
import { IconButton } from "../shared/ui/ds/icon-button.tsx";
import { DsIcon } from "../shared/ui/icons/index.ts";
import { t } from "../ui/i18n/index.ts";
import {
  dismissInstallHint,
  isIosSafari,
  isStandaloneDisplay,
  readInstallDismissed,
  resolveInstallHintMode,
  type BeforeInstallPromptEvent,
  type InstallHintMode,
} from "./install-hint.ts";
import { applyWaitingServiceWorker, registerAppServiceWorker } from "./sw-register.ts";

export function PwaChrome() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [updateReady, setUpdateReady] = useState(false);
  const [installMode, setInstallMode] = useState<InstallHintMode>(null);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    void registerAppServiceWorker({ onWaiting: () => setUpdateReady(true) }).then(setRegistration);
  }, []);

  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  useEffect(() => {
    const mode = resolveInstallHintMode({
      dismissed: readInstallDismissed(),
      standalone: isStandaloneDisplay(),
      deferredPrompt: deferred,
      ios: isIosSafari(),
    });
    setInstallMode(mode);
  }, [deferred]);

  const dismissInstall = () => {
    dismissInstallHint();
    setInstallMode(null);
    setDeferred(null);
  };

  if (!updateReady && !installMode) return null;

  return (
    <div className="pwa-chrome pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[55] flex flex-col gap-2 px-3 lg:bottom-4">
      {updateReady ? (
        <div
          className="pwa-update pointer-events-auto flex items-center gap-2 rounded-2xl border border-line bg-panel-2 px-3 py-2.5 shadow-[0_12px_40px_-12px_#000]"
          role="status"
          data-testid="pwa-update"
        >
          <DsIcon name="refresh" size={18} className="shrink-0 text-agent-ink" aria-hidden />
          <p className="m-0 min-w-0 flex-1 text-[13px] text-text-2">{t("ui.pwa.update.available")}</p>
          <Button
            variant="primary"
            size={36}
            className="mobile-touch shrink-0"
            onClick={() => {
              applyWaitingServiceWorker(registration);
              setUpdateReady(false);
            }}
          >
            {t("ui.pwa.update.reload")}
          </Button>
        </div>
      ) : null}

      {installMode ? (
        <div
          className="pwa-install pointer-events-auto rounded-2xl border border-line bg-panel-2 p-3 shadow-[0_12px_40px_-12px_#000]"
          data-testid="pwa-install"
        >
          <div className="mb-2 flex items-start gap-2">
            <DsIcon name="plus" size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[13.5px] font-semibold text-text">{t("ui.pwa.install.title")}</p>
              <p className="mt-1 mb-0 text-[13px] leading-snug text-text-2">
                {installMode === "android" ? t("ui.pwa.install.android") : t("ui.pwa.install.ios")}
              </p>
            </div>
            <IconButton icon="x" label={t("ui.pwa.install.dismiss")} size={36} onClick={dismissInstall} />
          </div>
          {installMode === "android" ? (
            <Button
              variant="primary"
              size={36}
              className="mobile-touch w-full"
              onClick={() => {
                void deferred?.prompt();
                void deferred?.userChoice.then(() => dismissInstall());
              }}
            >
              {t("ui.pwa.install.action")}
            </Button>
          ) : (
            <Button variant="neutral" size={36} className="mobile-touch w-full" onClick={dismissInstall}>
              {t("ui.pwa.install.got.it")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
