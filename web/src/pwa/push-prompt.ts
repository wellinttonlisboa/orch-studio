const DISMISS_AT_KEY = "orch:push-prompt-dismissed-at";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function readPushPromptDismissedAt(): number | null {
  try {
    const raw = localStorage.getItem(DISMISS_AT_KEY);
    if (!raw) return null;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function dismissPushPrompt(): void {
  try {
    localStorage.setItem(DISMISS_AT_KEY, String(Date.now()));
  } catch {
    /* private mode */
  }
}

export function pushPromptCooldownActive(now = Date.now()): boolean {
  const at = readPushPromptDismissedAt();
  if (!at) return false;
  return now - at < SEVEN_DAYS_MS;
}

export function shouldOfferAttentionPushPrompt(opts: {
  deviceSession: boolean;
  now?: number;
}): boolean {
  if (!opts.deviceSession) return false;
  return !pushPromptCooldownActive(opts.now);
}