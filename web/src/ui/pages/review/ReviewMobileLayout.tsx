import type { ReactNode } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { layers, type CardReview, type Section } from "../../../domain/review.ts";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { href, navigate } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { REVIEW_NAV, ReviewContent, reviewNavBadge } from "./review-sections.tsx";
import { ReviewMobileBottomBar } from "./ReviewMobileBottomBar.tsx";
import { ReviewQueue } from "./ReviewQueue.tsx";
import { pendingDecision, type CardSummary } from "../../../domain/card.ts";
import { reviewDecisionHere } from "./review-action-helpers.ts";

type At = { section: string | null; layer: string | null; file: string | null };

function panelScroll(content: ReactNode) {
  return <div className="review-mobile-panel flex flex-col gap-3">{content}</div>;
}

function tabCount(review: CardReview, cardId: string, section: Section): number | undefined {
  const badge = reviewNavBadge(review, cardId, section);
  if (badge == null || badge === "") return undefined;
  if (typeof badge === "number") return badge;
  if (section === "guided") return layers(review).length || undefined;
  if (section === "tests") return review.tests.length || undefined;
  if (section === "history") return review.timeline.length || undefined;
  return undefined;
}

export function ReviewMobileLayout({
  pid,
  card,
  review,
  at,
  section,
  queueCards,
}: {
  pid: string;
  card: CardDetail;
  review: CardReview;
  at: At;
  section: Section;
  queueCards: CardSummary[] | undefined;
}) {
  const emptyGuided = !review.files.length && section !== "overview";
  const decision = pendingDecision(card);
  const here = reviewDecisionHere(decision);
  const showBottomBar =
    !card.running &&
    card.situation !== "agent" &&
    ((decision?.kind === "commit" && here) || (decision?.kind === "verdict" && here));

  const onTab = (key: string) => {
    navigate(href.review(pid, card.id, { s: key }), true);
  };

  const items = REVIEW_NAV.map((item) => {
    let panel: ReactNode;
    if (item.section === "guided" && !review.files.length) {
      panel = (
        <EmptyState icon="eye" title={t("ui.nothing.to.review.yet")} text={t("ui.the.guided.review.starts.once.the")}>
          <Button variant="neutral" icon="route" onClick={() => navigate(href.card(pid, card.id))}>
            {t("ui.view.stages")}
          </Button>
        </EmptyState>
      );
    } else if (emptyGuided && item.section !== "overview") {
      panel = (
        <EmptyState icon="eye" title={t("ui.nothing.to.review.yet")} text={t("ui.the.guided.review.starts.once.the")} />
      );
    } else {
      panel = <ReviewContent pid={pid} card={card} review={review} at={{ ...at, section: item.section }} mobile />;
    }
    return {
      key: item.section,
      label: t(item.label),
      count: tabCount(review, card.id, item.section),
      panel: panelScroll(panel),
    };
  });

  return (
    <div
      className="review-mobile flex flex-col gap-3 lg:hidden"
      data-testid="review-mobile"
      style={{
        paddingBottom: showBottomBar ? "calc(72px + env(safe-area-inset-bottom))" : undefined,
      }}
    >
      {queueCards && queueCards.length > 0 && <ReviewQueue pid={pid} cards={queueCards} currentCardId={card.id} />}
      <SwipeTabs
        className="review-mobile-tabs min-h-0"
        label={t("ui.review.sections")}
        value={section}
        onChange={onTab}
        mobileShell
        items={items}
      />
      <ReviewMobileBottomBar pid={pid} card={card} review={review} />
    </div>
  );
}
