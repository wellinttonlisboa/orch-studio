import { SCREENS_WITH_NEXT_STEP } from "../../components/next-step.tsx";
import { decisionLabel, documentsOf, openQuestions, type Decision, type Screen } from "../../../domain/card.ts";
import { ActionBar } from "../../../shared/ui/ds/action-bar.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Kbd } from "../../../shared/ui/ds/kbd.tsx";
import type { DsIconName } from "../../../shared/ui/icons/index.ts";
import type { StatusTone } from "../../../shared/ui/ds/tones.ts";
import { useEffect, useState, type ReactNode } from "react";
import { ADJUST_EVENT, commitDrafts } from "../../components/commit.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { href, navigate } from "../../router/index.ts";
import { t as tr } from "../../i18n/index.ts";
import { usePrefs } from "../../prefs.ts";
import type { ScreenProps } from "./screen-props.ts";
import { RejectDialog } from "./RejectDialog.tsx";

function barMeta(
  screen: Screen,
  decision: Decision | null,
  questions: number,
): { tone: StatusTone; icon: DsIconName; msg: string; sub?: string } {
  if (decision?.kind === "commit") {
    return {
      tone: "you",
      icon: "commit",
      msg: tr("Leia o diff antes de commitar"),
      sub: tr("O agente pode seguir na próxima task enquanto você decide."),
    };
  }
  if (decision?.kind === "failing-tests") {
    return { tone: "you", icon: "testtube", msg: tr(decision.reason || "Confira e decida") };
  }
  if (decision?.kind === "approve") {
    return {
      tone: "you",
      icon: questions ? "help" : screen === "prompts" ? "sparkle" : screen === "plan" ? "checks" : "check",
      msg: questions
        ? tr("Responda {n} dúvida(s) antes de aprovar", { n: questions })
        : tr(decision.reason || "Confira e decida"),
      sub: questions ? tr("Cada resposta muda o escopo ou o tamanho.") : undefined,
    };
  }
  if (decision?.kind === "verdict") {
    return {
      tone: "you",
      icon: "scale",
      msg: tr("O code review terminou; registre o veredito"),
      sub: tr("O veredito é a sua decisão sobre o card ir para homologação."),
    };
  }
  if (decision?.kind === "blocked") {
    return { tone: "bad", icon: "alert", msg: tr(decision.reason, decision.vars) };
  }
  if (screen === "homolog" || screen === "production") {
    return {
      tone: "you",
      icon: "rocket",
      msg: tr("Valide em homologação"),
      sub: tr("Depois da validação, o card segue para produção."),
    };
  }
  return { tone: "you", icon: "hand", msg: "" };
}

export function CardActionBar({ pid, card, decision, here, selected, screen }: ScreenProps & { screen: Screen }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const { autoContinue: andRun } = usePrefs();
  const [rejecting, setRejecting] = useState(false);

  const approveTargets =
    decision?.kind === "approve"
      ? screen === "prompts" && selected.length
        ? decision.targets.filter((t) => selected.includes(t))
        : decision.targets
      : decision?.kind === "failing-tests"
        ? decision.targets
        : [];
  const screenDocs = documentsOf(card, screen).map((d) => d.name);
  const questions =
    decision?.kind === "approve" ? openQuestions(card, [...new Set([...approveTargets, ...screenDocs])]) : [];

  let hide = false;
  let msg = "";
  let sub: string | undefined;
  let tone: StatusTone = "you";
  let icon: DsIconName = "hand";
  let actions: ReactNode = null;

  if (card.running || card.situation === "agent") {
    tone = "agent";
    icon = "pulse";
    msg = tr("Os agentes estão trabalhando neste card; a tela atualiza sozinha.");
    actions = (
      <>
        <Button variant="neutral" onClick={() => navigate(href.live(pid, card.id))}>
          {tr("Ver ao vivo")}
        </Button>
        <Button variant="destructive" disabled={busy === "cancel"} onClick={() => studio.cancel(pid, card.id)}>
          {tr("Parar")}
        </Button>
      </>
    );
  } else if (decision && here && (decision.kind === "approve" || decision.kind === "failing-tests")) {
    const meta = barMeta(screen, decision, questions.length);
    tone = meta.tone;
    icon = meta.icon;
    msg = meta.msg;
    sub = meta.sub;
    actions = (
      <>
        <span className="text-xs text-faint" title={tr("Muda em Configurações")}>
          {andRun ? tr("os agentes seguem depois") : tr("o card espera você depois")}
        </span>
        <Button variant="neutral" size={36} onClick={() => setRejecting(true)}>
          {tr("Devolver")}
        </Button>
        <Button
          variant="you"
          size={36}
          disabled={!!questions.length || !approveTargets.length || busy === "approve"}
          onClick={() => studio.approve(pid, card.id, approveTargets, andRun)}
        >
          {decision.kind === "failing-tests"
            ? tr("Seguir com os casos falhando")
            : approveTargets.length > 1
              ? tr("Aprovar {n}", { n: approveTargets.length })
              : tr("Aprovar")}
          <Kbd>⌘↵</Kbd>
        </Button>
      </>
    );
  } else if (decision?.kind === "commit" && here) {
    const meta = barMeta(screen, decision, 0);
    tone = meta.tone;
    icon = meta.icon;
    msg = tr("Leia o diff de {what}: commite, ou peça um ajuste ao agente antes.", { what: card.commit?.scope ?? "" });
    sub = meta.sub;
    actions = (
      <>
        <span className="text-xs text-faint" title={tr("Muda em Configurações")}>
          {andRun ? tr("os agentes seguem depois") : tr("o card espera você depois")}
        </span>
        <Button variant="neutral" size={36} onClick={() => window.dispatchEvent(new Event(ADJUST_EVENT))}>
          {tr("Pedir ajuste")}
        </Button>
        <Button
          variant="you"
          size={36}
          disabled={busy === "commit"}
          onClick={() => studio.commit(pid, card.id, commitDrafts.get(card.id) ?? card.commit?.message ?? "", andRun)}
        >
          {tr("Commitar")}
          <Kbd>⌘↵</Kbd>
        </Button>
      </>
    );
  } else if (decision && !here) {
    msg = tr("Este card espera você em outra etapa: {what}.", { what: tr(decisionLabel(decision)) });
    icon = "route";
    actions = (
      <Button variant="primary" onClick={() => navigate(href.card(pid, card.id, decision.screen))}>
        {tr(decisionLabel(decision))}
      </Button>
    );
  } else if (decision?.kind === "blocked") {
    hide = true;
  } else if (card.situation === "ready" && SCREENS_WITH_NEXT_STEP.includes(screen)) {
    hide = true;
  } else if (card.situation === "ready") {
    msg = tr("Nada espera por você: os agentes podem seguir.");
    tone = "agent";
    icon = "play";
    actions = (
      <Button variant="primary" size={36} disabled={busy === "run"} onClick={() => studio.run(pid, card.id)}>
        {tr("Continuar com os agentes")}
      </Button>
    );
  } else if (card.situation === "done") {
    tone = "ok";
    icon = "check";
    msg = tr("Card em produção e fechado.");
  } else if (decision) {
    const meta = barMeta(screen, decision, 0);
    tone = meta.tone;
    icon = meta.icon;
    msg = decision.reason ? tr(decision.reason, decision.vars) : meta.msg;
    sub = meta.sub;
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
        return;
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
          targets={approveTargets}
          andRun={andRun}
          onClose={() => setRejecting(false)}
        />
      )}
    </>
  );
}
