import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import type { CardDetail } from "../../../domain/card.ts";
import { sectionOf } from "../../../domain/review.ts";
import { boardQueryOptions, reviewQueryOptions } from "../../../infrastructure/query/options.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { href, navigate } from "../../router/index.ts";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { useStudio } from "../../context.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { ReviewActionBar } from "./ReviewActionBar.tsx";
import { ReviewContent } from "./review-sections.tsx";
import { ReviewMobileLayout } from "./ReviewMobileLayout.tsx";
import { ReviewNav } from "./ReviewNav.tsx";
import { ReviewQueue } from "./ReviewQueue.tsx";
import { t } from "../../i18n/index.ts";

type At = { section: string | null; layer: string | null; file: string | null };

export function ReviewPage({ pid, card, at }: { pid: string; card: CardDetail; at: At }) {
  const studio = useStudio();
  const mobile = useViewportTier() !== "desktop";
  const stamp = `${card.phase}:${card.timeline.length}:${card.workflow.activities.length}:${card.tasks.filter((t) => t.status === "done").length}`;
  const reviewQ = useQuery(reviewQueryOptions(studio.api, pid, card.id));
  useEffect(() => {
    void reviewQ.refetch();
  }, [stamp]);
  const boardQ = useQuery(boardQueryOptions(studio.api, pid));

  if (reviewQ.isError) {
    const msg = reviewQ.error instanceof Error ? reviewQ.error.message : String(reviewQ.error);
    return (
      <EmptyState icon="alert" title={t("ui.couldn.t.build.the.review")} text={msg}>
        <Button variant="primary" onClick={() => void reviewQ.refetch()}>
          {t("ui.try.again")}
        </Button>
      </EmptyState>
    );
  }

  if (reviewQ.isLoading && !reviewQ.data) {
    return (
      <div className="review-layout review-layout--loading">
        <Skeleton className="h-[260px] rounded-2xl" />
        <div className="review-kpi-skeleton">
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <Skeleton key={k} className="h-[98px] rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const review = reviewQ.data;
  if (!review) return null;

  const section = sectionOf(at.section);
  const emptyGuided = !review.files.length && section !== "overview";

  if (!review.files.length && section === "guided" && !mobile) {
    return (
      <div className="review-stack">
        {boardQ.data && <ReviewQueue pid={pid} cards={boardQ.data} currentCardId={card.id} />}
        <EmptyState icon="eye" title={t("ui.nothing.to.review.yet")} text={t("ui.the.guided.review.starts.once.the")}>
          <Button variant="neutral" icon="route" onClick={() => navigate(href.card(pid, card.id))}>
            {t("ui.view.stages")}
          </Button>
        </EmptyState>
        <ReviewActionBar pid={pid} card={card} />
      </div>
    );
  }

  if (mobile) {
    return (
      <div className="review-stack">
        <ReviewMobileLayout pid={pid} card={card} review={review} at={at} section={section} queueCards={boardQ.data} />
        <ReviewActionBar pid={pid} card={card} />
      </div>
    );
  }

  return (
    <div className="review-stack">
      {boardQ.data && <ReviewQueue pid={pid} cards={boardQ.data} currentCardId={card.id} />}
      <div className="review-layout">
        <ReviewNav pid={pid} cardId={card.id} review={review} section={section} />
        <div className="review-body">
          {emptyGuided ? (
            <EmptyState
              icon="eye"
              title={t("ui.nothing.to.review.yet")}
              text={t("ui.the.guided.review.starts.once.the")}
            />
          ) : (
            <ReviewContent pid={pid} card={card} review={review} at={at} />
          )}
        </div>
      </div>
      <ReviewActionBar pid={pid} card={card} />
    </div>
  );
}
