import { ActionBar } from "../../../shared/ui/ds/action-bar.tsx";
import { RejectDialog } from "./RejectDialog.tsx";
import { useCardDecisionBar } from "./card-decision-bar.tsx";
import type { ScreenProps } from "./screen-props.ts";
import type { Screen } from "../../../domain/card.ts";

export function CardActionBar(props: ScreenProps & { screen: Screen }) {
  const bar = useCardDecisionBar(props);

  if (!bar.showBar) return null;

  return (
    <div className="hidden lg:block">
      <ActionBar tone={bar.tone} icon={bar.icon} message={bar.msg} sub={bar.sub}>
        {bar.actions}
      </ActionBar>
      {bar.rejecting && (
        <RejectDialog
          pid={props.pid}
          card={props.card}
          targets={bar.approveTargets}
          andRun={bar.andRun}
          onClose={() => bar.setRejecting(false)}
        />
      )}
    </div>
  );
}
