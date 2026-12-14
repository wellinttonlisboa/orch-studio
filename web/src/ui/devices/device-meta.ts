import { usePrefs } from "../prefs.ts";
import { t } from "../i18n/index.ts";

function localeForLang(lang: string): string {
  if (lang === "pt") return "pt-BR";
  if (lang === "es") return "es";
  return "en";
}

function formatPairedDate(createdAt: string, locale: string): string {
  const d = new Date(createdAt);
  const date = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  return t("ui.devices.meta.paired_at", { date });
}

function relativeLastSeen(lastSeenAt: string): string {
  const then = Date.parse(lastSeenAt);
  if (Number.isNaN(then)) return t("ui.devices.relative.just_now");
  const sec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (sec < 60) return t("ui.devices.relative.just_now");
  const min = Math.floor(sec / 60);
  if (min < 60) return t("ui.devices.relative.minutes_ago", { n: min });
  const hours = Math.floor(min / 60);
  if (hours < 48) return t("ui.devices.relative.hours_ago", { n: hours });
  const days = Math.floor(hours / 24);
  return t("ui.devices.relative.days_ago", { n: days });
}

export function formatDeviceMetaLine(
  device: { createdAt: string; lastSeenAt: string; id: string },
  currentDeviceId: string | null | undefined,
  lang: string,
): string {
  const paired = formatPairedDate(device.createdAt, localeForLang(lang));
  if (currentDeviceId && device.id === currentDeviceId) {
    return `${paired} · ${t("ui.devices.meta.active_now")}`;
  }
  return `${paired} · ${t("ui.devices.meta.last_seen", { relative: relativeLastSeen(device.lastSeenAt) })}`;
}

/** Reads prefs lang for date/relative formatting in components. */
export function useDeviceMetaLine(
  device: { createdAt: string; lastSeenAt: string; id: string },
  currentDeviceId: string | null | undefined,
): string {
  const { lang } = usePrefs();
  return formatDeviceMetaLine(device, currentDeviceId, lang);
}
