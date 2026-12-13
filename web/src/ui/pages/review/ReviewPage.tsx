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
import { ReviewActionBar } from "./ReviewActionBar.tsx";
import { ReviewContent } from "./review-sections.tsx";
import { ReviewNav } from "./ReviewNav.tsx";
import { ReviewQueue } from "./ReviewQueue.tsx";
import { t as tr } from "../../i18n/index.ts";

type At = { section: string | null; layer: string | null; file: string | null };

export function ReviewPage({ pid, card, at }: { pid: string; card: CardDetail; at: At }) {
  const studio = useStudio();
  const stamp = `${card.phase}:${card.timeline.length}:${card.workflow.activities.length}:${card.tasks.filter((t) => t.status === "done").length}`;
  const reviewQ = useQuery(reviewQueryOptions(studio.api, pid, card.id));
  useEffect(() => {
    void reviewQ.refetch();
  }, [stamp]);
  const boardQ = useQuery(boardQueryOptions(studio.api, pid));

  if (reviewQ.isError) {
    const msg = reviewQ.error instanceof Error ? reviewQ.error.message : String(reviewQ.error);
    return (
      <EmptyState icon="alert" title={tr("Não deu para montar a revisão")} text={msg}>
        <Button variant="primary" onClick={() => void reviewQ.refetch()}>
          {tr("Tentar de novo")}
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

  if (!review.files.length && section === "guided") {
    return (
      <div className="review-stack">
        {boardQ.data && <ReviewQueue pid={pid} cards={boardQ.data} currentCardId={card.id} />}
        <EmptyState
          icon="eye"
          title={tr("Nada para revisar ainda")}
          text={tr(
            "A revisão guiada começa quando a implementação mudar arquivos: cada task vira uma camada, com o diff, os testes e os achados dela.",
          )}
        >
          <Button variant="neutral" icon="route" onClick={() => navigate(href.card(pid, card.id))}>
            {tr("Ver as etapas")}
          </Button>
        </EmptyState>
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
              title={tr("Nada para revisar ainda")}
              text={tr(
                "A revisão guiada começa quando a implementação mudar arquivos: cada task vira uma camada, com o diff, os testes e os achados dela.",
              )}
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
