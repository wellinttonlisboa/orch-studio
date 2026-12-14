import type { QueryClient } from "@tanstack/react-query";
import { ApiError, type StudioApi } from "../../application/ports.ts";
import { hadDeviceSession, HttpStudioApi, TokenStore } from "../http.ts";
import { queryKeys } from "../query/keys.ts";
import {
  markConnectionOffline,
  markConnectionReconnecting,
  markConnectionSuccess,
  markInvalidSessionKey,
  markNoWebBuild,
  setWebUiFix,
} from "./connection-store.ts";
import type { SessionInfo } from "../../application/session.ts";

const OFFLINE_POLL_MS = 5_000;

function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof ApiError && err.status >= 502) return true;
  return false;
}

function isInvalidDeviceKey(err: unknown): boolean {
  if (!(err instanceof ApiError) || err.status !== 403) return false;
  if (TokenStore.has()) return false;
  return hadDeviceSession();
}

export function registerConnectionMonitor(queryClient: QueryClient, api: StudioApi): () => void {
  let probeTimer: ReturnType<typeof setInterval> | undefined;
  let attempt = 0;

  const applySession = async () => {
    try {
      const session = await api.session();
      setWebUiFix(session.webUi?.fix ?? "");
      if (session.webUi?.ok === false) {
        markNoWebBuild(session.webUi.fix ?? "");
        return false;
      }
      markConnectionSuccess();
      return true;
    } catch (e) {
      if (isInvalidDeviceKey(e)) {
        markInvalidSessionKey();
        return false;
      }
      if (isNetworkFailure(e)) markConnectionOffline();
      return false;
    }
  };

  const probe = async () => {
    attempt += 1;
    markConnectionReconnecting(attempt);
    const ok = await applySession();
    if (ok) {
      void queryClient.invalidateQueries();
    }
  };

  const startPolling = () => {
    if (probeTimer) return;
    probeTimer = setInterval(() => void probe(), OFFLINE_POLL_MS);
  };

  const stopPolling = () => {
    if (probeTimer) clearInterval(probeTimer);
    probeTimer = undefined;
    attempt = 0;
  };

  const sessionKey = JSON.stringify(queryKeys.session);

  const unsubCache = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return;
    const q = event.query;
    if (q.state.fetchStatus === "fetching" && q.state.status === "error") {
      markConnectionReconnecting(Math.min(attempt + 1, 5));
    }
    if (q.state.status === "success" && q.state.dataUpdatedAt) {
      if (JSON.stringify(q.queryKey) === sessionKey) {
        const session = q.state.data as SessionInfo;
        setWebUiFix(session.webUi?.fix ?? "");
        if (session.webUi?.ok === false) {
          markNoWebBuild(session.webUi.fix ?? "");
          stopPolling();
          return;
        }
      }
      markConnectionSuccess(q.state.dataUpdatedAt);
      stopPolling();
    }
    if (q.state.status === "error") {
      const err = q.state.error;
      if (isInvalidDeviceKey(err)) {
        markInvalidSessionKey();
        stopPolling();
        return;
      }
      if (isNetworkFailure(err)) {
        markConnectionOffline();
        startPolling();
      }
    }
  });

  void applySession().then((ok) => {
    if (!ok) startPolling();
  });

  return () => {
    stopPolling();
    unsubCache();
  };
}

export async function retryConnectionAfterInvalidKey(
  language: () => string,
): Promise<"ok" | "still-invalid" | "error"> {
  const result = await HttpStudioApi.probeSession(language, null);
  if (result === "ok") {
    markConnectionSuccess();
    return "ok";
  }
  if (result === "forbidden") return "still-invalid";
  return "error";
}
