import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { Project } from "../../../domain/project.ts";
import type { CardDetail } from "../../../domain/card.ts";
import { activities, type LiveEvent } from "../../../domain/live.ts";
import { blockNotice } from "../../../domain/card.ts";
import { liveQueryOptions } from "../../../infrastructure/query/options.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { LiveSidebar } from "./LiveSidebar.tsx";
import { LiveStatusStrip } from "./LiveStatusStrip.tsx";
import { LiveTranscript } from "./LiveTranscript.tsx";

const NO_LIVE: LiveEvent[] = [];

export function LivePage({ project, card }: { project: Project; card: CardDetail }) {
  const studio = useStudio();
  const pid = project.id;
  const connected = useStudioState((s) => s.connected);
  const busy = useStudioState((s) => s.busy);
  const streamItems = useStudioState((s) => (s.live[card.id] as LiveEvent[] | undefined) ?? NO_LIVE);
  const liveQ = useQuery(liveQueryOptions(studio.api, pid, card.id));
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    void studio.loadLive(pid, card.id);
  }, [pid, card.id, studio]);

  const items = useMemo(() => {
    const fromQuery = (liveQ.data?.items ?? []) as LiveEvent[];
    return streamItems.length >= fromQuery.length ? streamItems : fromQuery;
  }, [streamItems, liveQ.data]);

  const acts = useMemo(() => activities(items), [items]);
  const index = picked ?? Math.max(0, acts.length - 1);
  const act = acts[index];
  const running = card.running || card.situation === "agent" || !!liveQ.data?.running;
  const live = running && index === acts.length - 1 && !act?.result;
  const tools = act?.events.filter((e) => e.event === "tool").length ?? 0;

  useEffect(() => {
    setPicked(null);
  }, [acts.length]);

  if (liveQ.isError && !items.length) {
    const msg = liveQ.error instanceof Error ? liveQ.error.message : String(liveQ.error);
    return (
      <EmptyState icon="alert" title={tr("Não deu para carregar a execução")} text={msg}>
        <Button variant="primary" onClick={() => void liveQ.refetch()}>
          {tr("Tentar de novo")}
        </Button>
      </EmptyState>
    );
  }

  if ((liveQ.isLoading || liveQ.isFetching) && !items.length && !liveQ.isError) {
    return (
      <div className="live-stack live-stack--loading">
        <Skeleton className="h-16 rounded-2xl" />
        <div className="live-layout">
          <Skeleton className="min-h-[380px] rounded-2xl" />
          <Skeleton className="min-h-[380px] rounded-2xl" />
        </div>
      </div>
    );
  }

  const lastWords =
    act?.events
      .filter((e) => e.event === "result" || e.event === "text")
      .slice(-2)
      .map((e) => String(e.text ?? ""))
      .join("\n") ?? "";
  const notice = running
    ? null
    : blockNotice(
        { blocked: card.blocked ?? (act?.result && !act.result.ok ? lastWords : null), workflow: card.workflow },
        lastWords,
      );
  const limitNotice = notice?.kind === "limit" ? notice : null;

  const empty = !items.length && !act;

  return (
    <div className="live-stack">
      {!connected && (
        <div className="live-offline" role="status">
          <span className="live-pulse-dot live-pulse-dot--muted" aria-hidden />
          <span>
            {tr("Sem conexão ao vivo")} — {tr("As atualizações voltam quando a conexão SSE restabelecer.")}
          </span>
        </div>
      )}
      {empty ? (
        <EmptyState
          icon="pulse"
          title={tr("Nenhuma execução ainda")}
          text={tr("Quando os agentes rodarem, cada passo aparece aqui em tempo real.")}
        >
          <Button variant="primary" icon="play" disabled={busy === "run"} onClick={() => void studio.run(pid, card.id)}>
            {tr("Continuar com os agentes")}
          </Button>
        </EmptyState>
      ) : (
        <>
          <LiveStatusStrip pid={pid} card={card} act={act} live={live} tools={tools} />
          <div className="live-layout">
            <LiveTranscript act={act} live={live} pid={pid} root={project.path} limit={limitNotice} />
            <LiveSidebar
              pid={pid}
              root={project.path}
              card={card}
              items={items}
              actIndex={index}
              onPickActivity={setPicked}
              liveNow={live}
            />
          </div>
        </>
      )}
    </div>
  );
}
