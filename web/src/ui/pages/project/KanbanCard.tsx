import { pendingDecision, tileView, type CardSummary } from "../../../domain/card.ts";
import { kanbanKind, type KanbanKind } from "../../../domain/kanban.ts";
import { initials } from "../../../domain/profile.ts";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { relative, StepBar } from "../../components/board.tsx";
import { money, t, type I18nKey } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import type { KeyboardEvent } from "react";

const KIND_TONE: Record<KanbanKind, StatusTone> = {
  you: "you",
  bad: "bad",
  agent: "agent",
  ok: "ok",
  idle: "neutral",
};

const KIND_NAME: Record<KanbanKind, I18nKey> = {
  you: "ui.needs.you",
  bad: "ui.with.errors",
  agent: "ui.agent.running",
  ok: "ui.shipped",
  idle: "ui.idle.or.waiting",
};

function say(msg: { id: I18nKey | string; vars?: Record<string, string | number> }) {
  return t(msg.id, msg.vars);
}

export function KanbanCard({
  pid,
  card,
  ownerLabel,
  fresh,
}: {
  pid: string;
  card: CardSummary;
  ownerLabel?: string;
  fresh?: boolean;
}) {
  const kind = kanbanKind(card);
  const tone = KIND_TONE[kind];
  const strip = STATUS_TONE[tone].dot;
  const view = tileView(card);
  const decision = pendingDecision(card);
  const working = card.situation === "agent";
  const to = working
    ? href.live(pid, card.id)
    : decision && decision.kind !== "blocked"
      ? href.card(pid, card.id, decision.screen)
      : href.card(pid, card.id);
  const f = card.facts;
  const by = f.createdBy;
  const av = initials(ownerLabel ?? by, by);

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter") navigate(to);
  };

  return (
    <article
      className={`kanban-card${fresh ? " kanban-card--fresh" : ""}`}
      tabIndex={0}
      aria-label={t("ui.card.3", { id: card.id, title: card.title })}
      title={t("ui.lane", { kind: t(KIND_NAME[kind]) })}
      style={{ ["--kanban-strip" as string]: strip }}
      onClick={() => navigate(to)}
      onKeyDown={onKey}
    >
      <div className="kanban-card-top">
        <TypeChip type={card.type} />
        <span className="font-mono text-xs text-text-2">{card.id}</span>
        <span className="kanban-card-top-end">
          {working && (
            <span className="kanban-card-agent" title={t("ui.agent.working.2")}>
              <DsIcon name="bot" size={16} />
            </span>
          )}
          <span className="kanban-card-avatar" title={ownerLabel ?? by} aria-label={ownerLabel ?? by}>
            {av}
          </span>
        </span>
      </div>
      <div className="kanban-card-title">{card.title}</div>
      <div className="kanban-card-mid">
        <StepBar card={card} tone={view.tone} />
        <div className="kanban-card-status" style={{ color: STATUS_TONE[tone].ink }}>
          {kind === "you" ? (
            <StatusChip tone="you" noBar>
              {t("ui.needs.you")}
            </StatusChip>
          ) : kind === "bad" ? (
            <StatusChip tone="bad" noBar>
              {t("ui.with.errors")}
            </StatusChip>
          ) : kind === "agent" ? (
            <span className="kanban-card-pulse" aria-hidden />
          ) : (
            <span className="kanban-card-dot" style={{ background: strip }} aria-hidden />
          )}
          <span className="kanban-card-status-text">{say(view.status)}</span>
        </div>
      </div>
      <div className="kanban-card-foot">
        <span
          className="kanban-card-metric"
          title={t("ui.tests")}
          style={{ color: f.tests.total && f.tests.passed === f.tests.total ? STATUS_TONE.ok.ink : undefined }}
        >
          <DsIcon name="testtube" size={16} />
          {f.tests.total ? `${f.tests.passed}/${f.tests.total}` : "–"}
        </span>
        <span className="kanban-card-metric" title={t("ui.acceptance.criteria")}>
          <DsIcon name="target" size={16} />
          {f.criteria || "–"}
        </span>
        <span className="kanban-card-metric kanban-card-metric--grow" title={t("ui.last.activity")}>
          {relative(card.updatedAt)}
        </span>
        <span className="kanban-card-cost tabular-nums" title={t("ui.ai.cost")}>
          {money(card.cost)}
        </span>
      </div>
    </article>
  );
}
