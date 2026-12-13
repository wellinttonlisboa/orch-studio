import { locale, t as tr } from "../../i18n/index.ts";
import type { CardDetail } from "../../../domain/card.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";

export function SizeBadge({ card }: { card: CardDetail }) {
  const d = card.facts.size;
  if (!d.set) {
    return (
      <StatusChip tone="you" title={tr("O modelo define o tamanho no refinamento; até lá o fluxo usa medium")}>
        <DsIcon name="layers" size={12} />
        {tr("tamanho a definir")}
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
    return [tr("Escolhido por {who} ao criar o card", { who: d.who || tr("um desenvolvedor") }), when]
      .filter(Boolean)
      .join(" · ");
  if (d.by === "agent")
    return [tr("Sugerido pelo agente {skill}", { skill: d.who }), d.model ?? "", when].filter(Boolean).join(" · ");
  if (d.by === "document") return tr("Escrito direto no documento, antes de o agente rodar");
  return "";
}
