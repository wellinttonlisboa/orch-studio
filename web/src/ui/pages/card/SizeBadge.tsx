import { locale, t } from "../../i18n/index.ts";
import type { CardDetail } from "../../../domain/card.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";

export function SizeBadge({ card }: { card: CardDetail }) {
  const d = card.facts.size;
  if (!d.set) {
    return (
      <StatusChip tone="you" title={t("ui.the.model.sets.the.size.during")}>
        <DsIcon name="layers" size={12} />
        {t("ui.size.to.be.decided")}
      </StatusChip>
    );
  }
  return (
    <StatusChip tone="neutral" title={sizeWho(d)}>
      <DsIcon name="layers" size={12} />
      {card.size}
    </StatusChip>
  );
}

export function sizeWho(d: CardDetail["facts"]["size"]): string {
  const when =
    d.at && !Number.isNaN(Date.parse(d.at))
      ? new Date(d.at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })
      : "";
  if (d.by === "developer")
    return [t("ui.chosen.by.when.creating.the.card", { who: d.who || t("ui.a.developer") }), when]
      .filter(Boolean)
      .join(" · ");
  if (d.by === "agent")
    return [t("ui.suggested.by.the.agent", { skill: d.who }), d.model ?? "", when].filter(Boolean).join(" · ");
  if (d.by === "document") return t("ui.written.straight.in.the.document.before");
  return "";
}
