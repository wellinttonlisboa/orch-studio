import { useState } from "react";
import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { OrchMark } from "../../shared/ui/icons/index.ts";
import {
  getConnectionState,
  markConnectionSuccess,
  subscribeConnectionState,
} from "../../infrastructure/connection/connection-store.ts";
import { retryConnectionAfterInvalidKey } from "../../infrastructure/connection/connection-monitor.ts";
import { t, lang } from "../i18n/index.ts";
import { useSyncExternalStore } from "react";
import { useStudio } from "../context.tsx";

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function CommandRow({ command, copyLabel }: { command: string; copyLabel: string }) {
  return (
    <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2.5 text-left font-mono text-[12.5px] text-text">
      <span className="shrink-0 text-muted">$</span>
      <span className="min-w-0 flex-1 break-all">{command}</span>
      <Button
        type="button"
        variant="ghost"
        size={32}
        icon="copy"
        aria-label={copyLabel}
        onClick={() => void copyText(command).then(() => undefined)}
      />
    </div>
  );
}

export function MobileConnectionFullScreen() {
  const mode = useSyncExternalStore(
    subscribeConnectionState,
    () => getConnectionState().mode,
    () => "online",
  );
  const snap = useSyncExternalStore(
    subscribeConnectionState,
    () => getConnectionState(),
    () => getConnectionState(),
  );
  const studio = useStudio();
  const [busy, setBusy] = useState(false);

  if (mode !== "invalid-key" && mode !== "no-build") return null;

  const isKey = mode === "invalid-key";
  const command = isKey ? "orch serve" : snap.webUiFix;

  const onRetry = async () => {
    setBusy(true);
    try {
      if (isKey) {
        const result = await retryConnectionAfterInvalidKey(lang);
        if (result === "ok") markConnectionSuccess();
      } else {
        const session = await studio.api.session();
        if (session.webUi?.ok !== false) markConnectionSuccess();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center bg-bg px-6 py-10 text-text md:hidden"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="mobile-connection-fs-title"
      aria-describedby="mobile-connection-fs-desc"
    >
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <span className="inline-flex items-center gap-2">
          <OrchMark size={40} />
        </span>
        <span
          className={[
            "grid size-11 place-items-center rounded-xl border",
            isKey ? "border-bad-bd bg-bad-bg text-bad-ink" : "border-bad-bd bg-bad-bg text-bad-ink",
          ].join(" ")}
        >
          <DsIcon name={isKey ? "lock" : "alert"} size={22} aria-hidden />
        </span>
        <h1 id="mobile-connection-fs-title" className="m-0 text-[22px] font-bold tracking-tight">
          {isKey ? t("ui.mobile.connection.invalid_key.title") : t("ui.mobile.connection.no_build.title")}
        </h1>
        <p id="mobile-connection-fs-desc" className="m-0 max-w-sm text-[14px] leading-relaxed text-muted">
          {isKey ? t("ui.mobile.connection.invalid_key.body") : t("ui.mobile.connection.no_build.body")}
        </p>
        {command ? <CommandRow command={command} copyLabel={t("ui.copy.command")} /> : null}
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
          <Button
            type="button"
            variant="primary"
            size={36}
            className="mobile-touch flex-1"
            icon="refresh"
            disabled={busy}
            aria-label={t("ui.mobile.connection.retry.aria")}
            onClick={() => void onRetry()}
          >
            {t("ui.try.again")}
          </Button>
          {command ? (
            <Button
              type="button"
              variant="neutral"
              size={36}
              className="mobile-touch flex-1"
              icon="copy"
              aria-label={t("ui.copy.command")}
              onClick={() => void copyText(command)}
            >
              {t("ui.copy")}
            </Button>
          ) : null}
          {isKey ? (
            <Button
              type="button"
              variant="neutral"
              size={36}
              className="mobile-touch flex-1"
              icon="monitor"
              aria-label={t("ui.mobile.connection.open_on_computer.aria")}
              onClick={() => void copyText(t("ui.mobile.connection.open_on_computer.clipboard"))}
            >
              {t("ui.mobile.connection.open_on_computer")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
