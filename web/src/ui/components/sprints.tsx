import { t as tr } from "../i18n/index.ts";
import { useMemo, useState, type ReactNode } from "react";
import type { SprintForm } from "../../application/ports.ts";
import {
  daysBetween,
  endAfter,
  PART_COLOR,
  PARTS,
  weekend,
  type Part,
  type SprintNumbers,
  type SprintReport,
} from "../../domain/sprint.ts";
import { useStudio } from "../context.tsx";
import { Dialog, Field } from "./common.tsx";
import { Icon, type IconName } from "../icons.tsx";

export const PART_ICON: Record<Part | "done", IconName> = {
  define: "target",
  plan: "list",
  build: "code",
  deliver: "push",
  done: "rocket",
};
export const PART_LABEL: Record<Part | "done", string> = {
  define: "Definição",
  plan: "Planejamento",
  build: "Construção",
  deliver: "Entrega",
  done: "Entregues",
};

const shortDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }).replace(".", "");
};
const longDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  return d
    .toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .replace(/\./g, "");
};
export const range = (s: { start: string; end: string }) => `${shortDate(s.start)} → ${shortDate(s.end)}`;

/** One block per working day: the days gone, today, the days to come. */
export function DayBar({ day, days }: { day: number; days: number }) {
  return (
    <div className="daybar" role="img" aria-label={tr("dia {d} de {n} úteis", { d: day, n: days })}>
      {Array.from({ length: days }, (_, i) => (
        <span key={i} className={i < day - 1 ? "past" : i === day - 1 ? "today" : ""} />
      ))}
    </div>
  );
}

/** Where the sprint's cards are: one colored segment per part, shipped in gray. */
export function PartBar({ s }: { s: SprintNumbers }) {
  const rows: [Part | "done", number][] = [...PARTS.map((p) => [p, s.parts[p]] as [Part, number]), ["done", s.shipped]];
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="partbar" role="img" aria-label={rows.map(([p, n]) => `${tr(PART_LABEL[p])} ${n}`).join(", ")}>
        {rows
          .filter(([, n]) => n)
          .map(([p, n]) => (
            <span key={p} style={{ flex: n, background: PART_COLOR[p] }} />
          ))}
      </div>
      <div className="row partbar-legend">
        {rows.map(([p, n]) => (
          <span key={p}>
            <i style={{ background: PART_COLOR[p] }} />
            {tr(PART_LABEL[p])} {n}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Cards still open at the end of each working day, against the even line from all to none. */
export function Burndown({ s, width = 420, height = 150 }: { s: SprintNumbers; width?: number; height?: number }) {
  const points = s.burndown ?? [];
  if (!points.length) return null;
  const max = Math.max(1, s.cards, ...points.map((p) => p.open ?? 0));
  const X = (i: number) => 30 + (i * (width - 40)) / Math.max(1, points.length - 1);
  const Y = (v: number) => 12 + ((max - v) * (height - 34)) / max;
  const real = points.filter((p) => p.open !== null);
  const todayIndex = real.length - 1;
  const last = real[todayIndex];
  return (
    <svg
      width="100%"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={tr("Cards abertos por dia: hoje {n} de {total}", { n: last?.open ?? s.cards, total: s.cards })}
    >
      {[0, Math.round(max / 2), max].map((v) => (
        <g key={v}>
          <line x1={30} x2={width - 10} y1={Y(v)} y2={Y(v)} stroke="var(--line)" />
          <text x={22} y={Y(v) + 4} textAnchor="end" fontSize={10} fill="var(--faint)">
            {v}
          </text>
        </g>
      ))}
      {points.map((p, i) => (
        <text key={p.day} x={X(i)} y={height - 4} textAnchor="middle" fontSize={10} fill="var(--faint)">
          {Number(p.day.slice(8))}
        </text>
      ))}
      {todayIndex >= 0 && todayIndex < points.length - 1 && (
        <g>
          <line x1={X(todayIndex)} x2={X(todayIndex)} y1={8} y2={height - 18} stroke="#3f3f46" strokeDasharray="3 3" />
          <text x={X(todayIndex) + 4} y={18} fontSize={10} fill="var(--muted)">
            {tr("hoje")}
          </text>
        </g>
      )}
      <polyline
        points={points.map((p, i) => `${X(i)},${Y(p.ideal)}`).join(" ")}
        fill="none"
        stroke="#52525b"
        strokeWidth={2}
        strokeDasharray="5 4"
      />
      <polyline
        points={real.map((p, i) => `${X(i)},${Y(p.open ?? 0)}`).join(" ")}
        fill="none"
        stroke="var(--agent)"
        strokeWidth={2}
      />
      {real.map((p, i) => (
        <circle
          key={p.day}
          cx={X(i)}
          cy={Y(p.open ?? 0)}
          r={3.5}
          fill="var(--agent)"
          stroke="var(--panel)"
          strokeWidth={2}
        >
          <title>
            {tr("{day}: {n} aberto(s), ideal {ideal}", { day: shortDate(p.day), n: p.open ?? 0, ideal: p.ideal })}
          </title>
        </circle>
      ))}
    </svg>
  );
}

export function BurndownLegend() {
  return (
    <span className="faint burn-legend">
      <span>
        <i className="real" /> {tr("real")}
      </span>
      <span>
        <i className="ideal" /> {tr("ideal")}
      </span>
    </span>
  );
}

/** The same heading on the Sprints screen and on the screen of one sprint: name with its state beside it, then the
 * dates and the working day, then the goal. */
export function SprintHeading({ s, title }: { s: SprintNumbers; title: ReactNode }) {
  const days =
    s.state === "current"
      ? tr("dia {d} de {n} úteis", { d: s.day, n: s.workingDays })
      : tr("{n} dias úteis", { n: s.workingDays });
  return (
    <div className="sprint-heading">
      <div className="sprint-heading-title">
        {title}
        <StateChip state={s.state} />
      </div>
      <span className="faint">
        {range(s)} · {days}
      </span>
      {s.goal && (
        <span className="sprint-goal">
          <Icon name="target" size={15} />
          {s.goal}
        </span>
      )}
    </div>
  );
}

export function StateChip({ state }: { state: SprintNumbers["state"] }) {
  const label = { current: "em andamento", planned: "planejada", ended: "encerrada", closed: "encerrada" }[state];
  return (
    <span className={`chip sprint-state ${state}`}>
      {state === "current" && "● "}
      {tr(label)}
    </span>
  );
}

/** New or edit: name, goal, start, working days (the end follows) and the days off inside it. */
export function SprintDialog({
  pid,
  report,
  sprint,
  onClose,
  onSaved,
}: {
  pid: string;
  report: SprintReport;
  sprint?: SprintNumbers;
  onClose: () => void;
  onSaved: (r: SprintReport, created?: string) => void;
}) {
  const studio = useStudio();
  const editing = !!sprint;
  const next = report.next;
  const started = !!sprint && sprint.state === "current";
  const [name, setName] = useState(sprint?.name ?? `Sprint ${next.id}`);
  const [goal, setGoal] = useState(sprint?.goal ?? "");
  const [start, setStart] = useState(sprint?.start ?? next.start);
  const [days, setDays] = useState(sprint?.workingDays ?? next.days ?? 10);
  const [off, setOff] = useState<string[]>(sprint?.off ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const end = endAfter(start, days, off);
  const calendar = useMemo(() => daysBetween(start, endAfter(start, days + 6, []) || end), [start, days, end]);
  const following = report.sprints.filter(
    (s) => s.id !== sprint?.id && s.start > (sprint?.start ?? start) && end && s.start <= end,
  );

  const toggle = (iso: string) =>
    setOff((now) => (now.includes(iso) ? now.filter((d) => d !== iso) : [...now, iso].sort()));
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body: SprintForm = { name: name.trim(), goal: goal.trim(), start, days, off };
      if (editing && sprint) {
        onSaved(
          await studio.api.editSprint(pid, sprint.id, started ? { name: body.name, goal: body.goal, days, off } : body),
        );
      } else {
        const created = await studio.api.addSprint(pid, body);
        onSaved(await studio.api.sprintReport(pid), (created as { created?: string }).created ?? next.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={editing ? tr("Editar a {name}", { name: sprint!.name }) : tr("Nova sprint")}
      icon={<Icon name="flag" />}
      onClose={onClose}
      subtitle={
        editing
          ? tr("{n} card(s) · o id não muda", { n: sprint!.cards })
          : tr("a numeração segue a última: {id}", { id: next.id })
      }
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || !name.trim() || !start || !end}
            onClick={save}
          >
            <Icon name={busy ? "spinner" : "check"} size={14} className={busy ? "spin" : undefined} />
            {editing
              ? following.length
                ? tr("Salvar e empurrar a {id}", { id: following[0]!.id })
                : tr("Salvar")
              : tr("Criar a {name}", { name: name.trim() || next.id })}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 14 }}>
        <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
          <div style={{ width: 170 }}>
            <Field label={tr("Nome")}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <div style={{ flex: 1 }}>
            <Field label={tr("Objetivo (opcional)")}>
              <input
                className="input"
                value={goal}
                maxLength={200}
                placeholder={tr("O que o time quer entregar")}
                onChange={(e) => setGoal(e.target.value)}
              />
            </Field>
          </div>
        </div>
        <div className="row" style={{ gap: 12, alignItems: "flex-end" }}>
          <div style={{ width: 170 }}>
            <Field label={tr("Início")}>
              <input
                className="input"
                type="date"
                value={start}
                disabled={started}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
          </div>
          <div style={{ width: 150 }}>
            <Field label={tr("Dias úteis")}>
              <div className="stepper">
                <button type="button" aria-label={tr("Menos um dia")} onClick={() => setDays(Math.max(1, days - 1))}>
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={days}
                  onChange={(e) => setDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                  aria-label={tr("Dias úteis")}
                />
                <button type="button" aria-label={tr("Mais um dia")} onClick={() => setDays(Math.min(60, days + 1))}>
                  +
                </button>
              </div>
            </Field>
          </div>
          <div className="col" style={{ gap: 4, paddingBottom: 6 }}>
            <span className="field-label">{tr("Fim")}</span>
            <span>
              {longDate(end)} <span className="faint">· {tr("calculado")}</span>
            </span>
          </div>
        </div>
        <div className="col" style={{ gap: 6 }}>
          <span className="field-label">{tr("Dias fora")}</span>
          <div className="offdays">
            {calendar.map((iso) => {
              const out = off.includes(iso);
              const inside = iso <= end;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={weekend(iso)}
                  aria-pressed={out}
                  className={`${weekend(iso) ? "weekend" : out ? "out" : inside ? "in" : ""}`}
                  title={
                    weekend(iso)
                      ? tr("fim de semana")
                      : out
                        ? tr("{day}: fora da conta", { day: shortDate(iso) })
                        : shortDate(iso)
                  }
                  onClick={() => toggle(iso)}
                >
                  {Number(iso.slice(8))}
                </button>
              );
            })}
          </div>
          {!!off.length && (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {off.map((d) => (
                <button key={d} type="button" className="chip bad" onClick={() => toggle(d)}>
                  {shortDate(d)} <Icon name="close" size={10} />
                </button>
              ))}
            </div>
          )}
          <span className="faint" style={{ fontSize: 11.5 }}>
            {tr("Clique num dia para tirá-lo da conta (feriado). Tudo fica no .orch/sprints.json, no git.")}
          </span>
        </div>
        {started && (
          <div className="notice">{tr("A sprint já começou: só o fim, o nome, o objetivo e os dias fora mudam.")}</div>
        )}
        {following.length > 0 && (
          <div className="notice info">
            <Icon name="info" size={15} />
            {tr(
              "O fim chega na {name}. Uma sprint sem cards anda para frente com os mesmos dias úteis; com cards, a mudança é recusada.",
              { name: following[0]!.name },
            )}
          </div>
        )}
        {error && <div className="notice bad">{error}</div>}
      </div>
    </Dialog>
  );
}

export function RemoveSprintDialog({
  pid,
  sprint,
  onClose,
  onDone,
}: {
  pid: string;
  sprint: SprintNumbers;
  onClose: () => void;
  onDone: (r: SprintReport) => void;
}) {
  const studio = useStudio();
  const [error, setError] = useState("");
  const remove = async () => {
    try {
      onDone(await studio.api.removeSprint(pid, sprint.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Dialog
      title={tr("Remover a {name}?", { name: sprint.name })}
      subtitle={`${range(sprint)} · ${tr("nenhum card")}`}
      icon={<Icon name="flag" />}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button type="button" className="btn danger" onClick={remove}>
            <Icon name="trash" size={14} />
            {tr("Remover")}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <span>{tr("Ela sai do calendário do time. A mudança fica no .orch/sprints.json, para você commitar.")}</span>
        {error && <div className="notice bad">{error}</div>}
      </div>
    </Dialog>
  );
}

/** Closing moves the open cards chosen to another open sprint; what shipped stays, and so do the numbers. */
export function CloseSprintDialog({
  pid,
  report,
  sprint,
  onClose,
  onDone,
}: {
  pid: string;
  report: SprintReport;
  sprint: SprintNumbers;
  onClose: () => void;
  onDone: (r: SprintReport) => void;
}) {
  const studio = useStudio();
  const open = (sprint.items ?? []).filter((c) => c.situation !== "done");
  const targets = report.sprints
    .filter((s) => s.id !== sprint.id && (s.state === "planned" || s.state === "current"))
    .reverse();
  const [chosen, setChosen] = useState<string[]>(open.map((c) => c.id));
  const [to, setTo] = useState(targets[0]?.id ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const close = async () => {
    setBusy(true);
    try {
      onDone(await studio.api.closeSprint(pid, sprint.id, to, chosen));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const missing = open.length > 0 && chosen.length < open.length;
  return (
    <Dialog
      title={tr("Encerrar a {name}?", { name: sprint.name })}
      icon={<Icon name="flag" />}
      onClose={onClose}
      subtitle={tr("{n} entregue(s) ficam nela, com as métricas", { n: sprint.shipped })}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            {tr("Cancelar")}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={busy || missing || (open.length > 0 && !to)}
            onClick={close}
          >
            <Icon name="flag" size={14} />
            {open.length ? tr("Encerrar e levar {n} para a {id}", { n: chosen.length, id: to }) : tr("Encerrar")}
          </button>
        </>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <span>{tr("Os cards abertos passam para outra sprint. Cada um registra a passagem.")}</span>
        {open.length > 0 && (
          <div className="col" style={{ gap: 7 }}>
            {open.map((c) => (
              <label key={c.id} className="row check-row">
                <input
                  type="checkbox"
                  checked={chosen.includes(c.id)}
                  onChange={(e) =>
                    setChosen((now) => (e.target.checked ? [...now, c.id] : now.filter((x) => x !== c.id)))
                  }
                />
                <span className="mono faint">#{c.id}</span>
                <span style={{ flex: 1 }}>{c.title}</span>
              </label>
            ))}
          </div>
        )}
        {missing && (
          <span className="bad-ink" style={{ fontSize: 12 }}>
            {tr("Todo card aberto precisa de uma sprint: leve todos, ou mova os outros antes pelo card.")}
          </span>
        )}
        {open.length > 0 &&
          (targets.length ? (
            <label className="row" style={{ gap: 8, fontSize: 12.5 }}>
              <span className="faint">{tr("Para")}</span>
              <select className="input" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }}>
                {targets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {range(s)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="notice you">{tr("Não há sprint seguinte para receber os cards: crie uma antes.")}</div>
          ))}
        {error && <div className="notice bad">{error}</div>}
      </div>
    </Dialog>
  );
}
