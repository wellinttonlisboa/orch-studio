import { useCallback, useEffect, useMemo, useState } from "react";
import type { PairingChallenge } from "../../domain/device-pairing.ts";
import { formatPairingCode, pairingPageUrl } from "../../domain/device-pairing.ts";
import { Button } from "../../shared/ui/ds/button.tsx";
import { Dialog, DialogFooter } from "../../shared/ui/ds/dialog.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { useStudio } from "../context.tsx";
import { t } from "../i18n/index.ts";
import { resolveApiError } from "../i18n/resolve-api-message.ts";
import { PairingQrImage } from "./PairingQrImage.tsx";
import { formatCountdownMmSs, usePairingCountdown } from "./usePairingCountdown.ts";

export function PairingDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [challenge, setChallenge] = useState<PairingChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await studio.api.pairingStart();
      setChallenge(next);
    } catch (e) {
      setError(resolveApiError(e));
      setChallenge(null);
    } finally {
      setLoading(false);
    }
  }, [studio.api]);

  useEffect(() => {
    void load();
  }, [load]);

  const expiresAt = challenge?.expiresAt ?? null;
  const { secondsLeft, expired } = usePairingCountdown(expiresAt);
  const qrUrl = useMemo(() => (challenge ? pairingPageUrl(challenge.qr, challenge.code) : ""), [challenge]);
  const hostLabel = challenge ? `${challenge.qr.host}${challenge.qr.port ? `:${challenge.qr.port}` : ""}` : "";

  const progressPct = expiresAt && !expired ? Math.min(100, (secondsLeft / 300) * 100) : 0;

  return (
    <Dialog
      wide
      title={t("ui.pairing.mac.title")}
      subtitle={t("ui.pairing.mac.body")}
      icon={<DsIcon name="monitor" className="text-muted" />}
      onClose={onClose}
      footer={
        <DialogFooter>
          <Button variant="neutral" size={36} onClick={onClose}>
            {t("ui.pairing.mac.cancel")}
          </Button>
          <Button
            variant={expired ? "primary" : "neutral"}
            size={36}
            icon="refresh"
            disabled={loading}
            onClick={() => void load()}
          >
            {t("ui.pairing.mac.regenerate")}
          </Button>
        </DialogFooter>
      }
    >
      {error && <p className="text-[13px] text-bad-ink">{error}</p>}
      {loading && !challenge ? (
        <p className="text-[13px] text-muted">{t("ui.starting")}…</p>
      ) : challenge ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative shrink-0">
            <div className={expired ? "pointer-events-none opacity-70 blur-[2px]" : undefined}>
              <PairingQrImage url={qrUrl} />
            </div>
            {expired && (
              <span className="absolute inset-0 grid place-items-center">
                <span className="rounded-lg border border-line-2 bg-panel px-2.5 py-1.5 text-[13px] font-semibold text-bad-ink">
                  {t("ui.pairing.mac.expired")}
                </span>
              </span>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="text-[12.5px] font-medium text-muted">{t("ui.pairing.mac.code_label")}</span>
            <p
              className={`font-mono text-[34px] font-bold tracking-[0.2em] text-text ${expired ? "text-muted line-through" : ""}`}
            >
              {formatPairingCode(challenge.code)}
            </p>
            <p className="text-[12.5px] text-faint">{t("ui.pairing.mac.host", { host: hostLabel })}</p>
            <p className={`flex items-center gap-1.5 text-[13.5px] ${expired ? "text-bad-ink" : "text-text-2"}`}>
              <DsIcon name="clock" />
              {expired
                ? t("ui.pairing.mac.expired")
                : t("ui.pairing.mac.expires_in", { time: formatCountdownMmSs(secondsLeft) })}
            </p>
            <div className="h-1.5 w-full max-w-[200px] overflow-hidden rounded-full bg-line">
              <span
                className="block h-full rounded-full bg-agent transition-[width] duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
