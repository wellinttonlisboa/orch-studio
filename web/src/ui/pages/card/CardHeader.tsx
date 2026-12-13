import { useState } from "react";
import {
  cardDir,
  decisionLabel,
  pendingDecision,
  PHASE_LABEL,
  type CardDetail,
  type PhaseKey,
} from "../../../domain/card.ts";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { href, navigate } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";
import { CardJourney } from "./CardJourney.tsx";
import { CardDetailsDialog } from "./CardDetailsDialog.tsx";
import { SizeBadge } from "./SizeBadge.tsx";

type CardView = "etapas" | "live" | "review" | "files";

function situationTone(card: CardDetail): StatusTone {
  if (card.situation === "blocked") return "bad";
  if (card.situation === "you") return "you";
  if (card.situation === "agent" || card.running) return "agent";
  if (card.situation === "done") return "ok";
  return "neutral";
}

function situationLabel(card: CardDetail) {
  const decision = pendingDecision(card);
  if (decision?.kind === "blocked") return tr("Bloqueado");
  if (decision) return tr(decisionLabel(decision));
  if (card.running || card.situation === "agent") return tr("agentes trabalhando");
  return PHASE_LABEL[card.phase] ?? card.stage;
}

function ownerMeta(card: CardDetail) {
  const name = card.ownerName || card.facts.createdBy || card.owner;
  return name || null;
}

function branchName(card: CardDetail) {
  return `card/${card.id}`;
}

export function CardHeader({
  pid,
  card,
  step,
  view,
  summary,
}: {
  pid: string;
  card: CardDetail;
  step: PhaseKey | null;
  view: CardView | null;
  summary: ProjectSummary | undefined;
}) {
  const [details, setDetails] = useState(false);
  const running = card.running || card.situation === "agent";
  const nav: CardView = view ?? "etapas";
  const tone = situationTone(card);
  const sprintId = card.facts.sprint || summary?.sprint?.id;

  return (
    <header className="card-head">
      <div className="card-head-row">
        <div className="card-head-main">
          <div className="card-head-meta">
            <TypeChip type={card.type} />
            <span className="font-mono text-xs text-text-2">#{card.id}</span>
            {sprintId && <span className="text-xs text-faint">· {tr("Sprint {id}", { id: sprintId })}</span>}
            {ownerMeta(card) && (
              <span className="text-xs text-faint" title={card.owner ?? undefined}>
                · {ownerMeta(card)}
              </span>
            )}
            <SizeBadge card={card} />
            <StatusChip tone={tone}>
              {running && <DsIcon name="pulse" size={12} />}
              {situationLabel(card)}
            </StatusChip>
          </div>
          <button type="button" className="card-head-title" onClick={() => setDetails(true)}>
            {card.title}
          </button>
        </div>
        <div className="card-head-actions">
          <Button
            type="button"
            variant="neutral"
            icon="branch"
            onClick={() => navigator.clipboard?.writeText(branchName(card))}
            title={tr("Copiar branch")}
          >
            <span className="font-mono text-xs">{branchName(card)}</span>
            <DsIcon name="copy" size={13} />
          </Button>
          <SegGroup<CardView>
            label={tr("Visão do card")}
            tabs
            value={nav}
            onChange={(k) => {
              if (k === "etapas") navigate(href.card(pid, card.id));
              else if (k === "live") navigate(href.live(pid, card.id));
              else if (k === "review") navigate(href.review(pid, card.id));
              else navigate(href.files(pid, cardDir(card)));
            }}
            items={[
              { k: "etapas", label: tr("Etapas"), icon: <DsIcon name="route" size={14} /> },
              {
                k: "live",
                label: tr("Ao vivo"),
                icon: (
                  <span
                    className={running ? "card-live-dot card-live-dot--pulse" : "card-live-dot"}
                    style={{ background: running ? STATUS_TONE.agent.dot : "#52525b" }}
                  />
                ),
                bar: running ? STATUS_TONE.agent.dot : undefined,
              },
              { k: "review", label: tr("Revisão"), icon: <DsIcon name="eye" size={14} /> },
              {
                k: "files",
                label: tr("Arquivos"),
                icon: <DsIcon name="filecode" size={14} />,
              },
            ]}
          />
        </div>
      </div>
      {nav === "etapas" && <CardJourney pid={pid} card={card} step={step} />}
      {details && <CardDetailsDialog pid={pid} card={card} summary={summary} onClose={() => setDetails(false)} />}
    </header>
  );
}
