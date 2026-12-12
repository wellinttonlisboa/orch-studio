import { locale, money, t as tr } from "../i18n/index.ts";
import { useEffect, useState, type ReactNode } from "react";
import { SCREENS_WITH_NEXT_STEP } from "../components/next-step.tsx";
import { Journey } from "../components/journey.tsx";
import { Segmented } from "../components/segmented.tsx";
import {
  decisionLabel,
  documentsOf,
  focusedStep,
  openQuestions,
  PHASE_LABEL,
  PHASE_SCREEN,
  pendingDecision,
  resolveScreen,
  screenOf,
  stepReachable,
  type CardDetail,
  type Decision,
  type PhaseKey,
  type Screen,
  cardDir,
} from "../../domain/card.ts";
import type { Project } from "../../domain/project.ts";
import { Dialog, Empty } from "../components/common.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { href, Link, navigate } from "../router.tsx";
import { ReviewView } from "./Review.tsx";
import { usePrefs } from "../prefs.ts";
import { LiveView } from "./Live.tsx";
import { ADJUST_EVENT, commitDrafts } from "../components/commit.tsx";
import {
  BuildScreen,
  HomologScreen,
  PlanningScreen,
  ProductionScreen,
  PromptsScreen,
  QualityScreen,
} from "./screens.tsx";
import { RefineScreen } from "./Refine.tsx";
import { RefsProvider } from "../components/blocks.tsx";

export interface ScreenProps {
  pid: string;
  card: CardDetail;
  decision: Decision | null;
  here: boolean; // the pending decision belongs to this screen
  selected: string[]; // targets chosen on this screen (prompts)
  setSelected: (t: string[]) => void;
  step: PhaseKey; // the step in focus on this screen
  root: string; // the project's folder, to show paths relative to it
}

export function CardPage({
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
  const card = useStudioState((s) => s.cards[cardId]);
  const pid = project.id;
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    void studio.loadCard(pid, cardId);
    void studio.loadBoard(pid);
    return studio.watch(pid, cardId);
  }, [pid, cardId, studio]);

  if (!card)
    return (
      <div className="page">
        <Empty fill icon="spinner" title={`Carregando ${cardId}…`} />
      </div>
    );

  const decision = pendingDecision(card);
  const current: Screen = resolveScreen(card, screen, decision?.screen ?? screenOf(card.phase));
  const here = !!decision && decision.screen === current;
  const focus = focusedStep(card, current, step);
  const props: ScreenProps = { pid, card, decision, here, selected, setSelected, step: focus, root: project.path };

  return (
    <RefsProvider pid={pid} card={card.id} adrs={(card as { adrs?: Record<string, string> }).adrs}>
      <div style={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
        <Header
          pid={pid}
          card={card}
          step={review || live ? null : focus}
          view={review ? "review" : live ? "live" : null}
        />
        <div className="page" style={{ flex: 1 }}>
          {review && <ReviewView pid={pid} card={card} at={review} />}
          {live && <LiveView project={project} card={card} />}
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
        {!live && <ActionBar {...props} screen={current} />}
      </div>
    </RefsProvider>
  );
}

function Header({
  pid,
  card,
  step,
  view,
}: {
  pid: string;
  card: CardDetail;
  step: PhaseKey | null;
  view: "review" | "live" | null;
}) {
  const reviewing = view === "review";
  const running = card.running || card.situation === "agent";
  const studio = useStudio();
  const decision = pendingDecision(card);
  return (
    <div className="card-head">
      <div className="row" style={{ alignItems: "flex-start", gap: 16 }}>
        <div className="col" style={{ gap: 8, flex: "1 1 520px", minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <span className="badge mono">{card.id}</span>
            <span className={`badge type ${card.type}`}>
              <Icon
                name={card.type === "feature" ? "sparkle" : card.type === "bug" ? "bug" : "bolt"}
                size={10}
                stroke={2.4}
              />
              {card.type}
            </span>
            <SizeBadge card={card} />
            <button
              type="button"
              className="badge branch"
              title={tr("Copiar branch")}
              onClick={() =>
                navigator.clipboard?.writeText(`${card.type === "feature" ? "feature" : "fix"}/${card.id}`)
              }
            >
              <Icon name="branch" size={11} />
              <span className="mono">
                {card.type === "feature" ? "feature" : "fix"}/{card.id}
              </span>
              <Icon name="copy" size={10} />
            </button>
            {card.running && (
              <span className="chip agent row" style={{ gap: 6 }}>
                <Icon name="spinner" size={11} className="spin" />
                {tr("agentes trabalhando")}
              </span>
            )}
            {decision &&
              (decision.kind === "blocked" ? (
                <span
                  className="chip bad row"
                  style={{ gap: 5 }}
                  data-hint={tr("Bloqueado")}
                  data-hint-sub={tr(decision.reason, decision.vars)}
                >
                  <Icon name="alert" size={11} stroke={2.4} />
                  {tr("Bloqueado")}
                </span>
              ) : (
                <span className="chip you">{tr(decisionLabel(decision))}</span>
              ))}
          </div>
          <h1 style={{ lineHeight: 1.2 }}>{card.title}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="view-switch" role="tablist" aria-label={tr("Visão do card")}>
            <Link role="tab" aria-selected={!view} className={!view ? "on" : ""} to={href.card(pid, card.id)}>
              <Icon name="read" />
              {tr("Etapas")}
            </Link>
            <Link
              role="tab"
              aria-selected={view === "live"}
              className={`${view === "live" ? "on" : ""} ${running ? "live-btn" : ""}`}
              to={href.live(pid, card.id)}
            >
              <span
                className={`dot ${running ? "pulse" : ""}`}
                style={{ background: running ? "var(--agent)" : "#52525b" }}
              />
              {tr("Ao vivo")}
            </Link>
            <Link role="tab" aria-selected={reviewing} className={reviewing ? "on" : ""} to={href.review(pid, card.id)}>
              <Icon name="code" />
              {tr("Revisão")}
            </Link>
          </div>
          <Link
            className="btn"
            to={href.files(pid, cardDir(card))}
            data-hint={tr("Arquivos do card")}
            data-hint-sub={cardDir(card)}
          >
            <Icon name="nav-files" />
            {tr("Arquivos")}
          </Link>
        </div>
      </div>
      <Journey pid={pid} card={card} step={step} />
    </div>
  );
}

/** The size as a badge; while nobody set it, it says so instead of showing the default the flow falls back to. */
export function SizeBadge({ card }: { card: CardDetail }) {
  const d = card.facts.size;
  if (!d.set) {
    return (
      <span
        className="badge size pending"
        title={tr("O modelo define o tamanho no refinamento; até lá o fluxo usa medium")}
      >
        <Icon name="bars" size={10} stroke={2.4} />
        {tr("tamanho a definir")}
      </span>
    );
  }
  return (
    <span className="badge size" title={sizeWho(d)}>
      <Icon name="bars" size={10} stroke={2.4} />
      {card.size}
    </span>
  );
}

export function sizeWho(d: CardDetail["facts"]["size"]): string {
  const when =
    d.at && !Number.isNaN(Date.parse(d.at))
      ? new Date(d.at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })
      : "";
  if (d.by === "developer")
    return [tr("Escolhido por {who} ao criar o card", { who: d.who || tr("um desenvolvedor") }), when]
      .filter(Boolean)
      .join(" · ");
  if (d.by === "agent")
    return [tr("Sugerido pelo agente {skill}", { skill: d.who }), d.model ?? "", when].filter(Boolean).join(" · ");
  if (d.by === "document") return tr("Escrito direto no documento, antes de o agente rodar");
  return "";
}

function ActionBar({ pid, card, decision, here, selected, screen }: ScreenProps & { screen: Screen }) {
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
  // Every document of this screen counts: an open question in the analysis or the
  // test plan holds the approval of the plan too, since the answers feed all of them.
  const screenDocs = documentsOf(card, screen).map((d) => d.name);
  const questions =
    decision?.kind === "approve" ? openQuestions(card, [...new Set([...approveTargets, ...screenDocs])]) : [];

  let left = "";
  let actions: ReactNode = null;
  let hide = false;
  if (card.running || card.situation === "agent") {
    left = tr("Os agentes estão trabalhando neste card; a tela atualiza sozinha.");
    actions = (
      <>
        <Link className="btn" to={href.live(pid, card.id)}>
          <Icon name="play" size={13} />
          {tr("Ver ao vivo")}
        </Link>
        <button className="btn danger" disabled={busy === "cancel"} onClick={() => studio.cancel(pid, card.id)}>
          <Icon name="stop" size={13} />
          {tr("Parar")}
        </button>
      </>
    );
  } else if (decision && here && (decision.kind === "approve" || decision.kind === "failing-tests")) {
    left = questions.length
      ? tr("Responda {n} dúvida(s) antes de aprovar", { n: questions.length })
      : tr(decision.reason || "Confira e decida");
    actions = (
      <>
        <span className="faint auto-hint" title={tr("Muda em Configurações")}>
          <Icon name={andRun ? "play" : "hourglass"} size={12} />
          {andRun ? tr("os agentes seguem depois") : tr("o card espera você depois")}
        </span>
        <button
          className="btn lg"
          onClick={() => setRejecting(true)}
          title={tr("Devolve a etapa ao agente com o seu motivo")}
        >
          <Icon name="chevron" size={13} className="flip" />
          {tr("Devolver")}
        </button>
        <button
          className="btn primary lg"
          disabled={!!questions.length || !approveTargets.length || busy === "approve"}
          title={questions.length ? tr("Responda {n} dúvida(s) antes de aprovar", { n: questions.length }) : undefined}
          onClick={() => studio.approve(pid, card.id, approveTargets, andRun)}
        >
          {decision.kind === "failing-tests"
            ? tr("Seguir com os casos falhando")
            : approveTargets.length > 1
              ? tr("Aprovar {n}", { n: approveTargets.length })
              : tr("Aprovar")}
          <span className="kbd">⌘↵</span>
        </button>
      </>
    );
  } else if (decision?.kind === "commit" && here) {
    left = tr("Leia o diff de {what}: commite, ou peça um ajuste ao agente antes.", { what: card.commit?.scope ?? "" });
    actions = (
      <>
        <span className="faint auto-hint" title={tr("Muda em Configurações")}>
          <Icon name={andRun ? "play" : "hourglass"} size={12} />
          {andRun ? tr("os agentes seguem depois") : tr("o card espera você depois")}
        </span>
        <button className="btn lg" onClick={() => window.dispatchEvent(new Event(ADJUST_EVENT))}>
          <Icon name="chat" size={13} />
          {tr("Pedir ajuste")}
        </button>
        <button
          className="btn primary lg"
          disabled={busy === "commit"}
          onClick={() => studio.commit(pid, card.id, commitDrafts.get(card.id) ?? card.commit?.message ?? "", andRun)}
        >
          <Icon name="commit" size={13} />
          {tr("Commitar")}
          <span className="kbd">⌘↵</span>
        </button>
      </>
    );
  } else if (decision && !here) {
    left = tr("Este card espera você em outra etapa: {what}.", { what: tr(decisionLabel(decision)) });
    actions = (
      <Link className="btn primary" to={href.card(pid, card.id, decision.screen)}>
        {tr(decisionLabel(decision))}
      </Link>
    );
  } else if (decision?.kind === "blocked") {
    hide = true; // the next step above already says why and has Try again
  } else if (card.situation === "ready" && SCREENS_WITH_NEXT_STEP.includes(screen)) {
    hide = true; // the next step above has Continue with the agents
  } else if (card.situation === "ready") {
    left = tr("Nada espera por você: os agentes podem seguir.");
    actions = (
      <button className="btn primary lg" disabled={busy === "run"} onClick={() => studio.run(pid, card.id)}>
        <Icon name="play" size={13} />
        {tr("Continuar com os agentes")}
      </button>
    );
  } else if (card.situation === "done") {
    left = tr("Card em produção e fechado.");
  } else {
    left = decision ? tr(decision.reason, decision.vars) : "";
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
  return (
    <>
      <div className="actionbar">
        <span className="faint" style={{ fontSize: 12.5, flex: "1 1 300px" }}>
          {left}
        </span>
        <div className="row" style={{ gap: 8 }}>
          {actions}
        </div>
      </div>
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

/** Release is one step with two screens: homologação, then produção. */
function ReleaseSwitch({ pid, card, current }: { pid: string; card: CardDetail; current: Screen }) {
  const open = (k: PhaseKey) => card.phases.some((p) => p.key === k && stepReachable(card, p));
  return (
    <Segmented
      tabs
      label={tr("Release")}
      value={current}
      style={{ alignSelf: "flex-start", marginBottom: 14 }}
      onChange={(v) => navigate(href.card(pid, card.id, v, v as PhaseKey))}
      options={[
        { value: "homolog", icon: "flask", label: tr("Homologação"), disabled: !open("homolog") },
        {
          value: "production",
          icon: "rocket",
          label: tr("Produção"),
          disabled: !open("production"),
          hint: open("production") ? undefined : tr("Depois da homologação validada"),
        },
      ]}
    />
  );
}

function RejectDialog({
  pid,
  card,
  targets,
  andRun,
  onClose,
}: {
  pid: string;
  card: CardDetail;
  targets: string[];
  andRun: boolean;
  onClose: () => void;
}) {
  const studio = useStudio();
  const [target, setTarget] = useState(targets[0] ?? "");
  const [reason, setReason] = useState("");
  const send = async () => {
    if (await studio.reject(pid, card.id, target, reason.trim(), andRun)) onClose();
  };
  return (
    <Dialog
      title={tr("Devolver com motivo")}
      subtitle={tr("O agente refaz a etapa lendo o seu motivo.")}
      icon={<Icon name="arrowLeft" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost spacer" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button className="btn primary" disabled={!reason.trim() || !target} onClick={send}>
            {tr("Devolver")}
          </button>
        </>
      }
    >
      {targets.length > 1 && (
        <Segmented
          label={tr("O que volta")}
          value={target}
          onChange={setTarget}
          options={targets.map((t) => ({ value: t, label: t }))}
        />
      )}
      <textarea
        className="input"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
        placeholder={tr("O que precisa mudar, com IDs quando ajudar (CRITERION-2 não cobre período vazio…)")}
        aria-label={tr("Motivo")}
      />
    </Dialog>
  );
}
