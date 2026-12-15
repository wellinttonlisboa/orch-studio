import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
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
    <div className="mx-2 mb-2 md:hidden">
      <Banner
        tone={isOffline ? "bad" : "agent"}
        icon={isOffline ? "wifioff" : "refresh"}
        title={isOffline ? t("ui.mobile.connection.offline.title") : t("ui.mobile.connection.reconnecting.title")}
        role="alert"
        aria-live="polite"
        sub={
          isOffline
            ? t("ui.mobile.connection.offline.sub", { time: last || "—" })
            : t("ui.mobile.connection.reconnecting.sub", {
                n: snap.reconnectAttempt,
                max: reconnectMaxAttempts(),
              })
        }
        actions={
          isOffline ? (
            <Button
              type="button"
              variant="primary"
              size={36}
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
          ) : null
        }
      />
    </div>
  );
}
