import type { ReactNode } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { layers, sectionOf, seenLayers, type CardReview, type Section } from "../../../domain/review.ts";
import { money } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import type { DsIconName } from "../../../shared/ui/icons/index.ts";
import { Costs } from "./review-costs.tsx";
import { Guided } from "./review-guided.tsx";
import { History } from "./review-history.tsx";
import { Overview } from "./review-overview.tsx";
import { Tests } from "./review-tests-section.tsx";
import { TraceSection } from "./ReviewTrace.tsx";

export const REVIEW_NAV: { section: Section; label: string; icon: DsIconName }[] = [
  { section: "overview", label: "ui.overview", icon: "grid" },
  { section: "guided", label: "ui.guided.review", icon: "layers" },
  { section: "tests", label: "ui.tests", icon: "testtube" },
  { section: "trace", label: "ui.traceability", icon: "route" },
  { section: "history", label: "ui.timeline", icon: "history" },
  { section: "costs", label: "ui.costs", icon: "coin" },
];

type At = { section: string | null; layer: string | null; file: string | null };

export function reviewNavBadge(review: CardReview, cardId: string, section: Section): ReactNode {
  switch (section) {
    case "guided": {
      const total = layers(review).length;
      if (!total) return null;
      const done = layers(review).filter((l) => seenLayers(cardId).has(l.id)).length;
      return `${done}/${total}`;
    }
    case "tests":
      return review.tests.length || null;
    case "history":
      return review.timeline.length || null;
    case "costs":
      return review.costs.summary.cost ? money(review.costs.summary.cost) : null;
    default:
      return null;
  }
}

export function ReviewContent({
  pid,
  card,
  review,
  at,
  mobile,
}: {
  pid: string;
  card: CardDetail;
  review: CardReview;
  at: At;
  mobile?: boolean;
}) {
  const section = sectionOf(at.section);
  const go = (s: Section, more: { layer?: string; file?: string } = {}) =>
    navigate(href.review(pid, card.id, { s, ...more }));

  return (
    <>
      {section === "overview" && <Overview review={review} go={go} mobile={mobile} />}
      {section === "guided" && (
        <Guided pid={pid} card={card} review={review} layerId={at.layer} file={at.file} mobile={mobile} />
      )}
      {section === "tests" && <Tests review={review} />}
      {section === "trace" && <TraceSection pid={pid} cardId={card.id} review={review} />}
      {section === "history" && <History review={review} />}
      {section === "costs" && <Costs review={review} />}
    </>
  );
}
