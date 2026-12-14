export type MobileConnectionMode = "online" | "offline" | "reconnecting" | "invalid-key" | "no-build";

export type ConnectionState = {
  mode: MobileConnectionMode;
  lastUpdatedAt: number | null;
  reconnectAttempt: number;
  /** From GET /api/session → webUi.fix (doctor build command). */
  webUiFix: string;
};

const RECONNECT_MAX = 5;

let state: ConnectionState = {
  mode: "online",
  lastUpdatedAt: null,
  reconnectAttempt: 0,
  webUiFix: "",
};

const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function setState(patch: Partial<ConnectionState>) {
  state = { ...state, ...patch };
  emit();
}

export function getConnectionState(): ConnectionState {
  return state;
}

export function subscribeConnectionState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function connectionActionsLocked(): boolean {
  return state.mode === "offline";
}

export function markConnectionSuccess(now = Date.now()): void {
  if (state.mode === "no-build" || state.mode === "invalid-key") return;
  setState({
    mode: "online",
    lastUpdatedAt: now,
    reconnectAttempt: 0,
  });
}

export function markConnectionOffline(): void {
  if (state.mode === "invalid-key" || state.mode === "no-build") return;
  setState({ mode: "offline", reconnectAttempt: 0 });
}

export function markConnectionReconnecting(attempt: number): void {
  if (state.mode === "invalid-key" || state.mode === "no-build") return;
  setState({
    mode: "reconnecting",
    reconnectAttempt: Math.min(attempt, RECONNECT_MAX),
  });
}

export function markInvalidSessionKey(): void {
  setState({ mode: "invalid-key", reconnectAttempt: 0 });
}

export function markNoWebBuild(fix: string): void {
  setState({ mode: "no-build", webUiFix: fix, reconnectAttempt: 0 });
}

export function setWebUiFix(fix: string): void {
  setState({ webUiFix: fix });
}

export function syncWebUiFromSession(webUi: { ok?: boolean; fix?: string } | undefined): void {
  if (webUi?.ok !== false) return;
  markNoWebBuild(String(webUi.fix || ""));
}

export function reconnectMaxAttempts(): number {
  return RECONNECT_MAX;
}
