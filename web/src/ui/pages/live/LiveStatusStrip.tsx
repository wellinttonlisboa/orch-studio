import { modelLabel } from "../../../domain/models.ts";
import { blockNotice, decisionLabel, pendingDecision, type CardDetail } from "../../../domain/card.ts";
import type { Activity } from "../../../domain/live.ts";
import { Banner } from "../../../shared/ui/ds/banner.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { elapsed } from "../../../domain/live.ts";
import { money, t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { useNow } from "./live-shared.ts";

export function LiveStatusStrip({
  pid,
  card,
  act,
  live,
  tools,
  showStopButton = true,
}: {
  pid: string;
  card: CardDetail;
  act: Activity | undefined;
  live: boolean;
  tools: number;
  /** Phone layout puts Stop in the fixed bottom bar. */
  showStopButton?: boolean;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const now = useNow(live);
  const running = card.running || card.situation === "agent";
  const decision = pendingDecision(card);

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

  if (live && running) {
    const sub = [
      act?.skill,
      act?.task,
      act?.model ? modelLabel(act.model) : "",
      act?.started ? t("ui.for", { t: elapsed(now - act.started) }) : "",
      tools > 0 ? t("ui.action.actions", { n: tools }) : "",
      act?.result?.cost != null ? money(act.result.cost) : card.cost ? money(card.cost) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <Banner
        tone="agent"
        leading={<span className="live-pulse-dot shrink-0" aria-hidden />}
        title={t("ui.agent.working.now")}
        sub={sub}
        actions={
          showStopButton ? (
            <Button
              variant="destructive"
              icon="stop"
              disabled={busy === "cancel"}
              onClick={() => void studio.cancel(pid, card.id)}
            >
              {t("ui.stop")}
            </Button>
          ) : null
        }
      />
    );
  }

  if (!running && act?.result?.ok && decision?.kind === "commit") {
    const sub = [
      act.result.turns ? t("ui.turns", { n: String(act.result.turns) }) : "",
      act.started ? t("ui.for", { t: elapsed(Date.now() - act.started) }) : "",
      act.result.cost != null ? money(act.result.cost) : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <Banner
        tone="you"
        icon="commit"
        sub={sub}
        actions={
          <Button variant="you" icon="commit" onClick={() => navigate(href.card(pid, card.id, decision.screen))}>
            {t("ui.go.to.the.commit")}
          </Button>
        }
      >
        {card.gate?.reason ? `${t("ui.activity.finished")}: ${card.gate.reason}` : t("ui.activity.finished")}
      </Banner>
    );
  }

  if (!running && (notice || card.situation === "blocked")) {
    const limit = notice?.kind === "limit";
    return (
      <Banner
        tone="bad"
        icon="alert"
        title={notice ? t(notice.title.id, notice.title.vars) : t("ui.the.agent.stopped.with.an.error")}
        sub={limit ? t("ui.nothing.was.lost.when.the.limit") : notice?.detail || card.blockedDetail || card.blocked}
        actions={
          decision && decision.kind !== "blocked" ? (
            <Button variant="you" onClick={() => navigate(href.card(pid, card.id, decision.screen))}>
              {t(decisionLabel(decision))}
            </Button>
          ) : (
            <Button
              variant="primary"
              icon="refresh"
              disabled={busy === "retry"}
              onClick={() => void studio.retry(pid, card.id)}
            >
              {t("ui.try.again")}
            </Button>
          )
        }
      />
    );
  }

  if (!running && decision && decision.kind !== "blocked") {
    return (
      <Banner
        tone="you"
        icon="hand"
        sub={card.gate?.reason ?? undefined}
        actions={
          <Button variant="you" onClick={() => navigate(href.card(pid, card.id, decision.screen))}>
            {t(decisionLabel(decision))}
          </Button>
        }
      >
        {t(decisionLabel(decision))}
      </Banner>
    );
  }

  return null;
}
