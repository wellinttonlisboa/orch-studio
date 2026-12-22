// UI i18n: stable English dot keys, catalogs for pt-BR, en, and es.
import { catalogEn } from "./catalog-en.ts";
import { catalogEs } from "./catalog-es.ts";
import { catalogPt } from "./catalog-pt.ts";

export type I18nKey = keyof typeof catalogEn;
export type Lang = "pt" | "en" | "es";

export const LANGS: { key: Lang; labelKey: I18nKey }[] = [
  { key: "pt", labelKey: "ui.language.portuguese" },
  { key: "en", labelKey: "ui.language.english" },
  { key: "es", labelKey: "ui.language.spanish" },
];

const STORAGE_KEY = "orch-studio-lang";

const DICTS: Record<Lang, Record<I18nKey, string>> = {
  pt: catalogPt as Record<I18nKey, string>,
  en: catalogEn,
  es: catalogEs as Record<I18nKey, string>,
};

function initial(): Lang {
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
  if (saved === "pt" || saved === "en" || saved === "es") return saved;
  const nav = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "";
  if (nav.startsWith("pt")) return "pt";
  if (nav.startsWith("es")) return "es";
  if (nav.startsWith("en")) return "en";
  return "pt";
}

let current: Lang = initial();
if (typeof document !== "undefined") document.documentElement.lang = current === "pt" ? "pt-BR" : current;

export function lang(): Lang {
  return current;
}

export function setLang(next: Lang): void {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = next === "pt" ? "pt-BR" : next;
}

/** Localize a catalog key; missing entries fall back to pt-BR, then English. */
export function t(key: I18nKey | (string & {}), vars?: Record<string, string | number | boolean>): string {
  const k = key as I18nKey;
  let text = DICTS[current][k] ?? DICTS.pt[k] ?? catalogEn[k] ?? key;
  if (text.includes("|") && vars && typeof vars.n === "number") {
    const [one, other] = text.split("|");
    text = new Intl.PluralRules(locale()).select(vars.n) === "one" ? one! : (other ?? one!);
  }
  return vars ? text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : text;
}

export function locale(): string {
  return current === "pt" ? "pt-BR" : current === "es" ? "es" : "en-US";
}

/** Every cost in the studio: dollars with the plain symbol ($0.61), never "US$". */
export function money(value: number): string {
  return new Intl.NumberFormat(locale(), {
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
  }).format(value);
}

export function when(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" });
}
