import { BoardColumn } from "../components/board.tsx";
import { useWorkBlock } from "../components/new-menu.tsx";
import { money, t as tr } from "../i18n/index.ts";
import { useEffect, useState } from "react";
import { WORD } from "../words.ts";
import { Kpi } from "../components/kpi.tsx";
import { Segmented, type SegmentOption } from "../components/segmented.tsx";
import type { Project } from "../../domain/project.ts";
import { blockTitle } from "../../domain/card.ts";
import {
  editable,
  firstTimeRate,
  PART_COLOR,
  PARTS,
  removable,
  type Part,
  type SprintCard,
  type SprintNumbers,
  type SprintReport,
} from "../../domain/sprint.ts";
import { useStudio } from "../context.tsx";
import { href, Link, navigate } from "../router/index.ts";
import { Icon } from "../icons.tsx";
import {
  Burndown,
  BurndownLegend,
  CloseSprintDialog,
  DayBar,
  PART_ICON,
  PART_LABEL,
  PartBar,
  range,
  RemoveSprintDialog,
  SprintHeading,
  SprintDialog,
  StateChip,
} from "../components/sprints.tsx";

type Filter = "all" | "coming" | "ended";
type Open =
  | { kind: "new" }
  | { kind: "edit"; sprint: SprintNumbers }
  | { kind: "remove"; sprint: SprintNumbers }
  | { kind: "close"; sprint: SprintNumbers }
  | null;

const kTokens = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} M` : n >= 1e3 ? `${Math.round(n / 1e3)} k` : String(n);
const days = (n: number | null) => (n === null ? "—" : `${String(n).replace(".", ",")} d`);

function useReport(pid: string, id?: string): [SprintReport | null, (r: SprintReport) => void, string] {
  const studio = useStudio();
  const [report, setReport] = useState<SprintReport | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setReport(null);
    (id ? studio.api.sprint(pid, id) : studio.api.sprintReport(pid))
      .then(setReport)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [pid, id]);
  return [report, setReport, error];
}

function Numbers({ s, wide = false }: { s: SprintNumbers; wide?: boolean }) {
  return (
    <div className={`kpis ${wide ? "six" : ""}`}>
      <Kpi
        label={tr(WORD.cards)}
        value={String(s.cards)}
        sub={s.carried ? tr("{n} vindo(s) de outra sprint", { n: s.carried }) : tr("{n} entregue(s)", { n: s.shipped })}
      />
      <Kpi label={tr(WORD.you)} dot="you" value={String(s.waiting)} tone={s.waiting ? "you" : undefined} />
      {wide && (
        <Kpi
          label={tr(WORD.shipped)}
          dot="ok"
          value={String(s.shipped)}
          tone="ok"
          sub={s.cards ? tr("{p}% do total", { p: Math.round((100 * s.shipped) / s.cards) }) : undefined}
        />
      )}
      {!wide && (
        <Kpi label={tr(WORD.agents)} dot="agent" value={String(s.agents)} tone={s.agents ? "agent" : undefined} />
      )}
      <Kpi
        label={tr(WORD.firstTime)}
        value={firstTimeRate(s)}
        sub={s.decided ? tr("{a} de {b} decisões", { a: s.firstTime, b: s.decided }) : tr("sem decisões ainda")}
      />
      <Kpi label={tr(WORD.cycle)} value={days(s.cycleDays)} sub={tr("do card criado à entrega")} />
      <Kpi label={tr(WORD.cost)} dot="muted" value={money(s.cost)} sub={tr("{t} tokens", { t: kTokens(s.tokens) })} />
    </div>
  );
}

export function SprintsPage({ project }: { project: Project }) {
  const pid = project.id;
  const [report, setReport, error] = useReport(pid);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Open>(null);
  if (error)
    return (
      <div className="page">
        <div className="notice bad">{error}</div>
      </div>
    );
  if (!report)
    return (
      <div className="page faint">
        <Icon name="spinner" size={14} className="spin" /> {tr("Carregando…")}
      </div>
    );
  const current = report.sprints.find((s) => s.id === report.current);
  const shown = report.sprints.filter(
    (s) =>
      filter === "all" ||
      (filter === "coming"
        ? s.state === "planned" || s.state === "current"
        : s.state === "ended" || s.state === "closed"),
  );
  const done = (r: SprintReport) => {
    setReport(r);
    setOpen(null);
  };

  return (
    <div className="page sprints-page">
      <div className="page-head">
        <div className="col" style={{ gap: 2, flex: 1 }}>
          <h1>{tr("Sprints")}</h1>
          <span className="faint">
            {tr("Os ciclos do time: todo card nasce numa sprint. Uma sprint sem cards pode ser removida.")}
          </span>
        </div>
        <button type="button" className="btn primary" onClick={() => setOpen({ kind: "new" })}>
          <Icon name="plus" size={14} />
          {tr("Nova sprint")}
        </button>
      </div>

      {current ? (
        <section className="sprint-hero">
          <div className="col" style={{ gap: 12, minWidth: 0 }}>
            <SprintHeading
              s={current}
              title={
                <h2 className="sprint-title">
                  <Link to={href.sprints(pid, current.id)} title={tr("Abrir {name}", { name: current.name })}>
                    {current.name}
                  </Link>
                </h2>
              }
            />
            <DayBar day={current.day} days={current.workingDays} />
            <Numbers s={current} />
          </div>
          <div className="col" style={{ gap: 10, minWidth: 0 }}>
            <div className="row" style={{ gap: 10 }}>
              <b style={{ flex: 1 }}>{tr("Cards abertos por dia")}</b>
              <BurndownLegend />
            </div>
            {current.cards ? (
              <Burndown s={current} />
            ) : (
              <div className="faint empty-chart">{tr("Nenhum card nesta sprint ainda.")}</div>
            )}
            <span className="kpi-label">{tr("Onde estão os {n} cards", { n: current.cards })}</span>
            <PartBar s={current} />
            {!!current.developers?.length && (
              <div className="row" style={{ gap: 8 }}>
                <span className="kpi-label" style={{ flex: 1 }}>
                  {tr("Quem está na sprint")}
                </span>
                {current.developers.map((p) => (
                  <span
                    key={p.user || p.name}
                    className="avatar initials"
                    title={`${p.name} · ${p.cards ? tr("{n} card(s)", { n: p.cards }) : tr("decidiu em {n} card(s)", { n: p.decisions })}`}
                    style={{ width: 24, height: 24, fontSize: 9 }}
                  >
                    {p.initials}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="notice you">
          <Icon name="warn" size={15} />
          {tr("Nenhuma sprint cobre hoje: novos cards precisam de uma. Crie a próxima em Nova sprint.")}
        </div>
      )}

      <section className="panel-card">
        <div className="panel-card-head">
          <b style={{ flex: 1 }}>{tr("Todas as sprints")}</b>
          <Segmented
            label={tr("Quais sprints")}
            value={filter}
            onChange={setFilter}
            options={
              [
                { value: "all", icon: "list", label: tr("Todas"), hint: tr("Todas as sprints") },
                {
                  value: "coming",
                  icon: "flag",
                  label: tr("Abertas"),
                  hint: tr("A sprint de hoje e as que ainda vão começar"),
                },
                { value: "ended", icon: "check", label: tr("Encerradas"), hint: tr("As sprints que já terminaram") },
              ] as SegmentOption<Filter>[]
            }
          />
        </div>
        {shown.length ? (
          <div className="table-wrap">
            <table className="sprint-table">
              <thead>
                <tr>
                  <th>{tr("Sprint")}</th>
                  <th>{tr("Datas")}</th>
                  <th>{tr("Dias úteis")}</th>
                  <th>{tr("Entregues")}</th>
                  <th>{tr("De primeira")}</th>
                  <th className="num">{tr("Custo")}</th>
                  <th>{tr("Situação")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id} onClick={() => navigate(href.sprints(pid, s.id))}>
                    <td>
                      <Link to={href.sprints(pid, s.id)} className="sprint-name">
                        {s.name}
                      </Link>
                      {(s.goal || s.carried > 0) && (
                        <div className="faint" style={{ fontSize: 12 }}>
                          {s.goal || tr("{n} vindo(s) de outra sprint", { n: s.carried })}
                        </div>
                      )}
                    </td>
                    <td>{range(s)}</td>
                    <td>
                      {s.workingDays}
                      {s.off.length ? <span className="faint"> · {tr("{n} fora", { n: s.off.length })}</span> : null}
                    </td>
                    <td style={{ width: 200 }}>
                      {s.cards ? (
                        <div className="row" style={{ gap: 8 }}>
                          <div className="meter">
                            <span style={{ width: `${(100 * s.shipped) / s.cards}%` }} />
                          </div>
                          <span className="faint">
                            {s.shipped}/{s.cards}
                          </span>
                        </div>
                      ) : (
                        <span className="faint">{tr("nenhum card")}</span>
                      )}
                    </td>
                    <td>{firstTimeRate(s)}</td>
                    <td className="num">{s.cost ? money(s.cost) : "—"}</td>
                    <td>
                      <StateChip state={s.state} />
                    </td>
                    <td className="actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn ghost sm"
                        disabled={!editable(s)}
                        aria-label={tr("Editar {name}", { name: s.name })}
                        title={editable(s) ? tr("Editar") : tr("Encerrada: as datas e os números ficam como estão")}
                        onClick={() => setOpen({ kind: "edit", sprint: s })}
                      >
                        <Icon name="edit" size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn ghost sm danger-ink"
                        disabled={!removable(s)}
                        aria-label={tr("Remover {name}", { name: s.name })}
                        title={
                          removable(s)
                            ? tr("Remover")
                            : tr("Tem {n} card(s): mova-os para outra sprint antes", { n: s.cards })
                        }
                        onClick={() => setOpen({ kind: "remove", sprint: s })}
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="faint" style={{ padding: 16 }}>
            {report.sprints.length
              ? tr("Nenhuma sprint neste filtro.")
              : tr("Nenhuma sprint ainda. Crie a primeira em Nova sprint.")}
          </div>
        )}
      </section>

      {open?.kind === "new" && <SprintDialog pid={pid} report={report} onClose={() => setOpen(null)} onSaved={done} />}
      {open?.kind === "edit" && (
        <SprintDialog pid={pid} report={report} sprint={open.sprint} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.kind === "remove" && (
        <RemoveSprintDialog pid={pid} sprint={open.sprint} onClose={() => setOpen(null)} onDone={done} />
      )}
    </div>
  );
}

function Tile({ pid, c }: { pid: string; c: SprintCard }) {
  const tone =
    c.situation === "agent"
      ? "agent"
      : c.situation === "done"
        ? "ok"
        : c.situation === "ready"
          ? ""
          : c.situation === "blocked"
            ? "bad"
            : "you";
  const line =
    c.situation === "done"
      ? `✓ ${c.doneAt ? new Date(c.doneAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : tr("entregue")}`
      : c.situation === "agent"
        ? `▶ ${tr("agentes trabalhando")}`
        : c.situation === "blocked"
          ? `■ ${c.blocked ? (({ reason, vars }) => tr(reason, vars))(blockTitle(c.blocked, c.blockedDetail)) : tr("parado")}`
          : c.situation === "you"
            ? `◆ ${c.gate}${c.openQuestions ? ` · ${tr("{n} dúvida(s)", { n: c.openQuestions })}` : c.choice ? ` · ${tr(c.choice === "approve" ? "aprovar" : c.choice)}` : ""}`
            : tr("pronto para os agentes");
  return (
    <Link to={href.card(pid, c.id)} className={`sprint-tile ${tone}`}>
      <div className="row" style={{ gap: 6 }}>
        <span className="mono faint" style={{ fontSize: 11.5 }}>
          #{c.id}
        </span>
        <span className={`type-ink ${c.type}`}>{c.type}</span>
        {c.from && (
          <span className="chip" title={tr("veio da Sprint {id}", { id: c.from })}>
            ↪ {c.from}
          </span>
        )}
        <span style={{ flex: 1 }} />
        <span
          className="avatar initials"
          title={c.ownerName || c.owner}
          style={{ width: 20, height: 20, fontSize: 8.5 }}
        >
          {c.initials}
        </span>
      </div>
      <b>{c.title}</b>
      <span className={`tile-line ${tone}`}>{line}</span>
    </Link>
  );
}

export function SprintPage({ project, id }: { project: Project; id: string }) {
  const pid = project.id;
  const blocked = useWorkBlock(pid);
  const studio = useStudio();
  const [report, setReport, error] = useReport(pid, id);
  const [open, setOpen] = useState<Open>(null);
  const reload = async () => setReport(await studio.api.sprint(pid, id));
  if (error)
    return (
      <div className="page">
        <div className="notice bad">{error}</div>
        <Link to={href.sprints(pid)} className="btn">
          {tr("Voltar para as sprints")}
        </Link>
      </div>
    );
  if (!report?.sprint)
    return (
      <div className="page faint">
        <Icon name="spinner" size={14} className="spin" /> {tr("Carregando…")}
      </div>
    );
  const s = report.sprint;
  const items = s.items ?? [];
  const columns: (Part | "done")[] = [...PARTS, "done"];
  const done = (r: SprintReport) => {
    setOpen(null);
    if (r.sprints.some((x) => x.id === id)) void reload();
    else navigate(href.sprints(pid));
  };

  return (
    <div className="page sprints-page">
      <nav className="crumb" aria-label={tr("Sprints")}>
        <Link to={href.sprints(pid)}>{tr("Sprints")}</Link> <span className="faint">/</span> <span>{s.name}</span>
      </nav>
      <div className="page-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <SprintHeading s={s} title={<h1 className="sprint-title">{s.name}</h1>} />
        </div>
        {editable(s) && (
          <button type="button" className="btn" onClick={() => setOpen({ kind: "edit", sprint: s })}>
            <Icon name="edit" size={14} />
            {tr("Editar")}
          </button>
        )}
        {s.state === "current" && (
          <button
            type="button"
            className="btn"
            onClick={() => setOpen({ kind: "close", sprint: s })}
            title={tr(
              "Os cards abertos passam para outra sprint, e cada um registra a passagem. Os entregues e as métricas ficam aqui.",
            )}
          >
            <Icon name="flag" size={14} />
            {tr("Encerrar a sprint")}
          </button>
        )}
        {removable(s) && (
          <button type="button" className="btn ghost danger-ink" onClick={() => setOpen({ kind: "remove", sprint: s })}>
            <Icon name="trash" size={14} />
            {tr("Remover")}
          </button>
        )}
        {editable(s) &&
          (blocked ? (
            <button type="button" className="btn primary" disabled data-hint={blocked}>
              <Icon name="lock" size={14} />
              {tr("Novo card nesta sprint")}
            </button>
          ) : (
            <Link to={href.newCard(pid, s.id)} className="btn primary">
              <Icon name="plus" size={14} />
              {tr("Novo card nesta sprint")}
            </Link>
          ))}
      </div>
      {s.state === "current" && <DayBar day={s.day} days={s.workingDays} />}
      <Numbers s={s} wide />
      <div className="sprint-body">
        <section className="sprint-columns">
          {columns.map((part) => {
            const cards = items.filter((c) =>
              part === "done" ? c.situation === "done" : c.part === part && c.situation !== "done",
            );
            return (
              <BoardColumn
                key={part}
                icon={PART_ICON[part]}
                color={PART_COLOR[part]}
                title={tr(PART_LABEL[part])}
                count={cards.length}
                empty={tr("Nenhum card")}
              >
                {cards.map((c) => (
                  <Tile key={c.id} pid={pid} c={c} />
                ))}
              </BoardColumn>
            );
          })}
        </section>
        <aside className="col" style={{ gap: 12 }}>
          {s.burndown && s.cards > 0 && (
            <section className="panel-card pad">
              <div className="row" style={{ gap: 8 }}>
                <b style={{ flex: 1 }}>{tr("Cards abertos por dia")}</b>
                <BurndownLegend />
              </div>
              <Burndown s={s} width={310} height={130} />
            </section>
          )}
          {!!s.developers?.length && (
            <section className="panel-card pad">
              <div className="row">
                <b style={{ flex: 1 }}>{tr("Time")}</b>
                <span className="faint" style={{ fontSize: 11.5 }}>
                  {tr("cards · custo")}
                </span>
              </div>
              {s.developers.map((p) => (
                <div key={p.user || p.name} className="developer-row">
                  <span className="avatar initials" style={{ width: 26, height: 26, fontSize: 10 }}>
                    {p.initials}
                  </span>
                  <div className="col" style={{ flex: 1, minWidth: 0 }}>
                    <b>{p.name || p.user}</b>
                    <span className="faint">
                      {[
                        p.cards ? tr("{n} card(s)", { n: p.cards }) : "",
                        p.shipped ? tr("{n} entregue(s)", { n: p.shipped }) : "",
                        p.decisions ? tr("decidiu em {n} card(s)", { n: p.decisions }) : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                  <span>{money(p.cost)}</span>
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
      {open?.kind === "edit" && (
        <SprintDialog pid={pid} report={report} sprint={open.sprint} onClose={() => setOpen(null)} onSaved={done} />
      )}
      {open?.kind === "remove" && (
        <RemoveSprintDialog pid={pid} sprint={open.sprint} onClose={() => setOpen(null)} onDone={done} />
      )}
      {open?.kind === "close" && (
        <CloseSprintDialog pid={pid} report={report} sprint={s} onClose={() => setOpen(null)} onDone={done} />
      )}
    </div>
  );
}
