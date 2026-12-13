import { useEffect, useState } from "react";
import type { Project } from "../../../domain/project.ts";
import {
  focusedStep,
  pendingDecision,
  resolveScreen,
  screenOf,
  stepReachable,
  type CardDetail,
  type PhaseKey,
  type Screen,
} from "../../../domain/card.ts";
import { useQuery } from "@tanstack/react-query";
import { cardQueryOptions, summaryQueryOptions } from "../../../infrastructure/query/options.ts";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { useStudio } from "../../context.tsx";
import { RefsProvider } from "../../components/blocks.tsx";
import { href, navigate } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { LivePage } from "../live/index.ts";
import { ReviewPage } from "../review/index.ts";
import { RefineScreen } from "../Refine.tsx";
import {
  BuildScreen,
  HomologScreen,
  PlanningScreen,
  ProductionScreen,
  PromptsScreen,
  QualityScreen,
} from "../screens.tsx";
import { CardActionBar } from "./CardActionBar.tsx";
import { CardErrorState } from "./CardErrorState.tsx";
import { CardHeader } from "./CardHeader.tsx";
import { CardLoadingState } from "./CardLoadingState.tsx";
import { CardMetrics } from "./CardMetrics.tsx";
import type { ScreenProps } from "./screen-props.ts";

export function CardJourneyPage({
  project,
  cardId,
  screen,
  step,
  review,
  live,
}: {
  project: Project;
  cardId: string;
  screen: Screen | null;
  step: PhaseKey | null;
  review?: { section: string | null; layer: string | null; file: string | null };
  live?: boolean;
}) {
  const studio = useStudio();
  const pid = project.id;
  const cardQ = useQuery(cardQueryOptions(studio.api, pid, cardId));
  const summaryQ = useQuery(summaryQueryOptions(studio.api, pid));
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => studio.watch(pid, cardId), [pid, cardId, studio]);

  if (cardQ.isLoading && !cardQ.data) return <CardLoadingState cardId={cardId} />;
  if (cardQ.isError || !cardQ.data) {
    return <CardErrorState cardId={cardId} onRetry={() => void cardQ.refetch()} />;
  }

  const card = cardQ.data;
  const decision = pendingDecision(card);
  const current: Screen = resolveScreen(card, screen, decision?.screen ?? screenOf(card.phase));
  const here = !!decision && decision.screen === current;
  const focus = focusedStep(card, current, step);
  const view = review ? "review" : live ? "live" : "etapas";
  const props: ScreenProps = {
    pid,
    card,
    decision,
    here,
    selected,
    setSelected,
    step: focus,
    root: project.path,
  };

  return (
    <RefsProvider pid={pid} card={card.id} adrs={card.adrs}>
      <div className="card-page">
        <CardHeader
          pid={pid}
          card={card}
          step={review || live ? null : focus}
          view={review ? "review" : live ? "live" : "etapas"}
          summary={summaryQ.data}
        />
        <div className="card-page-body">
          {review && <ReviewPage pid={pid} card={card} at={review} />}
          {live && <LivePage project={project} card={card} />}
          {!review && !live && <CardMetrics card={card} screen={current} />}
          {!review && !live && current === "specify" && <RefineScreen {...props} />}
          {!review && !live && current === "plan" && <PlanningScreen {...props} />}
          {!review && !live && current === "prompts" && <PromptsScreen {...props} />}
          {!review && !live && current === "implement" && <BuildScreen {...props} />}
          {!review && !live && current === "quality" && <QualityScreen {...props} />}
          {!review && !live && (current === "homolog" || current === "production") && (
            <ReleaseSwitch pid={pid} card={card} current={current} />
          )}
          {!review && !live && current === "homolog" && <HomologScreen {...props} />}
          {!review && !live && current === "production" && <ProductionScreen {...props} />}
        </div>
        {!live && view === "etapas" && <CardActionBar {...props} screen={current} />}
      </div>
    </RefsProvider>
  );
}

function ReleaseSwitch({ pid, card, current }: { pid: string; card: CardDetail; current: Screen }) {
  const open = (k: PhaseKey) => card.phases.some((p) => p.key === k && stepReachable(card, p));
  return (
    <SegGroup<Screen>
      label={t("ui.release.2")}
      value={current}
      className="mb-3.5 self-start"
      onChange={(v) => {
        if (v === "production" && !open("production")) return;
        navigate(href.card(pid, card.id, v, v as PhaseKey));
      }}
      items={[
        { k: "homolog", label: t("ui.staging") },
        {
          k: "production",
          label: t("ui.production"),
          title: open("production") ? undefined : t("ui.after.staging.is.validated.2"),
        },
      ]}
    />
  );
}
