// Translations, gettext style: the Portuguese text is the message id, so the code reads as the product reads.
// English and Spanish come from the dictionaries; a missing entry falls back to the Portuguese text.
import { en } from "./en.ts";
import { es } from "./es.ts";
import { apiErrorEn, apiErrorEs, apiErrorPt } from "./api-errors.ts";
import { overlayEn, overlayEs, overlayPt } from "./overlay.ts";
import { pt } from "./pt.ts";

export type Lang = "pt" | "en" | "es";
export const LANGS: { key: Lang; label: string }[] = [
  { key: "pt", label: "Português" },
  { key: "en", label: "English" },
  { key: "es", label: "Español" },
];
const KEY = "orch-studio-lang";
const DICTS: Record<Lang, Record<string, string>> = {
  pt: { ...pt, ...overlayPt, ...apiErrorPt },
  en: { ...en, ...overlayEn, ...apiErrorEn },
  es: { ...es, ...overlayEs, ...apiErrorEs },
};

function initial(): Lang {
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
  if (saved === "pt" || saved === "en" || saved === "es") return saved;
  const nav = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "en";
  return nav.startsWith("pt") ? "pt" : nav.startsWith("es") ? "es" : "en";
}

let current: Lang = initial();
if (typeof document !== "undefined") document.documentElement.lang = current === "pt" ? "pt-BR" : current;

export function lang(): Lang {
  return current;
}

export function setLang(next: Lang): void {
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = next === "pt" ? "pt-BR" : next;
}

/** t("{n} de {total} validados", { n: 1, total: 3 }) */
export function t(message: string, vars?: Record<string, string | number>): string {
  let text = DICTS[current][message] ?? message;
  if (text.includes("|") && vars && typeof vars.n === "number") {
    // "one|other", picked by the count
    const [one, other] = text.split("|");
    text = new Intl.PluralRules(locale()).select(vars.n) === "one" ? one! : (other ?? one!);
  }
  return vars ? text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`)) : text;
}

export function locale(): string {
  return current === "pt" ? "pt-BR" : current === "es" ? "es" : "en-US";
}

/** Every cost in the studio: dollars with the plain symbol ($0,61 or $0.61), never "US$". */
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
