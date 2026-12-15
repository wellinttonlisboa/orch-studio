/** Device pairing: QR payload from orch serve and deep links to the phone code screen. */

export type PairingQr = {
  v: number;
  pairingId: string;
  host: string;
  port: number;
};

export type PairingChallenge = {
  pairingId: string;
  code: string;
  expiresAt: string;
  qr: PairingQr;
};

export type PairedDevice = {
  id: string;
  label: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  revoked: boolean;
  pushEnabled: boolean;
};

export function formatPairingCode(code: string): string {
  const digits = code.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function pairingPageUrl(qr: PairingQr, code?: string, opts?: { secure?: boolean; origin?: string }): string {
  const secure = opts?.secure ?? (typeof location !== "undefined" && location.protocol === "https:");
  const scheme = secure ? "https" : "http";
  const host = qr.host.includes(":") ? qr.host : `${qr.host}:${qr.port}`;
  const base = opts?.origin?.startsWith("http") ? opts.origin.replace(/\/$/, "") : `${scheme}://${host}`;
  const params = new URLSearchParams({ pairingId: qr.pairingId });
  const normalized = (code ?? "").replace(/\D/g, "").slice(0, 6);
  if (normalized) params.set("code", normalized);
  return `${base}/pair?${params.toString()}`;
}

export function readPairingSearchParams(search: string): { pairingId: string; code: string } | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const pairingId = (params.get("pairingId") ?? "").trim();
  if (!pairingId) return null;
  const code = (params.get("code") ?? "").replace(/\D/g, "").slice(0, 6);
  return { pairingId, code };
}

export function pairingSecondsLeft(expiresAt: string, nowMs = Date.now()): number {
  const end = Date.parse(expiresAt);
  if (Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - nowMs) / 1000));
}
