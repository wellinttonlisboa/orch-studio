import type { CardDetail } from "../../../domain/card.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { t } from "../../i18n/index.ts";

export function LiveMobileStopBar({ pid, card, running }: { pid: string; card: CardDetail; running: boolean }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);

  if (!running) return null;

  return (
    <div
      className="live-mobile-stop-bar fixed inset-x-0 bottom-0 z-50 border-t border-line bg-rail px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden"
      role="toolbar"
      aria-label={t("ui.stop.the.agent")}
      data-testid="live-mobile-stop-bar"
    >
      <Button
        variant="neutral"
        size={36}
        className="mobile-touch w-full [&_svg]:text-bad-ink"
        icon="stop"
        disabled={busy === "cancel"}
        onClick={() => void studio.cancel(pid, card.id)}
      >
        {t("ui.stop")}
      </Button>
    </div>
  );
}
