import { locale, money, t } from "../../i18n/index.ts";
import { PHASE_LABEL, cardDir, type CardDetail } from "../../../domain/card.ts";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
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
  return t("ui.sprint.3", { id: sid });
}

function stageLine(card: CardDetail) {
  const label = PHASE_LABEL[card.phase] ?? card.phase;
  const wait =
    card.situation === "you"
      ? t("ui.need.you")
      : card.situation === "agent"
        ? t("ui.agent.2")
        : card.situation === "blocked"
          ? t("ui.blocked.2")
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
    [t("ui.size"), card.facts.size.set ? `${card.size} · ${sizeWho(card.facts.size)}` : t("ui.size.to.be.decided")],
    [t("ui.sprint"), sprintLine(card, summary)],
    [t("ui.branch"), branchName(card)],
    [t("ui.created.2"), createdLine(card)],
    [t("ui.step"), stageLine(card)],
    [t("ui.ai.cost"), `${money(card.cost)} · ${t("ui.activities.2", { n: card.facts.activities })}`],
    [t("ui.folder"), cardDir(card)],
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
          <DialogFooter
            showLeadingOnMobile
            leading={
              <>
                <Button
                  type="button"
                  variant="neutral"
                  size={36}
                  icon="copy"
                  onClick={() => navigator.clipboard?.writeText(branchName(card))}
                >
                  {t("ui.copy.branch")}
                </Button>
                <Button type="button" variant="neutral" size={36} icon="user" onClick={() => setReassign(true)}>
                  {t("ui.reassign.owner")}
                </Button>
              </>
            }
          >
            <Button type="button" variant="neutral" size={36} onClick={onClose}>
              {t("ui.close")}
            </Button>
          </DialogFooter>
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
