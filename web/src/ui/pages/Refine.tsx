// Refinement as a guided task: answer the open questions one at a time, then review what matters and approve.
// The full feature.md stays one click away (reader or editor), but the screen shows only what needs doing.
import { t as tr } from "../i18n/index.ts";
import { NextStep } from "../components/next-step.tsx";
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  blockNotice,
  criterionGist,
  documentSections,
  scenarioOf,
  traceItems,
  documentsOf,
  PHASE_LABEL,
  splitAnswer,
  type CardDetail,
  type Document,
  type Question,
  cardDir,
} from "../../domain/card.ts";
import { Empty, InlineMarkdown, Markdown } from "../components/common.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import {
  AnswerCard,
  AnswerRail,
  CriterionGist,
  CriteriaRail,
  DocumentReader,
  Item,
  SectionBody,
  sectionHolding,
  useFocusRef,
} from "../components/blocks.tsx";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { href, Link } from "../router/index.ts";
import { SizeBadge, sizeWho, type ScreenProps } from "./card/index.ts";

/** Sections a developer checks before approving a refined card; the rest is in the document. */
const REVIEW = [
  "Contexto e objetivo",
  "Regras de negócio",
  "Escopo",
  "Fora de escopo",
  "Requisitos não funcionais",
  "Checklist do requisito",
];

export function RefineScreen({ pid, card, decision, here }: ScreenProps) {
  const docs = documentsOf(card, "specify");
  const doc = docs[0];
  const [reading, setReading] = useState(false);
  const questions = card.questions.filter((q) => !doc || q.target === doc.name);
  const open = questions.filter((q) => q.status === "open");
  const running = card.running || card.situation === "agent";
  const studio = useStudio();

  const liveText = useStudioState((st) =>
    (st.live[card.id] ?? [])
      .filter((i) => i.event === "result" || i.event === "text")
      .slice(-3)
      .map((i) => String(i.text ?? ""))
      .join("\n"),
  );
  const busy = useStudioState((st) => st.busy);
  const block = card.situation === "blocked" ? blockNotice(card, liveText) : null;
  useEffect(() => {
    if (card.situation === "blocked") void studio.loadLive(pid, card.id);
  }, [card.situation, pid, card.id, studio]);
  let next: { icon: IconName; title: string; text: string; tone: string; action?: ReactElement };
  if (block) {
    next = {
      icon: block.kind === "limit" ? "hourglass" : "alert",
      tone: "bad",
      title: tr(block.title.id, block.title.vars),
      text:
        block.kind === "limit"
          ? tr("Nada se perdeu: quando o limite voltar, tente de novo e o agente continua de onde parou.")
          : block.kind === "failures"
            ? tr("Veja o que aconteceu ao vivo; depois tente de novo. Se for o caso, devolva com o que mudar.")
            : block.detail,
      action: (
        <div className="row" style={{ gap: 8 }}>
          <Link className="btn" to={href.live(pid, card.id)}>
            <Icon name="play" size={13} />
            {tr("Ver o que aconteceu")}
          </Link>
          <button className="btn primary" disabled={busy === "retry"} onClick={() => studio.retry(pid, card.id)}>
            {tr("Tentar de novo")}
          </button>
        </div>
      ),
    };
  } else if (running) {
    next = {
      icon: "spinner",
      tone: "agent",
      title: tr("O agente está refinando o card"),
      text: tr("As dúvidas e o resumo aparecem aqui assim que ele terminar."),
      action: (
        <Link className="btn" to={href.live(pid, card.id)}>
          <Icon name="play" size={13} />
          {tr("Ver ao vivo")}
        </Link>
      ),
    };
  } else if (!card.facts.refined && !open.length) {
    next = {
      icon: "play",
      tone: "",
      title: tr("O refinamento ainda não rodou"),
      text: card.facts.size.set
        ? tr("O agente vai ler o card e o contexto que você deu, e devolver as dúvidas.")
        : tr("O agente vai ler o card e o contexto que você deu, sugerir o tamanho e devolver as dúvidas."),
      action: (
        <button className="btn primary" disabled={busy === "run"} onClick={() => studio.run(pid, card.id)}>
          <Icon name="play" size={13} />
          {tr("Começar o refinamento")}
        </button>
      ),
    };
  } else if (!doc) {
    next = {
      icon: "hourglass",
      tone: "",
      title: tr("O refinamento ainda não começou"),
      text: tr("Continue com os agentes para o card ser refinado."),
    };
  } else if (open.length) {
    next = {
      icon: "question",
      tone: "you",
      title: tr("Responda {n} dúvida(s) para fechar o refinamento", { n: open.length }),
      text: tr("Cada resposta muda o escopo ou o tamanho; depois você confere o resumo e aprova."),
    };
  } else if (doc.status === "approved") {
    const now = card.phases.find((p) => p.state === "current");
    next = {
      icon: "check",
      tone: "ok",
      title: tr("Refinamento aprovado"),
      text:
        card.situation === "done"
          ? tr("O card já está em produção.")
          : now
            ? tr("O card está agora em {phase}.", { phase: tr(PHASE_LABEL[now.key]) })
            : tr("O card seguiu para a próxima etapa."),
    };
  } else if (decision && here) {
    next = {
      icon: "check",
      tone: "you",
      title: tr("Confira o resumo e aprove"),
      text: tr("Se algo não estiver certo, devolva com o motivo: o agente refaz lendo o que você escreveu."),
    };
  } else {
    next = {
      icon: "check",
      tone: "",
      title: tr("Dúvidas respondidas"),
      text: tr("Continue com os agentes para o card ser refinado de novo com as respostas."),
    };
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <NextStep pid={pid} card={card} next={next} />

      <div className="split">
        <div className="wide col" style={{ gap: 14 }}>
          {!doc ? (
            <Empty
              icon="read"
              title={tr("O refinamento ainda não começou")}
              text={tr("O agente escreve este documento quando a etapa começar.")}
            />
          ) : !card.facts.refined && !open.length ? (
            <Empty
              icon="hourglass"
              title={tr("Nada para conferir ainda")}
              text={tr("Quando o agente terminar o refinamento, aparecem aqui as dúvidas e o que conferir.")}
            />
          ) : open.length ? (
            <QuestionWizard pid={pid} card={card} questions={questions} approved={doc.status === "approved"} />
          ) : (
            <ReviewChecklist pid={pid} doc={doc} card={card} questions={questions} onRead={() => setReading(true)} />
          )}
        </div>
        <aside className="narrow col" style={{ gap: 14 }}>
          {doc && <DocumentCard pid={pid} card={card} doc={doc} onRead={() => setReading(true)} />}
          <section className="card pad col" style={{ gap: 10 }}>
            <h3 className="row" style={{ gap: 8 }}>
              <Icon name="check" size={14} />
              {tr("Critérios de aceite")}
              <span className="faint" style={{ fontWeight: 400, marginLeft: "auto", fontSize: 12 }}>
                {card.criteria.length}
              </span>
            </h3>
            {card.criteria.length > 0 && (
              <span className="faint" style={{ fontSize: 12 }}>
                {tr("O que cada critério garante:")}
              </span>
            )}
            {card.criteria.map((c, i) => (
              <div key={c.id} className="crit-mini">
                <span className="crit-n sm">{/-(\d+)$/.exec(c.id)?.[1] ?? i + 1}</span>
                <CriterionGist id={c.id} text={c.text} gist={criterionGist(c.text)} />
              </div>
            ))}
            {!card.criteria.length && (
              <span className="faint" style={{ fontSize: 12.5 }}>
                {open.length ? tr("Os critérios aparecem depois das respostas.") : tr("Ainda sem critérios.")}
              </span>
            )}
          </section>
          <SizeCard card={card} />
        </aside>
      </div>

      {reading && doc && (
        <Dialog
          wide
          title={card.type === "feature" ? tr("Card refinado") : tr("Diagnóstico")}
          subtitle={tr("{n} palavras", { n: doc.words })}
          icon={<Icon name="read" />}
          onClose={() => setReading(false)}
        >
          <DocumentReader doc={doc} card={card} pid={pid} />
        </Dialog>
      )}
    </div>
  );
}

function DocumentCard({
  pid,
  card,
  doc,
  onRead,
}: {
  pid: string;
  card: CardDetail;
  doc: Document;
  onRead: () => void;
}) {
  const studio = useStudio();
  return (
    <section className="card pad col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}>
        <Icon name="read" size={14} />
        <b style={{ fontSize: 13 }}>{card.type === "feature" ? tr("Card refinado") : tr("Diagnóstico")}</b>
        <span
          className={`chip ${doc.status === "approved" ? "ok" : card.facts.refined ? "you" : ""}`}
          style={{ marginLeft: "auto" }}
        >
          {doc.status === "approved" ? tr("aprovado") : card.facts.refined ? tr("rascunho") : tr("aguardando o agente")}
        </span>
      </div>
      <span className="faint" style={{ fontSize: 12 }}>
        {tr("Tudo o que o agente escreveu, com as suas respostas.")}
      </span>
      <div className="row" style={{ gap: 6 }}>
        <button className="btn sm" onClick={onRead}>
          <Icon name="read" size={13} />
          {tr("Ler documento")}
        </button>
        <button className="btn sm" onClick={() => studio.openInEditor(pid, `${cardDir(card)}/${doc.file}`)}>
          <Icon name="editor" size={13} />
          {tr("Abrir no editor")}
        </button>
      </div>
    </section>
  );
}

/** One question at a time: pick an option (1–9) or write another answer, Enter answers and moves on. */
export function QuestionWizard({
  pid,
  card,
  questions,
  approved,
  docLabel,
}: {
  pid: string;
  card: CardDetail;
  questions: Question[];
  approved: boolean;
  docLabel?: (target: string) => string;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const firstOpen = Math.max(
    0,
    questions.findIndex((q) => q.status === "open"),
  );
  const [index, setIndex] = useState(firstOpen);
  const [picked, setPicked] = useState<number | null>(null);
  const [other, setOther] = useState(false);
  const [typed, setTyped] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const q = questions[Math.min(index, questions.length - 1)]!;
  const answered = questions.filter((x) => x.status !== "open").length;
  const value = other ? typed.trim() : picked != null ? (q.options[picked] ?? "") : "";
  const isOpen = q.status === "open";

  useEffect(() => {
    setPicked(isOpen && q.options.length ? 0 : null);
    setOther(isOpen && !q.options.length);
    setTyped("");
  }, [q.id, isOpen, q.options.length]);
  useEffect(() => {
    if (other) area.current?.focus();
  }, [other]);

  const submit = async () => {
    if (!value || !isOpen) return;
    const ok = await studio.answer(pid, card.id, q.id, q.target, value);
    if (!ok) return;
    const after = questions.findIndex((x, i) => i > index && x.status === "open" && x.id !== q.id);
    const before = questions.findIndex((x) => x.status === "open" && x.id !== q.id);
    setIndex(after >= 0 ? after : before >= 0 ? before : index);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if (e.key === "Enter" && (!typing || e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        void submit();
        return;
      }
      if (typing || !isOpen) return;
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) {
        setPicked(n - 1);
        setOther(false);
      } else if (e.key === "0" || e.key.toLowerCase() === "o") {
        setOther(true);
      } else if (e.key === "ArrowRight" && index < questions.length - 1) setIndex(index + 1);
      else if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <section className="card wizard" aria-label={tr("Dúvidas do refinamento")}>
      <header className="wizard-head">
        <div className="row" style={{ gap: 10 }}>
          <span className="label">{tr("Dúvida {n} de {total}", { n: index + 1, total: questions.length })}</span>
          <span className="faint spacer" style={{ fontSize: 12 }}>
            {tr("{done} de {total} respondidas", { done: answered, total: questions.length })}
          </span>
        </div>
        <div className="wizard-steps" role="tablist">
          {questions.map((x, i) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={i === index}
              title={x.id}
              className={`wizard-dot ${i === index ? "on" : ""} ${x.status !== "open" ? "done" : ""}`}
              onClick={() => setIndex(i)}
            >
              {x.status !== "open" ? <Icon name="check" size={10} stroke={3.5} /> : i + 1}
            </button>
          ))}
        </div>
        <div className="wizard-bar">
          <span style={{ width: `${(answered / questions.length) * 100}%` }} />
        </div>
      </header>

      <div className="wizard-body" key={q.id}>
        <span className="mono faint" style={{ fontSize: 11.5 }}>
          {q.id}
          {docLabel ? ` · ${docLabel(q.target)}` : ""}
        </span>
        <div className="wizard-question">
          <Markdown text={q.question} />
        </div>

        {isOpen ? (
          <div className="col" style={{ gap: 8 }} role="radiogroup">
            {q.options.map((option, i) => (
              <button
                key={option}
                role="radio"
                aria-checked={!other && picked === i}
                className={`choice ${!other && picked === i ? "on" : ""}`}
                onClick={() => {
                  setPicked(i);
                  setOther(false);
                }}
              >
                <span className="kbd">{i + 1}</span>
                <span className="choice-text">
                  <Markdown text={option} />
                </span>
                {i === 0 && <span className="chip you">{tr("sugerida")}</span>}
              </button>
            ))}
            <button
              role="radio"
              aria-checked={other}
              className={`choice ${other ? "on" : ""}`}
              onClick={() => setOther(true)}
            >
              <span className="kbd">
                <Icon name="edit" size={11} />
              </span>
              <span className="choice-text muted">{q.options.length ? tr("Outra resposta") : tr("Sua resposta")}</span>
            </button>
            {other && (
              <textarea
                ref={area}
                className="input"
                rows={3}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={tr("Escreva a resposta como explicaria para o time")}
                aria-label={tr("Resposta de {id}", { id: q.id })}
              />
            )}
          </div>
        ) : (
          <AnswerCard
            answer={q.answer ?? ""}
            onChange={approved ? undefined : () => void studio.reopen(pid, card.id, q.id, q.target)}
            busy={busy === "reopen"}
          />
        )}
      </div>

      <footer className="wizard-foot">
        <button className="btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <Icon name="chevron" size={13} className="flip" />
          {tr("Voltar")}
        </button>
        <span className="faint hint">{tr("1–9 escolhe · Enter responde · ← → navega")}</span>
        {isOpen ? (
          <button className="btn primary" disabled={!value || busy === "answer"} onClick={() => void submit()}>
            {busy === "answer" ? <Icon name="spinner" size={13} className="spin" /> : null}
            {tr("Responder e seguir")}
            <span className="kbd">↵</span>
          </button>
        ) : (
          <button className="btn" disabled={index >= questions.length - 1} onClick={() => setIndex(index + 1)}>
            {tr("Próxima")}
            <Icon name="chevron" size={13} />
          </button>
        )}
      </footer>
    </section>
  );
}

/** Nothing left to answer: the few things a developer checks, each opening to what the document says. */
function ReviewChecklist({
  pid,
  doc,
  card,
  questions,
  onRead,
}: {
  pid: string;
  doc: Document;
  card: CardDetail;
  questions: Question[];
  onRead: () => void;
}) {
  const approved = doc.status === "approved";
  const sections = useMemo(() => documentSections(doc.body), [doc.body]);
  const items = REVIEW.map((title) => sections.find((s) => s.title.toLowerCase() === title.toLowerCase())).filter(
    (s): s is { title: string; text: string } => !!s && !!s.text,
  );
  const [open, setOpen] = useState<string | null>("__criteria");
  const focus = useFocusRef();
  useEffect(() => {
    if (!focus) return;
    if (focus.startsWith("CRITERION-")) setOpen("__criteria");
    else if (questions.some((q) => q.id === focus)) setOpen("__answers");
    else {
      const at = sectionHolding(items, focus);
      if (at) setOpen(at);
    }
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card col review-list">
      <header className="row" style={{ padding: "14px 18px", gap: 8 }}>
        <h3>{tr("O que conferir")}</h3>
        <button className="btn sm spacer" onClick={onRead}>
          <Icon name="read" size={13} />
          {tr("Ler o documento inteiro")}
        </button>
      </header>
      {questions.length > 0 && (
        <Item
          title={tr("Suas respostas")}
          count={questions.length}
          open={open === "__answers"}
          onToggle={() => setOpen(open === "__answers" ? null : "__answers")}
        >
          <AnswerRail pid={pid} card={card} questions={questions} locked={approved} />
        </Item>
      )}
      <Item
        title={tr("Critérios de aceite")}
        count={card.criteria.length}
        open={open === "__criteria"}
        onToggle={() => setOpen(open === "__criteria" ? null : "__criteria")}
      >
        <CriteriaRail card={card} />
        {!card.criteria.length && (
          <span className="faint" style={{ fontSize: 13 }}>
            {tr("Ainda sem critérios.")}
          </span>
        )}
      </Item>
      {items.map((s) => (
        <Item
          key={s.title}
          title={tr(s.title)}
          count={traceItems(s.text)?.length}
          open={open === s.title}
          onToggle={() => setOpen(open === s.title ? null : s.title)}
        >
          <SectionBody title={s.title} text={s.text} card={card} doc={doc} />
        </Item>
      ))}
    </section>
  );
}

/** The size, and who set it, when and why: a developer when creating the card, or the agent in the refinement. */
function SizeCard({ card }: { card: CardDetail }) {
  const d = card.facts.size;
  return (
    <section className="card pad col" style={{ gap: 8 }}>
      <div className="row" style={{ gap: 8 }}>
        <Icon name="bars" size={14} />
        <b style={{ fontSize: 13 }}>{tr("Tamanho")}</b>
        <span style={{ marginLeft: "auto" }}>
          <SizeBadge card={card} />
        </span>
      </div>
      {d.set ? (
        <>
          <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>{sizeWho(d)}</span>
          {d.reason && !d.reason.toLowerCase().startsWith("escolhido pel") && (
            <span className="faint" style={{ fontSize: 12.5 }}>
              “{d.reason}”
            </span>
          )}
        </>
      ) : (
        <span className="faint" style={{ fontSize: 12.5 }}>
          {tr(
            "Ninguém definiu ainda: o modelo sugere no refinamento e você confirma ao aprovar. Até lá o fluxo usa medium.",
          )}
        </span>
      )}
      <span className="faint" style={{ fontSize: 11.5 }}>
        {tr("O tamanho define quanto documento o card gera.")}
      </span>
    </section>
  );
}
