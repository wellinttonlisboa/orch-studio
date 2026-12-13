import { useState, type ReactNode } from "react";
import {
  decisionLabel,
  pendingDecision,
  PHASE_LABEL,
  type CardDetail,
  type PhaseKey,
  type Screen,
} from "../../../domain/card.ts";
import type { ProjectSummary } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { STATUS_TONE, type StatusTone } from "../../../shared/ui/ds/tones.ts";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SwipeTabs, type SwipeTabTone } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { href, navigate } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { useViewportTier } from "../../shell/viewport.ts";
import { CardJourney } from "./CardJourney.tsx";
import { CardDetailsDialog } from "./CardDetailsDialog.tsx";
import { SizeBadge } from "./SizeBadge.tsx";
import { CardActivityPanel } from "./CardActivityPanel.tsx";
import { CardDecisionSheet } from "./CardDecisionSheet.tsx";
import { CardFilesReadOnlyPanel } from "./CardFilesReadOnlyPanel.tsx";
import { useCardDecisionBar } from "./card-decision-bar.tsx";
import type { ScreenProps } from "./screen-props.ts";

function situationTone(card: CardDetail): StatusTone {
  if (card.situation === "blocked") return "bad";
  if (card.situation === "you") return "you";
  if (card.situation === "agent" || card.running) return "agent";
  if (card.situation === "done") return "ok";
  return "neutral";
}

function situationLabel(card: CardDetail) {
  const decision = pendingDecision(card);
  if (decision?.kind === "blocked") return t("ui.blocked.3");
  if (decision) return t(decisionLabel(decision));
  if (card.running || card.situation === "agent") return t("ui.agents.working.2");
  return t(PHASE_LABEL[card.phase] ?? card.stage);
}

function CardMobileHeader({
  pid,
  card,
  step,
  summary,
}: {
  pid: string;
  card: CardDetail;
  step: PhaseKey | null;
  summary: ProjectSummary | undefined;
}) {
  const [details, setDetails] = useState(false);
  const running = card.running || card.situation === "agent";
  const tone = situationTone(card);
  const sprintId = card.facts.sprint || summary?.sprint?.id;

  return (
    <header className="card-mobile-head">
      <div className="card-mobile-head-meta">
        <TypeChip type={card.type} />
        <span className="font-mono text-[12px] text-text-2">#{card.id}</span>
        {sprintId && <span className="text-[12px] text-faint">· {t("ui.sprint.3", { id: sprintId })}</span>}
        <SizeBadge card={card} />
        <StatusChip tone={tone}>
          {running && <DsIcon name="pulse" size={12} />}
          {situationLabel(card)}
        </StatusChip>
      </div>
      <button type="button" className="card-mobile-head-title mobile-touch" onClick={() => setDetails(true)}>
        {card.title}
      </button>
      <div className="card-mobile-view-links">
        <Button variant="neutral" size={32} className="mobile-touch" onClick={() => navigate(href.live(pid, card.id))}>
          {t("ui.live.2")}
        </Button>
        <Button
          variant="neutral"
          size={32}
          className="mobile-touch"
          onClick={() => navigate(href.review(pid, card.id))}
        >
          {t("ui.review")}
        </Button>
        <Button
          variant="neutral"
          size={32}
          className="mobile-touch"
          icon="branch"
          onClick={() => navigator.clipboard?.writeText(`card/${card.id}`)}
          title={t("ui.copy.branch")}
        >
          <span className="font-mono text-[11px]">card/{card.id}</span>
        </Button>
      </div>
      <CardJourney pid={pid} card={card} step={step} />
      {details && <CardDetailsDialog pid={pid} card={card} summary={summary} onClose={() => setDetails(false)} />}
    </header>
  );
}

function DecisionsPanel({
  card,
  bar,
  onOpenSheet,
}: {
  card: CardDetail;
  bar: ReturnType<typeof useCardDecisionBar>;
  onOpenSheet: () => void;
}) {
  const decision = pendingDecision(card);

  if (bar.hide && !decision) {
    return <p className="py-10 text-center text-[13px] text-faint">{t("ui.nothing.is.waiting.for.you.agents")}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {bar.msg && (
        <div className="rounded-[12px] border border-line-2 bg-panel p-4">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-text">
            <DsIcon name={bar.icon} size={16} style={{ color: STATUS_TONE[bar.tone].dot }} />
            {bar.msg}
          </div>
          {bar.sub && <p className="m-0 text-[12.5px] text-muted">{bar.sub}</p>}
        </div>
      )}
      {bar.questions.map((q) => (
        <p key={`${q.id}-${q.document}`} className="text-[13px] text-text-2">
          {q.question}
        </p>
      ))}
      {bar.showBar && (
        <Button variant="you" size={36} className="mobile-touch w-full" onClick={onOpenSheet}>
          {t("ui.decisions")}
        </Button>
      )}
    </div>
  );
}

export type CardDetailMobileLayoutProps = ScreenProps & {
  screen: Screen;
  summary: ProjectSummary | undefined;
  overview: ReactNode;
};

export function CardDetailMobileLayout({
  pid,
  card,
  step,
  summary,
  overview,
  screen,
  ...screenProps
}: CardDetailMobileLayoutProps) {
  const tier = useViewportTier();
  const [tab, setTab] = useState("overview");
  const [sheetOpen, setSheetOpen] = useState(false);
  const bar = useCardDecisionBar({ ...screenProps, pid, card, screen, step });
  const decision = pendingDecision(card);
  const waitingTone: SwipeTabTone | undefined = decision || card.situation === "you" ? "you" : undefined;

  const tabs = [
    {
      key: "overview",
      label: t("ui.overview"),
      panel: (
        <div className="card-mobile-overview flex flex-col gap-4" data-terminal-readonly="">
          {overview}
        </div>
      ),
    },
    {
      key: "activity",
      label: t("ui.activity.2"),
      panel: <CardActivityPanel card={card} />,
    },
    {
      key: "decisions",
      label: t("ui.decisions"),
      tone: waitingTone,
      panel: <DecisionsPanel card={card} bar={bar} onOpenSheet={() => setSheetOpen(true)} />,
    },
    {
      key: "files",
      label: t("ui.files.and.git"),
      panel: <CardFilesReadOnlyPanel pid={pid} card={card} />,
    },
  ];

  const rootClass = tier === "tablet" ? "card-mobile card-mobile--tablet" : "card-mobile";

  return (
    <div className={rootClass} data-testid="card-detail-mobile">
      <div className="card-mobile-tablet-side">
        <CardMobileHeader pid={pid} card={card} step={step} summary={summary} />
      </div>
      <div className="card-mobile-main">
        <SwipeTabs label={card.title} value={tab} onChange={setTab} stretch mobileShell items={tabs} />
      </div>

      {bar.showBar && (
        <Button
          variant="you"
          size={36}
          className="card-mobile-decisions-fab mobile-touch fixed right-4 z-30 min-h-11 shadow-[0_10px_26px_-8px_#f59e0bcc] max-lg:bottom-[calc(110px+env(safe-area-inset-bottom))] lg:hidden"
          icon="hand"
          onClick={() => setSheetOpen(true)}
        >
          {t("ui.decisions")}
        </Button>
      )}

      <CardDecisionSheet
        {...screenProps}
        pid={pid}
        card={card}
        screen={screen}
        step={step}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </div>
  );
}
