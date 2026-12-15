import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import {
  reconnectMaxAttempts,
  subscribeConnectionState,
  getConnectionState,
} from "../../infrastructure/connection/connection-store.ts";
import { t } from "../i18n/index.ts";
import { useSyncExternalStore } from "react";
import { useStudio } from "../context.tsx";
import { useQueryClient } from "@tanstack/react-query";

function formatLastUpdated(at: number | null): string {
  if (!at) return "";
  try {
    return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(at));
  } catch {
    return new Date(at).toLocaleTimeString();
  }
}

export function MobileConnectionBanner() {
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
  const qc = useQueryClient();
  const studio = useStudio();

  if (mode !== "offline" && mode !== "reconnecting") return null;

  const last = formatLastUpdated(snap.lastUpdatedAt);
  const isOffline = mode === "offline";

  return (
    <div
      className={[
        "mx-2 mb-2 flex flex-col gap-2 rounded-[14px] border px-3 py-2.5 text-[13px] leading-snug md:hidden",
        isOffline ? "border-bad-bd bg-bad-bg text-bad-ink" : "border-agent-bd bg-agent-bg text-agent-ink",
      ].join(" ")}
      role="alert"
      aria-live="polite"
    >
      <div className="flex items-start gap-2">
        <DsIcon name={isOffline ? "wifioff" : "refresh"} size={20} className="mt-0.5 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="m-0 font-semibold">
            {isOffline ? t("ui.mobile.connection.offline.title") : t("ui.mobile.connection.reconnecting.title")}
          </p>
          <p className="m-0 mt-0.5 text-[12.5px] opacity-90">
            {isOffline
              ? t("ui.mobile.connection.offline.sub", { time: last || "—" })
              : t("ui.mobile.connection.reconnecting.sub", {
                  n: snap.reconnectAttempt,
                  max: reconnectMaxAttempts(),
                })}
          </p>
        </div>
      </div>
      {isOffline ? (
        <Button
          type="button"
          variant="primary"
          size={32}
          className="mobile-touch w-full"
          icon="refresh"
          aria-label={t("ui.mobile.connection.offline.retry.aria")}
          onClick={() => {
            void qc.invalidateQueries();
            void studio.api.session().catch(() => undefined);
          }}
        >
          {t("ui.mobile.connection.offline.retry")}
        </Button>
      ) : null}
    </div>
  );
}
