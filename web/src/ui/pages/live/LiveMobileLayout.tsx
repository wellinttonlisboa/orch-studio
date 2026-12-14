import { useState } from "react";
import type { Project } from "../../../domain/project.ts";
import type { CardDetail } from "../../../domain/card.ts";
import type { Activity, LiveEvent } from "../../../domain/live.ts";
import type { blockNotice } from "../../../domain/card.ts";
import { SwipeTabs } from "../../../shared/ui/primitives/swipe-tabs.tsx";
import { t } from "../../i18n/index.ts";
import { LiveActivitiesPanel, LiveAgentTasksPanel, LiveTouchedFilesPanel } from "./LiveSidebar.tsx";
import { LiveMobileStopBar } from "./LiveMobileStopBar.tsx";
import { LiveStatusStrip } from "./LiveStatusStrip.tsx";
import { LiveTranscript } from "./LiveTranscript.tsx";

type Limit = ReturnType<typeof blockNotice>;

export type LiveMobileLayoutProps = {
  project: Project;
  card: CardDetail;
  pid: string;
  items: LiveEvent[];
  act: Activity | undefined;
  actIndex: number;
  onPickActivity: (i: number) => void;
  live: boolean;
  running: boolean;
  tools: number;
  limitNotice: Limit;
  connected: boolean;
};

export function LiveMobileLayout(props: LiveMobileLayoutProps) {
  const { project, card, pid, items, act, actIndex, onPickActivity, live, running, tools, limitNotice, connected } =
    props;
  const [tab, setTab] = useState("transcript");

  const tabs = [
    {
      key: "transcript",
      label: t("ui.transcript"),
      panel: <LiveTranscript act={act} live={live} pid={pid} root={project.path} limit={limitNotice} mobile />,
    },
    {
      key: "tasks",
      label: t("ui.agent.s.tasks"),
      count: undefined,
      panel: <LiveAgentTasksPanel act={act} liveNow={live} />,
    },
    {
      key: "files",
      label: t("ui.files.touched"),
      panel: <LiveTouchedFilesPanel pid={pid} root={project.path} act={act} />,
    },
    {
      key: "activities",
      label: t("ui.activities"),
      count: items.length ? undefined : 0,
      panel: (
        <LiveActivitiesPanel
          pid={pid}
          card={card}
          items={items}
          actIndex={actIndex}
          onPickActivity={(i) => {
            onPickActivity(i);
            setTab("transcript");
          }}
          liveNow={live}
        />
      ),
    },
  ];

  return (
    <div
      className="live-mobile flex flex-col gap-3 lg:hidden"
      data-testid="live-mobile"
      style={{
        paddingBottom: running ? "calc(72px + env(safe-area-inset-bottom))" : undefined,
      }}
    >
      {!connected && (
        <div className="live-offline" role="status">
          <span className="live-pulse-dot live-pulse-dot--muted" aria-hidden />
          <span>
            {t("ui.no.live.connection")} — {t("ui.live.updates.resume.when.the.sse")}
          </span>
        </div>
      )}
      <LiveStatusStrip pid={pid} card={card} act={act} live={live} tools={tools} showStopButton={false} />
      <SwipeTabs label={t("ui.live.2")} value={tab} onChange={setTab} stretch mobileShell items={tabs} />
      <LiveMobileStopBar pid={pid} card={card} running={running} />
    </div>
  );
}
