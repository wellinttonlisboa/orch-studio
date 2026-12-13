import { locale, money, t as tr } from "../../i18n/index.ts";
import { PHASE_LABEL, cardDir, type CardDetail } from "../../../domain/card.ts";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog } from "../../../shared/ui/ds/dialog.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { sizeWho } from "./SizeBadge.tsx";
import { useState } from "react";
import { ReassignOwnerDialog } from "./ReassignOwnerDialog.tsx";

function branchName(card: CardDetail) {
  return `card/${card.id}`;
}

function createdLine(card: CardDetail) {
  const when = card.facts.createdAt
    ? new Date(card.facts.createdAt).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })
    : "";
  const who = card.ownerName || card.facts.createdBy || card.owner || "";
  return [when, who].filter(Boolean).join(" · ");
}

function sprintLine(card: CardDetail, summary: ProjectSummary | undefined) {
  const sid = card.facts.sprint || summary?.sprint?.id || "";
  if (!sid) return "—";
  return tr("Sprint {id}", { id: sid });
}

function stageLine(card: CardDetail) {
  const label = PHASE_LABEL[card.phase] ?? card.phase;
  const wait =
    card.situation === "you"
      ? tr("espera você")
      : card.situation === "agent"
        ? tr("agente")
        : card.situation === "blocked"
          ? tr("bloqueado")
          : "";
  return wait ? `${label} · ${wait}` : label;
}

export function CardDetailsDialog({
  pid,
  card,
  summary,
  onClose,
}: {
  pid: string;
  card: CardDetail;
  summary: ProjectSummary | undefined;
  onClose: () => void;
}) {
  const [reassign, setReassign] = useState(false);
  const rows: [string, string][] = [
    [tr("Tamanho"), card.facts.size.set ? `${card.size} · ${sizeWho(card.facts.size)}` : tr("tamanho a definir")],
    [tr("Sprint"), sprintLine(card, summary)],
    [tr("Branch"), branchName(card)],
    [tr("Criado"), createdLine(card)],
    [tr("Etapa"), stageLine(card)],
    [tr("Custo de IA"), `${money(card.cost)} · ${tr("{n} atividades", { n: card.facts.activities })}`],
    [tr("Pasta"), cardDir(card)],
  ];

  return (
    <>
      <Dialog
        title={card.title}
        subtitle={`#${card.id}`}
        icon={undefined}
        onClose={onClose}
        wide
        footer={
          <>
            <Button
              type="button"
              variant="neutral"
              icon="copy"
              onClick={() => navigator.clipboard?.writeText(branchName(card))}
            >
              {tr("Copiar branch")}
            </Button>
            <Button type="button" variant="neutral" icon="user" onClick={() => setReassign(true)}>
              {tr("Reatribuir dono")}
            </Button>
            <Button type="button" variant="ghost" className="ml-auto" onClick={onClose}>
              {tr("Fechar")}
            </Button>
          </>
        }
      >
        <div className="mb-2 flex items-center gap-2">
          <TypeChip type={card.type} />
          <span className="font-mono text-xs text-text-2">#{card.id}</span>
        </div>
        <div className="card-details-grid">
          {rows.map(([k, v]) => (
            <div key={k} className="card-details-row">
              <span className="card-details-key">{k}</span>
              <span className="card-details-val">{v}</span>
            </div>
          ))}
        </div>
      </Dialog>
      {reassign && (
        <ReassignOwnerDialog pid={pid} cardId={card.id} summary={summary} onClose={() => setReassign(false)} />
      )}
    </>
  );
}
