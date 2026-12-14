const KEY = "orch:in-app-bell";

export function readInAppBellEnabled(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === "0") return false;
  } catch {
    /* */
  }
  return true;
}

export function writeInAppBellEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? "1" : "0");
  } catch {
    /* */
  }
}

const listeners = new Set<() => void>();

export function subscribeInAppBell(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function setInAppBellEnabled(enabled: boolean): void {
  writeInAppBellEnabled(enabled);
  for (const fn of listeners) fn();
}
