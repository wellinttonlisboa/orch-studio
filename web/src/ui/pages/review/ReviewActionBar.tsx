import { decisionLabel, documentsOf, openQuestions, pendingDecision, type CardDetail } from "../../../domain/card.ts";
import { ActionBar } from "../../../shared/ui/ds/action-bar.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import type { DsIconName } from "../../../shared/ui/icons/index.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { useEffect, useState, type ReactNode } from "react";
import { ADJUST_EVENT, commitDrafts } from "../../components/commit.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { href, navigate } from "../../router/index.ts";
import { t } from "../../i18n/index.ts";
import { usePrefs } from "../../prefs.ts";
import { RejectDialog } from "../card/RejectDialog.tsx";

function barMeta(
  decision: ReturnType<typeof pendingDecision>,
  questions: number,
): {
  tone: StatusTone;
  icon: DsIconName;
  msg: string;
  sub?: string;
} {
  if (decision?.kind === "commit") {
    return {
      tone: "you",
      icon: "commit",
      msg: t("ui.read.the.diff.before.committing"),
      sub: t("ui.the.agent.can.continue.on.the"),
    };
  }
  if (decision?.kind === "failing-tests") {
    return { tone: "you", icon: "testtube", msg: t(decision.reason || "Confira e decida") };
  }
  if (decision?.kind === "verdict") {
    return {
      tone: "you",
      icon: "scale",
      msg: t("ui.code.review.finished.record.the.verdict"),
      sub: t("ui.the.verdict.is.your.decision.on"),
    };
  }
  if (decision?.kind === "approve") {
    return {
      tone: "you",
      icon: questions ? "help" : "check",
      msg: questions
        ? t("ui.answer.question.before.approving.answer.questions", { n: questions })
        : t(decision.reason || "Confira e decida"),
    };
  }
  return { tone: "you", icon: "hand", msg: "" };
}

function reviewDecisionHere(decision: ReturnType<typeof pendingDecision>): boolean {
  if (!decision) return false;
  return decision.kind === "commit" || decision.kind === "verdict" || decision.kind === "failing-tests";
}

/** Barra de ação na aba Revisão: aprovar, commitar, pedir ajuste e veredito. */
export function ReviewActionBar({ pid, card }: { pid: string; card: CardDetail }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const { autoContinue: andRun } = usePrefs();
  const [rejecting, setRejecting] = useState(false);
  const decision = pendingDecision(card);
  const here = reviewDecisionHere(decision);

  const approveTargets =
    decision?.kind === "approve" ? decision.targets : decision?.kind === "failing-tests" ? decision.targets : [];
  const screenDocs = decision?.kind === "approve" ? documentsOf(card, decision.screen).map((d) => d.name) : [];
  const questions =
    decision?.kind === "approve" ? openQuestions(card, [...new Set([...approveTargets, ...screenDocs])]) : [];

  let tone: StatusTone = "you";
  let icon: DsIconName = "hand";
  let msg = "";
  let sub: string | undefined;
  let actions: ReactNode = null;
  let hide = false;

  if (card.running || card.situation === "agent") {
    hide = true;
  } else if (decision?.kind === "verdict" && here) {
    const m = barMeta(decision, 0);
    tone = m.tone;
    icon = m.icon;
    msg = m.msg;
    sub = m.sub;
    actions = (
      <>
        <Button variant="neutral" size={36} onClick={() => navigate(href.card(pid, card.id, "quality"))}>
          {t("ui.see.the.code.review")}
        </Button>
        <Button variant="you" size={36} onClick={() => navigate(href.card(pid, card.id, "quality", "verdict"))}>
          {t("ui.record.verdict")}
        </Button>
      </>
    );
  } else if (decision && here && (decision.kind === "approve" || decision.kind === "failing-tests")) {
    const m = barMeta(decision, questions.length);
    tone = m.tone;
    icon = m.icon;
    msg = m.msg;
    sub = m.sub;
    actions = (
      <>
        <span className="text-xs text-faint" title={t("ui.change.it.in.settings")}>
          {andRun ? t("ui.the.agents.carry.on.after") : t("ui.the.card.waits.for.you.after")}
        </span>
        <Button variant="neutral" size={36} onClick={() => setRejecting(true)}>
          {t("ui.ask.for.an.adjustment")}
        </Button>
        <Button
          variant="you"
          size={36}
          disabled={!!questions.length || !approveTargets.length || busy === "approve"}
          onClick={() => studio.approve(pid, card.id, approveTargets, andRun)}
        >
          {decision.kind === "failing-tests" ? t("ui.proceed.with.failing.cases") : t("ui.approve")}
          <Kbd>⌘↵</Kbd>
        </Button>
      </>
    );
  } else if (decision?.kind === "commit" && here) {
    const m = barMeta(decision, 0);
    tone = m.tone;
    icon = m.icon;
    msg = t("ui.read.the.diff.of.commit.it", {
      what: card.commit?.scope ?? "",
    });
    sub = m.sub;
    actions = (
      <>
        <span className="text-xs text-faint" title={t("ui.change.it.in.settings")}>
          {andRun ? t("ui.the.agents.carry.on.after") : t("ui.the.card.waits.for.you.after")}
        </span>
        <Button variant="neutral" size={36} onClick={() => window.dispatchEvent(new Event(ADJUST_EVENT))}>
          {t("ui.ask.for.an.adjustment")}
        </Button>
        <Button
          variant="you"
          size={36}
          disabled={busy === "commit"}
          onClick={() => studio.commit(pid, card.id, commitDrafts.get(card.id) ?? card.commit?.message ?? "", andRun)}
        >
          {t("ui.commit")}
          <Kbd>⌘↵</Kbd>
        </Button>
      </>
    );
  } else if (decision && !here) {
    msg = t("ui.this.card.is.waiting.for.you", { what: t(decisionLabel(decision)) });
    icon = "route";
    actions = (
      <Button variant="primary" onClick={() => navigate(href.card(pid, card.id, decision.screen))}>
        {t(decisionLabel(decision))}
      </Button>
    );
  } else if (card.situation === "done") {
    tone = "ok";
    icon = "check";
    msg = t("ui.card.in.production.and.closed");
  } else if (decision) {
    const m = barMeta(decision, 0);
    tone = m.tone;
    icon = m.icon;
    msg = decision.reason ? t(decision.reason, decision.vars) : m.msg;
    sub = m.sub;
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === "Enter" &&
        decision?.kind === "commit" &&
        here &&
        !(e.target as HTMLElement).closest("textarea,input")
      ) {
        e.preventDefault();
        void studio.commit(pid, card.id, commitDrafts.get(card.id) ?? card.commit?.message ?? "", andRun);
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key === "Enter" &&
        decision &&
        here &&
        approveTargets.length &&
        !questions.length
      ) {
        e.preventDefault();
        void studio.approve(pid, card.id, approveTargets, andRun);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (hide) return null;
  if (!msg && !actions) return null;

  return (
    <>
      <ActionBar tone={tone} icon={icon} message={msg} sub={sub}>
        {actions}
      </ActionBar>
      {rejecting && (
        <RejectDialog
          pid={pid}
          card={card}
          targets={approveTargets.length ? approveTargets : ["feature"]}
          andRun={andRun}
          onClose={() => setRejecting(false)}
        />
      )}
    </>
  );
}
