import type { Section } from "../../../domain/review.ts";
import { DsIcon, type DsIconName } from "../../../shared/ui/icons/index.ts";
import { href, Link } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";
import { REVIEW_NAV, reviewNavBadge } from "./review-sections.tsx";
import type { CardReview } from "../../../domain/review.ts";
import type { ReactNode } from "react";

export function ReviewNav({
  pid,
  cardId,
  review,
  section,
}: {
  pid: string;
  cardId: string;
  review: CardReview;
  section: Section;
}) {
  return (
    <nav className="review-nav" aria-label={tr("Seções da revisão")}>
      {REVIEW_NAV.map((item) => {
        const badge = reviewNavBadge(review, cardId, item.section) as ReactNode;
        const on = item.section === section;
        return (
          <Link
            key={item.section}
            to={href.review(pid, cardId, { s: item.section })}
            className={`review-nav-item ${on ? "review-nav-item--on" : ""}`}
            aria-current={on ? "page" : undefined}
          >
            <DsIcon name={item.icon} size={15} />
            <span className="flex-1">{tr(item.label)}</span>
            {badge !== null && badge !== undefined && badge !== "" && (
              <span className="review-nav-badge">{badge}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}