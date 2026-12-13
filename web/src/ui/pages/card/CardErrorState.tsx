import { t as tr } from "../../i18n/index.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";

export function CardErrorState({ cardId, onRetry }: { cardId: string; onRetry?: () => void }) {
  return (
    <div className="card-page card-page-body">
      <EmptyState
        icon="alert"
        title={tr("Não deu para abrir o card {id}", { id: cardId })}
        text={tr("O orch serve não respondeu ou o card não existe mais. Os outros cards continuam no quadro.")}
      >
        {onRetry && (
          <Button variant="neutral" icon="refresh" onClick={onRetry}>
            {tr("Tentar de novo")}
          </Button>
        )}
      </EmptyState>
    </div>
  );
}
