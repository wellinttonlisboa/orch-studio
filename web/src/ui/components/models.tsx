import { t as tr } from "../i18n/index.ts";
import { useEffect, useState, type ReactNode } from "react";
import { Segmented } from "./segmented.tsx";
import {
  firstTime,
  isAvailable,
  label,
  layer,
  own,
  PART_COLOR,
  PARTS,
  STEP_INFO,
  WHY,
  type Mode,
  type ModelSettings,
  type Scope,
  type StepModel,
} from "../../domain/models.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";

/** Settings › Modelos: automatic (the studio picks at run time), one model for everything, or a model per step, which models this Claude Code
 * may use and whether to ask at each run. Edits go to the developer's own settings or to the team's (in git). */
export function ModelsSettings({ pid }: { pid: string | null }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [view, setView] = useState<ModelSettings | null>(null);
  const [scope, setScope] = useState<Scope>("mine");
  const [error, setError] = useState("");

  const machine = !pid; // Settings: the developer's choice on this machine, for every project
  useEffect(() => {
    studio.api
      .models(pid)
      .then(setView)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [pid]);

  if (error) return <div className="notice bad">{error}</div>;
  if (!view)
    return (
      <div className="faint">
        <Icon name="spinner" size={13} className="spin" /> {tr("Carregando…")}
      </div>
    );

  const change = async (body: Record<string, unknown>) => {
    const next = await studio.changeModels(pid, { scope, ...body });
    if (next)
      setView({
        ...next,
        steps: next.steps.map((s) => ({ ...s, stats: view.steps.find((o) => o.skill === s.skill)?.stats ?? {} })),
      });
  };
  const mode: Mode = layer(view, scope).mode;
  const fixed = layer(view, scope).fixed;
  const models = view.catalog;
  const usable = models.filter((m) => isAvailable(view, m.name) !== false);
  const changed = view.steps.filter((s) => own(s, scope)).length;
  const toSuggested = async () => {
    for (const s of view.steps) if (own(s, scope)) await change({ skill: s.skill, model: "auto" });
  };

  const card = (m: Mode, title: string, text: string, onPick: () => void, extra?: ReactNode) => (
    <div
      role="radio"
      aria-checked={mode === m}
      tabIndex={0}
      className={`mode-card ${mode === m ? "on" : ""}`}
      onClick={() => mode !== m && onPick()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && mode !== m) {
          e.preventDefault();
          onPick();
        }
      }}
    >
      <span className="mode-title">
        <span className="radio-dot" />
        {title}
      </span>
      <span className="faint">{text}</span>
      {mode === m && extra}
    </div>
  );

  return (
    <div className="models">
      <div className="models-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h2 style={{ fontSize: 18 }}>{tr("Modelos")}</h2>
          <span className="faint">{tr("Qual LLM roda cada etapa do card no Claude Code.")}</span>
        </div>
        {!machine && (
          <Segmented
            label={tr("Onde salvar")}
            value={scope}
            onChange={setScope}
            options={[
              { value: "mine", icon: "user", label: tr("Só para mim") },
              { value: "team", icon: "branch", label: tr("Time · git") },
            ]}
          />
        )}
      </div>
      <span className="faint" style={{ fontSize: 12 }}>
        {machine
          ? tr(
              "Vale para todos os projetos desta máquina (~/.config/orch), fora do git. Um projeto que tem regras do time (.orch/config.json) usa esta escolha por cima delas.",
            )
          : scope === "mine"
            ? tr("Só nesta máquina (~/.config/orch), fora do git. Ganha do que o time escolheu.")
            : tr("No .orch/config.json, no git: vale para todos e vira uma alteração para você commitar.")}
      </span>

      <div className="mode-cards three" role="radiogroup" aria-label={tr("Escolha do modelo")}>
        {card(
          "auto",
          `✦ ${tr("Automático")}`,
          tr(
            "O studio escolhe o modelo de cada etapa na hora de rodar, pelo tipo de trabalho, e registra qual rodou no card e no tracker.",
          ),
          () => change({ mode: "auto" }),
        )}
        {card(
          "fixed",
          tr("Fixo"),
          tr(
            "Um modelo só para todas as etapas. Simples de prever, mas paga Opus onde Haiku bastaria, ou o contrário.",
          ),
          () =>
            change({ fixed: fixed || usable.find((m) => m.name === "sonnet")?.name || usable[0]?.name || "sonnet" }),
          <select
            className="select"
            value={fixed}
            aria-label={tr("Modelo para tudo")}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => change({ fixed: e.target.value })}
          >
            {models.map((m) => (
              <option key={m.name} value={m.name} disabled={isAvailable(view, m.name) === false}>
                {m.label}
                {isAvailable(view, m.name) === false ? ` · ${tr("não liberado")}` : ""}
              </option>
            ))}
          </select>,
        )}
        {card(
          "custom",
          tr("Por etapa"),
          tr("Você escolhe o modelo de cada etapa. A que você não mudar usa o sugerido."),
          () => change({ mode: "custom" }),
        )}
      </div>

      {mode === "custom" && (
        <section className="col" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <h3 style={{ flex: 1 }}>
              {tr("Modelo de cada etapa")}
              {changed > 0 && (
                <span className="chip you" style={{ marginLeft: 8 }}>
                  {tr("{n} diferente(s) do sugerido", { n: changed })}
                </span>
              )}
            </h3>
            <button type="button" className="btn ghost sm" disabled={!changed} onClick={() => void toSuggested()}>
              <Icon name="sparkles" size={13} />
              {tr("Usar os sugeridos")}
            </button>
          </div>
          <StepList view={view} scope={scope} onChange={(skill, model) => change({ skill, model })} />
        </section>
      )}

      <section className="col" style={{ gap: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <h3 style={{ flex: 1 }}>{tr("Disponíveis neste Claude Code")}</h3>
          <span className="faint" style={{ fontSize: 12 }}>
            {view.available.checked_at
              ? tr("testados em {when}", { when: new Date(view.available.checked_at).toLocaleString() })
              : tr("ainda não testados")}
          </span>
          <button
            type="button"
            className="btn ghost sm"
            aria-label={tr("Testar de novo")}
            title={tr("Faz uma chamada mínima a cada modelo")}
            disabled={busy === "models-check"}
            onClick={async () => {
              const next = await studio.checkModels(pid);
              if (next) setView(next);
            }}
          >
            <Icon
              name={busy === "models-check" ? "spinner" : "refresh"}
              size={13}
              className={busy === "models-check" ? "spin" : undefined}
            />
          </button>
        </div>
        <div className="model-tiles">
          {models.map((m) => {
            const ok = isAvailable(view, m.name);
            const why = view.available.models?.[m.name]?.error;
            return (
              <div key={m.name} className={`model-tile ${m.cost === 4 ? "pricey" : ""} ${ok === false ? "off" : ""}`}>
                <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap", gap: 6 }}>
                  <b>{m.label}</b>
                  <span
                    className={`avail ${ok === false ? "no" : ok ? "yes" : ""}`}
                    title={ok === false && why ? why : undefined}
                  >
                    {ok === false ? tr("não liberado") : ok ? tr("liberado") : tr("não testado")}
                  </span>
                </div>
                <span className="faint">{tr(m.for)}</span>
                {ok === false && why && (
                  <span className="model-why" title={why}>
                    {why}
                  </span>
                )}
                <span className="cost" aria-label={tr("custo {n} de 4", { n: m.cost })}>
                  {[1, 2, 3, 4].map((i) => (
                    <i key={i} className={i <= m.cost ? "on" : ""} />
                  ))}
                  <span className="faint">{m.cost === 4 ? tr("mais caro") : tr("custo")}</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/** The steps in their parts: what each one does, the suggested model and why, the one chosen, and how the models did. */
function StepList({
  view,
  scope,
  onChange,
}: {
  view: ModelSettings;
  scope: Scope;
  onChange: (skill: string, model: string) => void;
}) {
  const models = view.catalog;
  return (
    <div className="step-list">
      {PARTS.map((part) => {
        const steps = view.steps.filter((s) => s.part === part);
        if (!steps.length) return null;
        return (
          <div key={part} className="step-group">
            <span className="part-title">
              <span className="part-dot" style={{ background: PART_COLOR[part] }} />
              {tr(part)}
            </span>
            {steps.map((s: StepModel) => {
              const mine = own(s, scope);
              const stats = Object.entries(s.stats).filter(([, st]) => st.decided);
              const suggestedOff = isAvailable(view, s.auto) === false;
              return (
                <div key={s.skill} className={`step-row ${mine ? "changed" : ""}`}>
                  <div className="col" style={{ gap: 3, minWidth: 0, flex: 1 }}>
                    <span className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                      <b className="mono step-name">{s.skill}</b>
                      <span className="step-suggest" title={tr(WHY[s.auto] ?? "")}>
                        <Icon name="sparkles" size={11} />
                        {tr("sugerido: {model}", { model: label(s.auto, models) })}
                      </span>
                    </span>
                    <span className="faint step-what">{tr(STEP_INFO[s.skill] ?? "")}</span>
                    {stats.length > 0 && (
                      <span className="faint step-stats">
                        {tr("aprovado de primeira (30 dias)")}:{" "}
                        {stats.map(([m, st]) => `${label(m, models)} ${firstTime(st)}`).join(" · ")}
                      </span>
                    )}
                  </div>
                  <select
                    className={`select ${mine ? "picked" : ""}`}
                    value={mine || "auto"}
                    aria-label={tr("Modelo de {skill}", { skill: s.skill })}
                    onChange={(e) => onChange(s.skill, e.target.value)}
                  >
                    <option value="auto">
                      {tr("Sugerido · {model}", { model: label(s.auto, models) })}
                      {suggestedOff ? ` (${tr("não liberado")})` : ""}
                    </option>
                    {models.map((m) => (
                      <option key={m.name} value={m.name} disabled={isAvailable(view, m.name) === false}>
                        {m.label}
                        {isAvailable(view, m.name) === false ? ` · ${tr("não liberado")}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
