import { locale, t as tr } from "../../i18n/index.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { WORD, WORD_ICON } from "../../words.ts";
import { Segmented } from "../../components/segmented.tsx";
import type { CardType, Size } from "../../../domain/card.ts";
import { Dialog, Field, Markdown } from "../../components/common.tsx";
import type { TrackerCard } from "../../../application/ports.ts";
import { openSprints, sprintLabel, type SprintReport, type Sprints } from "../../../domain/sprint.ts";
import { SprintDialog } from "../../components/sprints.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { usePrefs } from "../../prefs.ts";
import { Icon, type IconName } from "../../icons.tsx";
import { href, navigate } from "../../router/index.ts";

export function NewCardDialog({
  pid,
  sprint: wanted = null,
  onClose,
}: {
  pid: string;
  sprint?: string | null;
  onClose: () => void;
}) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<CardType>("feature");
  const [severity, setSeverity] = useState("auto");
  const [cardSize, setCardSize] = useState<"auto" | Size>("auto");
  const { startOnCreate: start } = usePrefs();
  const [sprints, setSprints] = useState<Sprints | null>(null);
  const [sprint, setSprint] = useState("");
  const [source, setSource] = useState<"tracker" | "write">("tracker");
  const [lookup, setLookup] = useState<{
    state: "idle" | "busy" | "done" | "error";
    card?: TrackerCard;
    error?: string;
  }>({ state: "idle" });
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const types: { key: CardType; label: string; text: string; icon: IconName }[] = [
    { key: "feature", label: "Feature", text: "Algo novo para o usuário", icon: "sparkle" },
    { key: "bug", label: "Bug", text: "Defeito sem urgência", icon: "bug" },
    { key: "hotfix", label: "Hotfix", text: "Produção parada ou dado em risco", icon: "bolt" },
  ];
  const path = journey(type, "medium");
  const size = files.reduce((n, f) => n + f.size, 0);
  const tooBig = size > 20 * 1024 * 1024;

  useEffect(() => {
    studio.api
      .sprints(pid)
      .then((all) => {
        setSprints(all);
        const open = openSprints(all);
        setSprint(open.find((s) => s.id === wanted)?.id ?? all.current ?? open[0]?.id ?? "");
      })
      .catch(() => setSprints({ current: null, next: { id: "1", start: "", days: 10 }, sprints: [] }));
  }, [pid]);
  const sprintCreated = (all: Sprints) => {
    setSprints(all);
    setSprint(all.current ?? openSprints(all)[0]?.id ?? "");
  };

  const fetchCard = async () => {
    if (!id.trim()) return;
    setLookup({ state: "busy" });
    try {
      const card = await studio.api.trackerCard(pid, id.trim());
      setLookup({ state: "done", card });
      if (card.found && card.title && !title.trim()) setTitle(card.title);
      if (card.found && (card.type === "feature" || card.type === "bug" || card.type === "hotfix")) setType(card.type);
    } catch (e) {
      setLookup({ state: "error", error: e instanceof Error ? e.message : String(e) });
    }
  };
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((now) => [
      ...now,
      ...Array.from(list).filter((f) => !now.some((n) => n.name === f.name && n.size === f.size)),
    ]);
  };
  const create = async () => {
    const attachments = await Promise.all(files.map(async (f) => ({ name: f.name, data: await toBase64(f) })));
    const created = await studio.createCard(pid, {
      id: id.trim(),
      title: title.trim(),
      type,
      start,
      severity: type === "feature" ? undefined : severity,
      size: type === "feature" && cardSize !== "auto" ? cardSize : undefined,
      sprint: sprint || undefined,
      description: description.trim() || undefined,
      attachments: attachments.length ? attachments : undefined,
    });
    if (!created) return;
    // started: follow the agents on the card; not started: back to the board, with the new card highlighted
    navigate(start ? href.card(pid, created.id) : `${href.home(pid)}?created=${encodeURIComponent(created.id)}`, true);
  };

  return (
    <Dialog
      title={tr("Novo card")}
      icon={<Icon name="plus" />}
      onClose={onClose}
      wide
      subtitle={tr("Um card vai do refinamento até produção. Os agentes fazem o trabalho; você decide em cada etapa.")}
      footer={
        <>
          <span className="faint" style={{ fontSize: 12 }}>
            {start
              ? tr("Os agentes começam o refinamento assim que o card for criado.")
              : tr("O card fica criado, esperando você começar.")}
          </span>
          <button className="btn ghost spacer" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button
            className="btn primary"
            disabled={!id.trim() || !title.trim() || !sprint || tooBig || busy === "create"}
            onClick={create}
          >
            <Icon name="play" size={13} />
            {start ? tr("Criar e começar") : tr("Criar card")}
          </button>
        </>
      }
    >
      <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-end" }}>
        <Field label={tr("Card no tracker")}>
          <input
            className="input mono"
            value={id}
            onChange={(e) => {
              setId(e.target.value.toUpperCase());
              setLookup({ state: "idle" });
            }}
            placeholder="PROJ-7"
            autoFocus
          />
        </Field>
        <div style={{ flex: 1 }}>
          <Field label={tr("Título")}>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr("O que muda, em poucas palavras")}
            />
          </Field>
        </div>
      </div>
      <div className="col" style={{ gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{tr("Tipo")}</span>
        <div className="grid-3">
          {types.map((t) => (
            <button
              key={t.key}
              className={`type-choice ${type === t.key ? "on" : ""} ${t.key}`}
              onClick={() => setType(t.key)}
              aria-pressed={type === t.key}
            >
              <span className={`type-mark ${t.key}`}>
                <Icon name={t.icon} size={13} stroke={2.2} />
              </span>
              <span className="col" style={{ gap: 2, alignItems: "flex-start" }}>
                <b style={{ fontSize: 13 }}>{tr(t.label)}</b>
                <span className="muted" style={{ fontSize: 12 }}>
                  {tr(t.text)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
      {type === "feature" ? (
        <ChoiceRow
          label={tr("Tamanho")}
          hint={
            cardSize === "auto" ? tr("O agente sugere no refinamento, pelo que o card pede") : tr(SIZE_HINT[cardSize])
          }
          value={cardSize}
          onChange={(v) => setCardSize(v as "auto" | Size)}
          options={[
            ["auto", tr("O modelo escolhe")],
            ["small", "small"],
            ["medium", "medium"],
            ["large", "large"],
          ]}
        />
      ) : (
        <ChoiceRow
          label={tr("Severidade")}
          hint={tr(SEVERITY_HINT[severity] ?? "")}
          value={severity}
          onChange={setSeverity}
          options={[
            ["auto", tr("O modelo escolhe")],
            ["S1", "S1"],
            ["S2", "S2"],
            ["S3", "S3"],
            ["S4", "S4"],
          ]}
        />
      )}
      <SprintRow pid={pid} sprints={sprints} value={sprint} onChange={setSprint} onCreated={sprintCreated} />

      <div className="context-box">
        <div className="row" style={{ gap: 10 }}>
          <div className="col" style={{ gap: 2, flex: 1 }}>
            <b style={{ fontSize: 13 }}>{tr("Contexto para o refinamento")}</b>
            <span className="faint" style={{ fontSize: 12 }}>
              {tr("Quanto mais o agente souber, menos dúvidas ele devolve.")}
            </span>
          </div>
          <Segmented
            label={tr("De onde vem o card")}
            value={source}
            onChange={setSource}
            options={[
              { value: "tracker", icon: "search", label: tr("Buscar no tracker") },
              { value: "write", icon: "edit", label: tr("Escrever ou anexar") },
            ]}
          />
        </div>

        {source === "tracker" ? (
          <div className="col" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn"
                disabled={!id.trim() || lookup.state === "busy"}
                onClick={fetchCard}
              >
                <Icon
                  name={lookup.state === "busy" ? "spinner" : "search"}
                  size={13}
                  className={lookup.state === "busy" ? "spin" : undefined}
                />
                {id.trim() ? tr("Buscar {id}", { id: id.trim() }) : tr("Digite o card para buscar")}
              </button>
              <span className="faint" style={{ fontSize: 12 }}>
                {tr("Traz título, tipo e descrição; o agente também lê o card no tracker.")}
              </span>
            </div>
            {lookup.state === "done" && lookup.card?.tracker === "none" && (
              <div className="notice">{tr("Este projeto não tem tracker configurado. Use Escrever ou anexar.")}</div>
            )}
            {lookup.state === "done" && lookup.card?.tracker !== "none" && !lookup.card?.found && (
              <div className="notice">
                {tr("Não encontrei {id} no tracker ({tracker}).", {
                  id: id.trim(),
                  tracker: lookup.card?.tracker ?? "",
                })}
              </div>
            )}
            {lookup.state === "error" && <div className="notice bad">{lookup.error}</div>}
            {lookup.state === "done" && lookup.card?.found && (
              <div className="tracker-card">
                <div className="row" style={{ gap: 8 }}>
                  <Icon name="check" size={13} />
                  <b style={{ fontSize: 13 }}>{lookup.card.title}</b>
                  {lookup.card.type && <span className="chip">{lookup.card.type}</span>}
                  <span className="faint spacer" style={{ fontSize: 11.5 }}>
                    {lookup.card.tracker}
                  </span>
                </div>
                {lookup.card.description ? (
                  <div className="tracker-desc">
                    <Markdown text={lookup.card.description} />
                  </div>
                ) : (
                  <span className="faint" style={{ fontSize: 12.5 }}>
                    {tr("O card no tracker não tem descrição. Complete em Escrever ou anexar.")}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="col" style={{ gap: 10 }}>
            <textarea
              className="input"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tr(
                "Explique o pedido como explicaria para o time: o problema, quem é afetado, exemplos, regras, o que não entra…",
              )}
              aria-label={tr("Descrição do card")}
            />
            <div
              className={`dropzone ${dragging ? "on" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFiles(e.dataTransfer.files);
              }}
            >
              <Icon name="files" size={16} />
              <span>
                {tr("Arraste arquivos aqui")} <span className="faint">{tr("(prints, PDFs, planilhas, logs)")}</span>
              </span>
              <button type="button" className="btn sm" onClick={() => picker.current?.click()}>
                {tr("Escolher arquivos")}
              </button>
              <input
                ref={picker}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {files.length > 0 && (
              <div className="col" style={{ gap: 4 }}>
                {files.map((f) => (
                  <div key={f.name + f.size} className="attachment">
                    <Icon name="read" size={13} />
                    <span className="mono" style={{ fontSize: 12 }}>
                      {f.name}
                    </span>
                    <span className="faint" style={{ fontSize: 11.5 }}>
                      {(f.size / 1024).toFixed(f.size < 10240 ? 1 : 0)} KB
                    </span>
                    <button
                      type="button"
                      className="btn ghost sm spacer"
                      aria-label={tr("Remover {name}", { name: f.name })}
                      onClick={() => setFiles((now) => now.filter((n) => n !== f))}
                    >
                      <Icon name="close" size={11} />
                    </button>
                  </div>
                ))}
                {tooBig && <span className="notice bad">{tr("Os anexos passam de 20 MB.")}</span>}
              </div>
            )}
            <span className="faint" style={{ fontSize: 11.5 }}>
              {tr("Fica junto do card e o agente lê antes de refinar.")}
            </span>
          </div>
        )}
      </div>

      <JourneyPreview type={type} chosen={type === "feature" && cardSize !== "auto" ? cardSize : null} />
    </Dialog>
  );
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const GROUP_OF: Record<string, number> = {
  Refinamento: 0,
  Diagnóstico: 0,
  "Análise técnica": 1,
  "Plano de testes": 1,
  "Plano de desenvolvimento": 1,
  Prompts: 2,
  Implementação: 2,
  "Code review e testes": 2,
  Veredito: 2,
  Homologação: 3,
  Produção: 3,
  Postmortem: 3,
};
const GROUPS: { label: string; icon: IconName }[] = [
  { label: "Definição", icon: "question" },
  { label: "Planejamento", icon: "read" },
  { label: "Construção", icon: "code" },
  { label: "Entrega", icon: "flask" },
];
const SIZE_HINT: Record<Size, string> = {
  small: "mudança pequena e localizada",
  medium: "o caso mais comum",
  large: "vários módulos, dados ou contratos",
};

const SEVERITY_HINT: Record<string, string> = {
  auto: "O agente define no diagnóstico, pelo impacto medido",
  S1: "produção parada ou dado em risco",
  S2: "função crítica degradada",
  S3: "existe contorno",
  S4: "cosmético",
};

/** A labelled choice with an "agent decides" option first; the hint says what the current choice means. */
/** The sprint the card goes to: the current one unless the developer picks another (Novo card nesta sprint picks it).
 * With none open, the same Nova sprint dialog of the Sprints screen creates one. */
function SprintRow({
  pid,
  sprints,
  value,
  onChange,
  onCreated,
}: {
  pid: string;
  sprints: Sprints | null;
  value: string;
  onChange: (v: string) => void;
  onCreated: (all: Sprints) => void;
}) {
  const studio = useStudio();
  const [report, setReport] = useState<SprintReport | null>(null);
  const [creating, setCreating] = useState(false);
  if (!sprints)
    return (
      <div className="choice-row">
        <span className="choice-label">{tr("Sprint")}</span>
        <Icon name="spinner" size={13} className="spin" />
      </div>
    );
  const open = openSprints(sprints);
  const create = async () => {
    setReport(await studio.api.sprintReport(pid));
    setCreating(true);
  };
  const dialog = creating && report && (
    <SprintDialog
      pid={pid}
      report={report}
      onClose={() => setCreating(false)}
      onSaved={async (_r, created) => {
        setCreating(false);
        const all = await studio.api.sprints(pid);
        onCreated(all);
        if (created) onChange(created);
      }}
    />
  );
  if (!open.length) {
    return (
      <div className="choice-row">
        <span className="choice-label">{tr("Sprint")}</span>
        <span className="faint" style={{ fontSize: 12, flex: 1 }}>
          {tr("Todo card pertence a uma sprint, e nenhuma está aberta.")}
        </span>
        <button type="button" className="btn sm" onClick={create}>
          <Icon name="plus" size={13} />
          {tr("Criar sprint")}
        </button>
        {dialog}
      </div>
    );
  }
  const chosen = open.find((s) => s.id === value);
  const hint = chosen
    ? [
        chosen.state === "current"
          ? tr("dia {d} de {n}", { d: chosen.day, n: chosen.workingDays })
          : tr("começa em {date}", { date: chosen.start }),
        tr("{n} card(s)", { n: chosen.cards.length }),
        chosen.goal,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const name = (s: (typeof open)[number]) => (s.state === "current" ? tr("{name} · atual", { name: s.name }) : s.name);
  // the same control as Type and Size: one choice among a few; a long list of open sprints opens as a dropdown
  return (
    <div className="choice-row">
      <span className="choice-label">{tr("Sprint")}</span>
      {open.length <= 3 ? (
        <Segmented
          label={tr("Sprint")}
          value={value}
          onChange={onChange}
          options={open.map((s) => ({
            value: s.id,
            label: name(s),
            icon: s.state === "current" ? ("flag" as const) : undefined,
          }))}
        />
      ) : (
        <label className="pill-select active">
          <span className="sr-only">{tr("Sprint")}</span>
          <select value={value} onChange={(e) => onChange(e.target.value)}>
            {open.map((s) => (
              <option key={s.id} value={s.id}>
                {name(s)} · {sprintLabel(s)}
              </option>
            ))}
          </select>
          <Icon name="down" size={14} />
        </label>
      )}
      <button
        type="button"
        className="btn ghost sm"
        onClick={create}
        data-hint={tr("Nova sprint")}
        aria-label={tr("Nova sprint")}
      >
        <Icon name="plus" size={13} />
      </button>
      <span className="faint choice-hint">{hint}</span>
      {dialog}
    </div>
  );
}

function ChoiceRow({
  label,
  hint,
  value,
  onChange,
  options,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="choice-row">
      <span className="choice-label">{label}</span>
      <Segmented
        label={label}
        value={value}
        onChange={onChange}
        options={options.map(([key, text]) => ({
          value: key,
          label: text,
          icon: key === "auto" ? ("sparkle" as const) : undefined,
          className: key === "auto" ? "auto" : "",
        }))}
      />
      <span className="faint choice-hint">{hint}</span>
    </div>
  );
}

/**
 * The road this card will take, before it exists: the four parts of the journey, each step marked as the
 * agents' work or a decision of yours. The size is only a preview here; the refinement suggests the real one.
 */
function JourneyPreview({ type, chosen }: { type: CardType; chosen: Size | null }) {
  // the size picked above decides the road; with "the model chooses", the steps that depend on it are marked so
  const all = journey(type, "large");
  const always = journey(type, "small").map(([l]) => l);
  const steps = chosen ? journey(type, chosen) : all;
  const decisions = steps.filter(([, you]) => you).length;
  const maybe = (label: string) => !chosen && !always.includes(label);
  return (
    <section className="road">
      <header className="col" style={{ gap: 2 }}>
        <b style={{ fontSize: 13 }}>{tr("Caminho até produção")}</b>
        <span className="faint" style={{ fontSize: 12 }}>
          {chosen
            ? `${tr("{steps} etapas · você decide em {you}", { steps: steps.length, you: decisions })} · ${tr("pelo tamanho {size}", { size: chosen })}`
            : `${tr("de {min} a {max} etapas", { min: always.length, max: all.length })} · ${tr("as marcadas dependem do tamanho que o modelo escolher no refinamento")}`}
        </span>
      </header>
      <div className="road-groups">
        {GROUPS.map((g, gi) => {
          const here = all.filter(([label]) => GROUP_OF[label] === gi);
          return (
            <div key={g.label} className="road-group">
              <span className="road-head">
                <Icon name={g.icon} size={12} />
                {tr(g.label)}
              </span>
              {here.map(([label, you]) => {
                const on = steps.some(([l]) => l === label);
                const depends = maybe(label);
                return (
                  <span
                    key={label}
                    className={`road-step ${you ? "you" : "agent"} ${on ? "" : "off"} ${depends ? "maybe" : ""}`}
                    title={
                      depends
                        ? tr("Entra em medium e large; fica de fora em small")
                        : on
                          ? you
                            ? tr("Os agentes fazem; você revisa e decide")
                            : tr("Só os agentes; você acompanha ao vivo")
                          : tr("Não entra neste tamanho")
                    }
                  >
                    <span className="road-dot" aria-hidden="true">
                      {you ? <Icon name="user" size={10} stroke={2.4} /> : <Icon name="bolt" size={10} stroke={2.4} />}
                    </span>
                    {tr(label)}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <footer className="row road-legend">
        <span>
          <span className="road-dot you">
            <Icon name="user" size={9} stroke={2.4} />
          </span>
          {tr("você decide")}
        </span>
        <span>
          <span className="road-dot agent">
            <Icon name="bolt" size={9} stroke={2.4} />
          </span>
          {tr("só os agentes")}
        </span>
        {!chosen && (
          <span>
            <span className="road-dot maybe-dot" /> {tr("depende do tamanho")}
          </span>
        )}
      </footer>
    </section>
  );
}

function journey(type: CardType, size: Size): [string, boolean][] {
  const rows: [string, boolean][] = [[type === "feature" ? "Refinamento" : "Diagnóstico", true]];
  if (type === "feature" && size !== "small") rows.push(["Análise técnica", true]);
  if (type === "feature") rows.push(["Plano de testes", true]);
  rows.push(["Plano de desenvolvimento", true]);
  if (type !== "hotfix" && size !== "small") rows.push(["Prompts", true]);
  rows.push(
    ["Implementação", false],
    ["Code review e testes", false],
    ["Veredito", true],
    ["Homologação", true],
    ["Produção", true],
  );
  if (type === "hotfix") rows.push(["Postmortem", true]);
  return rows;
}
