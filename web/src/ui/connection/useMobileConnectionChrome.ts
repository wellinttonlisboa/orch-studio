import { useSyncExternalStore } from "react";
import {
  connectionActionsLocked,
  getConnectionState,
  subscribeConnectionState,
} from "../../infrastructure/connection/connection-store.ts";
import { useViewportTier } from "../shell/viewport.ts";

/** Mobile-only: offline banner state and whether primary actions should be disabled. */
export function useMobileConnectionChrome() {
  const tier = useViewportTier();
  const mobile = tier !== "desktop";
  const mode = useSyncExternalStore(
    subscribeConnectionState,
    () => getConnectionState().mode,
    () => "online",
  );
  const locked = mobile && connectionActionsLocked();
  const fullScreen = mobile && (mode === "invalid-key" || mode === "no-build");
  return { mobile, mode, locked, fullScreen };
}
