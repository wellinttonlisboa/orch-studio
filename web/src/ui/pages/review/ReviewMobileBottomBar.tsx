import { pendingDecision, type CardDetail } from "../../../domain/card.ts";
import type { CardReview } from "../../../domain/review.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { commitDrafts } from "../../components/commit.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { href, navigate } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { usePrefs } from "../../prefs.ts";
import { reviewDecisionHere } from "./review-action-helpers.ts";

export function ReviewMobileBottomBar({ pid, card, review }: { pid: string; card: CardDetail; review: CardReview }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const { autoContinue: andRun } = usePrefs();
  const decision = pendingDecision(card);
  const here = reviewDecisionHere(decision);
  const hasChanges = review.files.length > 0;

  if (card.running || card.situation === "agent") return null;

  if (decision?.kind === "commit" && here) {
    return (
      <div
        className="review-mobile-bottom-bar fixed inset-x-0 bottom-0 z-50 border-t border-line bg-rail px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden"
        role="toolbar"
        aria-label={t("ui.commit")}
        data-testid="review-mobile-commit-bar"
      >
        <Button
          variant="you"
          size={36}
          className="mobile-touch w-full shadow-[0_10px_26px_-8px_#f59e0bcc]"
          icon="commit"
          disabled={!hasChanges || busy === "commit"}
          onClick={() =>
            void studio.commit(pid, card.id, commitDrafts.get(card.id) ?? card.commit?.message ?? "", andRun)
          }
        >
          {t("ui.commit")}
        </Button>
      </div>
    );
  }

  if (decision?.kind === "verdict" && here) {
    return (
      <div
        className="review-mobile-bottom-bar fixed inset-x-0 bottom-0 z-50 flex gap-2 border-t border-line bg-rail px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden"
        role="toolbar"
        data-testid="review-mobile-verdict-bar"
      >
        <Button
          variant="neutral"
          size={36}
          className="mobile-touch flex-1"
          onClick={() => navigate(href.card(pid, card.id, "quality"))}
        >
          {t("ui.see.the.code.review")}
        </Button>
        <Button
          variant="you"
          size={36}
          className="mobile-touch flex-1"
          onClick={() => navigate(href.card(pid, card.id, "quality", "verdict"))}
        >
          {t("ui.record.verdict")}
        </Button>
      </div>
    );
  }

  return null;
}
