import { t } from "../../i18n/index.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";

export function CardErrorState({ cardId, onRetry }: { cardId: string; onRetry?: () => void }) {
  return (
    <div className="card-page card-page-body flex-1">
      <EmptyState
        fill
        icon="alert"
        title={t("ui.could.not.open.card", { id: cardId })}
        text={t("ui.the.orch.server.did.not.respond")}
      >
        {onRetry && (
          <Button variant="neutral" icon="refresh" onClick={onRetry}>
            {t("ui.try.again")}
          </Button>
        )}
      </EmptyState>
    </div>
  );
}
