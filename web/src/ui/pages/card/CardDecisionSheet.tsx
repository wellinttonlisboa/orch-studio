import type { ReactNode } from "react";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { Sheet } from "../../../shared/ui/primitives/sheet.tsx";
import { QuestionCard } from "../../components/common.tsx";
import { useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import type { Screen } from "../../../domain/card.ts";
import { RejectDialog } from "./RejectDialog.tsx";
import { useCardDecisionBar } from "./card-decision-bar.tsx";
import type { ScreenProps } from "./screen-props.ts";

function sheetFooter(actions: ReactNode) {
  if (!actions) return null;
  return (
    <div className="flex w-full flex-col gap-2 [&_button]:min-h-11 [&_button]:w-full [&_span.text-xs]:hidden">{actions}</div>
  );
}

export function CardDecisionSheet({
  open,
  onOpenChange,
  screen,
  ...props
}: ScreenProps & { screen: Screen; open: boolean; onOpenChange: (open: boolean) => void }) {
  const studio = useStudio();
  const bar = useCardDecisionBar({ ...props, screen });
  const busy = studio.store.get().busy;

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("ui.decisions")}
        subtitle={props.card.title}
        icon={<DsIcon name={bar.icon} size={20} className="text-you-ink" />}
        footer={sheetFooter(bar.actions)}
      >
        <div className="flex flex-col gap-4">
          {bar.msg && (
            <p className="m-0 text-[13.5px] font-medium leading-relaxed text-you-ink">{bar.msg}</p>
          )}
          {bar.sub && <p className="m-0 text-[13px] text-muted">{bar.sub}</p>}
          {bar.questions.map((q) => (
            <QuestionCard
              key={`${q.id}-${q.document}`}
              question={q}
              busy={!!busy}
              onAnswer={(text) => void studio.answer(props.pid, props.card.id, q.id, q.document, text)}
            />
          ))}
        </div>
      </Sheet>
      {bar.rejecting && (
        <RejectDialog
          pid={props.pid}
          card={props.card}
          targets={bar.approveTargets}
          andRun={bar.andRun}
          onClose={() => bar.setRejecting(false)}
        />
      )}
    </>
  );
}