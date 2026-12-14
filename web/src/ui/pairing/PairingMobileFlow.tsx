import { useCallback, useEffect, useState, type ReactNode } from "react";
import { readPairingSearchParams } from "../../domain/device-pairing.ts";
import { ApiError } from "../../application/ports.ts";
import { clearDevicePaired, HttpStudioApi, markDevicePaired } from "../../infrastructure/http.ts";
import { Button } from "../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";
import { SplashMark } from "../../shared/ui/icons/splash-mark.tsx";
import { t } from "../i18n/index.ts";
import { lang } from "../i18n/index.ts";
import { resolveApiError } from "../i18n/resolve-api-message.ts";
import { PairingCodeInput } from "./PairingCodeInput.tsx";
import { defaultDeviceLabel } from "./device-label.ts";

export type PairingMobileMode = "gate" | "gate-expired" | "code" | "success";

export function PairingMobileFlow({
  mode: initialMode,
  onPaired,
  onEnterCode,
}: {
  mode: PairingMobileMode;
  onPaired: () => void;
  onEnterCode?: () => void;
}) {
  const [mode, setMode] = useState<PairingMobileMode>(initialMode);
  const [pairingId, setPairingId] = useState("");
  const [code, setCode] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [expired, setExpired] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [autoSeconds, setAutoSeconds] = useState(3);

  useEffect(() => setMode(initialMode), [initialMode]);

  useEffect(() => {
    if (mode !== "code") return;
    const params = readPairingSearchParams(window.location.search);
    if (params?.pairingId) setPairingId(params.pairingId);
    if (params?.code) setCode(params.code);
  }, [mode]);

  useEffect(() => {
    if (mode !== "success") return;
    const id = window.setInterval(() => {
      setAutoSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          onPaired();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, onPaired]);

  const claim = useCallback(async () => {
    if (code.replace(/\D/g, "").length < 6) return;
    setBusy(true);
    setInvalid(false);
    setExpired(false);
    setErrorText("");
    const api = new HttpStudioApi(null, "", lang, "device");
    try {
      const label = defaultDeviceLabel();
      const res = await api.pairingClaim({
        pairingId: pairingId || readPairingSearchParams(window.location.search)?.pairingId || "",
        code,
        label,
      });
      markDevicePaired();
      setDeviceLabel(res.device.label || label);
      setMode("success");
      history.replaceState(null, "", "/");
    } catch (e) {
      const message = resolveApiError(e);
      setErrorText(message);
      if (e instanceof ApiError && e.code === "pairing.expired") setExpired(true);
      else if (e instanceof ApiError && e.code === "pairing.invalid_code") {
        setInvalid(true);
        setAttemptsLeft((n) => Math.max(0, n - 1));
      }
    } finally {
      setBusy(false);
    }
  }, [code, pairingId]);

  const gateExpired = mode === "gate-expired";

  if (mode === "gate" || mode === "gate-expired") {
    return (
      <PairingShell>
        <PreAuthHead
          title={gateExpired ? t("ui.pairing.gate.expired.title") : t("ui.pairing.gate.title")}
          sub={gateExpired ? t("ui.pairing.gate.expired.sub") : t("ui.pairing.gate.sub")}
        />
        {gateExpired ? (
          <div
            className="flex gap-2.5 rounded-xl border border-line bg-panel p-3 text-[13.5px] leading-snug"
            style={{ boxShadow: "inset 3px 0 0 var(--color-you)" }}
          >
            <DsIcon name="alert" className="mt-0.5 size-[18px] text-you-ink" />
            <div className="flex min-w-0 flex-col gap-1">
              <b className="font-semibold text-text">{t("ui.pairing.gate.expired.banner.title")}</b>
              <span className="text-[13px] text-muted">{t("ui.pairing.gate.expired.banner.text")}</span>
            </div>
          </div>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-0 rounded-[14px] border border-line bg-panel px-3">
            <StepRow n="1" title={t("ui.pairing.gate.step_monitor")} meta={t("ui.pairing.gate.step_monitor.meta")} />
            <StepRow n="2" title={t("ui.pairing.gate.step_qr")} meta={t("ui.pairing.gate.step_qr.meta")} border />
          </ol>
        )}
        <Button
          className="mobile-touch min-h-11 w-full"
          variant="primary"
          onClick={() => {
            onEnterCode?.();
            setMode("code");
          }}
        >
          {gateExpired ? t("ui.pairing.gate.pair_again") : t("ui.pairing.gate.enter_code")}
        </Button>
        <Button className="mobile-touch min-h-11 w-full" variant="neutral">
          {t("ui.pairing.gate.how_it_works")}
        </Button>
      </PairingShell>
    );
  }

  if (mode === "success") {
    return (
      <PairingShell>
        <div className="flex flex-col items-center gap-3 px-4 pt-14 text-center">
          <span className="grid size-[72px] place-items-center rounded-[20px] border border-line bg-panel-2 text-ok-ink">
            <DsIcon name="check" className="size-9" />
          </span>
          <h1 className="m-0 text-[22px] font-semibold text-text">{t("ui.pairing.success.title")}</h1>
          <p className="m-0 text-[14px] leading-snug text-muted">
            {t("ui.pairing.success.body", { label: deviceLabel })}
          </p>
        </div>
        <DeviceSummary />
        <Button className="mobile-touch min-h-11 w-full" variant="primary" onClick={onPaired}>
          {t("ui.pairing.success.open")}
        </Button>
        <p className="text-center text-[12px] text-faint">{t("ui.pairing.success.auto", { seconds: autoSeconds })}</p>
      </PairingShell>
    );
  }

  return (
    <PairingShell>
      <PreAuthHead title={t("ui.pairing.phone.title")} sub={t("ui.pairing.phone.sub")} />
      <ol className="m-0 flex list-none flex-col gap-0 rounded-[14px] border border-line bg-panel px-3">
        <StepRow n="1" title={t("ui.pairing.phone.step1")} />
        <StepRow n="2" title={t("ui.pairing.phone.step2")} border />
        <StepRow n="3" title={t("ui.pairing.phone.step3")} border />
      </ol>
      <PairingCodeInput
        label={t("ui.pairing.phone.code_label")}
        value={code}
        onChange={setCode}
        disabled={busy || expired}
        invalid={invalid}
      />
      {invalid && (
        <p className="flex items-center gap-1.5 text-[13.5px] text-bad-ink">
          <DsIcon name="alert" className="size-[15px]" />
          {t("ui.pairing.phone.invalid", { attempts: attemptsLeft })}
        </p>
      )}
      {!invalid && !expired && <p className="text-[12px] text-faint">{t("ui.pairing.phone.qr_hint")}</p>}
      {expired && (
        <div
          className="flex gap-2.5 rounded-xl border border-line bg-panel p-3 text-[13.5px]"
          style={{ boxShadow: "inset 3px 0 0 var(--color-bad)" }}
        >
          <DsIcon name="clock" className="mt-0.5 size-[18px] text-bad-ink" />
          <div className="flex min-w-0 flex-col gap-1">
            <b className="font-semibold">{t("ui.pairing.phone.expired_banner.title")}</b>
            <span className="text-[13px] text-muted">{t("ui.pairing.phone.expired_banner.text")}</span>
          </div>
        </div>
      )}
      {errorText && !invalid && !expired && <p className="text-[13px] text-bad-ink">{errorText}</p>}
      <Button
        className="mobile-touch min-h-11 w-full"
        variant="primary"
        disabled={busy || code.replace(/\D/g, "").length < 6}
        onClick={() => void claim()}
      >
        {invalid ? t("ui.pairing.phone.retry") : t("ui.pairing.phone.submit")}
      </Button>
    </PairingShell>
  );
}

function DeviceSummary() {
  return (
    <div className="rounded-[14px] border border-line bg-panel px-3 py-2">
      <p className="m-0 text-[14px] font-semibold text-text">{defaultDeviceLabel()}</p>
      <p className="m-0 text-[12px] text-muted">{t("ui.pairing.success.device_meta")}</p>
    </div>
  );
}

function PairingShell({ children }: { children: ReactNode }) {
  return (
    <div
      className="color-scheme-dark flex min-h-[100dvh] flex-col gap-4 bg-bg px-4 pb-8 pt-4 text-text"
      data-testid="pairing-mobile"
    >
      {children}
    </div>
  );
}

function PreAuthHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5 px-2 pt-6 text-center">
      <SplashMark size={56} animated={false} />
      <h1 className="m-0 mt-1.5 text-[20px] font-semibold">{title}</h1>
      <p className="m-0 text-[14px] text-muted">{sub}</p>
    </div>
  );
}

function StepRow({ n, title, meta, border }: { n: string; title: string; meta?: string; border?: boolean }) {
  return (
    <li className={`flex min-h-14 items-center gap-3 py-2 ${border ? "border-t border-line" : ""}`}>
      <span className="grid size-6 shrink-0 place-items-center rounded-md border border-line-2 text-[12px] font-bold text-muted">
        {n}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
        <span className="text-[14.5px] font-semibold text-text">{title}</span>
        {meta && <span className="text-[12px] text-faint">{meta}</span>}
      </span>
    </li>
  );
}

/** Clears local pairing hint (e.g. after sign-out in a later PR). */
export function forgetLocalDeviceSession(): void {
  clearDevicePaired();
}
