// Text the engine writes into the documents in Portuguese (section headings, the sign-off decision line, accepted
// findings), shown in the language of the studio. The Portuguese side of each pair lives in the pt catalog
// (ui.doc.heading.* and ui.doc.line.*), so no Portuguese literal is needed here.
import { VERDICT_LABEL } from "../domain/card.ts";
import { catalogPt } from "./i18n/catalog-pt.ts";
import { type I18nKey, locale, t } from "./i18n/index.ts";

const HEADING_PREFIX = "ui.doc.heading.";

function normal(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

let headingKeys: Map<string, I18nKey> | undefined;

function headingKey(text: string): I18nKey | undefined {
  if (!headingKeys) {
    headingKeys = new Map();
    for (const [key, value] of Object.entries(catalogPt)) {
      if (key.startsWith(HEADING_PREFIX)) headingKeys.set(normal(value), key as I18nKey);
    }
  }
  return headingKeys.get(normal(text));
}

/** A section heading of a document ("Veredito", "Matriz de cobertura") in the language of the studio. */
export function docHeading(title: string): string {
  const key = headingKey(title);
  return key ? t(key) : title;
}

/** The title of a document: its label ("Parecer de finalização: 33", "PAD: plano de ação, 33") is translated. */
export function docTitle(title: string): string {
  for (const mark of ["", ":", ","]) {
    const at = mark ? title.indexOf(mark) : title.length;
    if (at < 0) continue;
    const key = headingKey(title.slice(0, at));
    if (key) return t(key) + title.slice(at);
  }
  return title;
}

/** "2026-12-10" as a date in the language of the studio; anything else is returned as it came. */
export function formatDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString(locale(), { dateStyle: "medium" });
}

const VERDICT_LINE =
  /^\*\*[^*:]+:\*\*\s+(approved_with_reservations|approved|rejected)\s+\((.+?),\s*(\d{4}-\d{2}-\d{2})\)\.?\s*(.*)$/;

const SLOT: Record<string, string> = { who: "(.+?)", day: "(\\d{4}-\\d{2}-\\d{2})", reason: "(.*)" };

/** A regular expression from a catalog template: its literal text is matched, its {slots} are captured in order. */
function templateMatcher(key: I18nKey): { re: RegExp; slots: string[] } {
  const slots: string[] = [];
  const source = String(catalogPt[key as keyof typeof catalogPt])
    .split(/(\{\w+\})/)
    .map((part) => {
      const slot = /^\{(\w+)\}$/.exec(part)?.[1];
      if (!slot) return part.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
      slots.push(slot);
      return SLOT[slot] ?? "(.*)";
    })
    .join("");
  return { re: new RegExp("^" + source + "$"), slots };
}

let accepted: { re: RegExp; slots: string[] } | undefined;

/** Lines the engine writes when a developer decides: the verdict, an accepted finding, a risk accepted as written. */
export function docLines(text: string): string {
  accepted ??= templateMatcher("ui.doc.line.accepted");
  const risk = normal(String(catalogPt["ui.doc.line.risk.accepted.as.written"]));
  return text
    .split("\n")
    .map((line) => {
      const marker = /^(\s*(?:[-*]\s+)?)(.*)$/.exec(line)!;
      const body = marker[2]!;
      const verdict = VERDICT_LINE.exec(body);
      if (verdict) {
        const status = t(VERDICT_LABEL[verdict[1]!]!);
        return (
          marker[1] +
          t("ui.doc.line.decision", {
            status,
            who: verdict[2]!,
            day: formatDay(verdict[3]!),
            reason: verdict[4]!,
          }).trim()
        );
      }
      const hit = accepted!.re.exec(body);
      if (hit) {
        const vars: Record<string, string> = {};
        accepted!.slots.forEach((slot, i) => {
          vars[slot] = slot === "day" ? formatDay(hit[i + 1]!) : hit[i + 1]!;
        });
        return marker[1] + t("ui.doc.line.accepted", vars);
      }
      if (normal(body) === risk) return marker[1] + t("ui.doc.line.risk.accepted.as.written");
      return line;
    })
    .join("\n");
}
