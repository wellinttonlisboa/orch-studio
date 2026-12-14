import { t } from "../i18n/index.ts";

/** Default device label sent on pairing claim and shown after success. */
export function defaultDeviceLabel(): string {
  if (typeof navigator === "undefined") return t("ui.pairing.device.fallback");
  const ua = navigator.userAgent;
  if (/iPad/i.test(ua)) return t("ui.pairing.device.ipad");
  if (/iPhone/i.test(ua)) return t("ui.pairing.device.iphone");
  if (/Android/i.test(ua)) return t("ui.pairing.device.android");
  return t("ui.pairing.device.mobile");
}
