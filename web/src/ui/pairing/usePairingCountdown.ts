import { useEffect, useState } from "react";
import { pairingSecondsLeft } from "../../domain/device-pairing.ts";

export function formatCountdownMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Live seconds until pairing challenge expiry. */
export function usePairingCountdown(expiresAt: string | null): { secondsLeft: number; expired: boolean } {
  const [secondsLeft, setSecondsLeft] = useState(() => (expiresAt ? pairingSecondsLeft(expiresAt) : 0));

  useEffect(() => {
    if (!expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => setSecondsLeft(pairingSecondsLeft(expiresAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  return { secondsLeft, expired: secondsLeft <= 0 };
}
