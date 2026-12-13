import { t as tr } from "../i18n/index.ts";
import { useState } from "react";
import {
  automatic,
  healthTone,
  ordered,
  state,
  workBlock,
  WORK_CHECKS,
  type Health,
  type HealthCheck,
  type Scope,
} from "../../domain/health.ts";
import type { Project } from "../../domain/project.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { Dialog, Empty } from "./common.tsx";

const SCOPE: Record<Scope, { icon: IconName; title: string; hint: string }> = {
  machine: { icon: "monitor", title: "Nesta máquina", hint: "vale para todos os repositórios · resolve uma vez" },
  repo: { icon: "folder", title: "Neste repositório", hint: "fica no git do projeto" },
};

/**
 * The project's screen while orch is stopped: one message in the middle, like an empty terminal, with how many items are
 * pending and where. What each item is and how to solve it lives in the health dialog, the same one as the top bar's.
 */
export function HealthPage({ project, health }: { project: Project; health: Health }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [open, setOpen] = useState(false);
  const count = health.pending.length;
  const where = (scope: Scope) =>
    health.checks.filter((c) => health.pending.some((p) => p.key === c.key) && c.scope === scope).length;
  const machine = where("machine"),
    repo = where("repo");
  const never = !count && health.reasons.includes("never");
  const checking = busy === "health-check";
  const check = (
    <button
      type="button"
      className={`btn ${count ? "" : "primary"}`}
      disabled={!!busy}
      onClick={() => studio.checkHealth(project.id)}
    >
      <Icon
        name={checking ? "spinner" : count ? "refresh" : "pulse"}
        size={14}
        className={checking ? "spin" : undefined}
      />
      {count ? tr("Verificar de novo") : tr("Verificar agora")}
    </button>
  );
  return (
    <div className="page stopped-page">
      <section className="stopped-panel">
        {count ? (
          <Empty
            large
            tone="bad"
            icon="lock"
            title={tr("O orch está parado neste projeto")}
            text={
              <>
                {tr(
                  machine && repo
                    ? "{n} pendência(s): {m} nesta máquina e {r} no repositório."
                    : machine
                      ? "{n} pendência(s) nesta máquina."
                      : "{n} pendência(s) no repositório.",
                  { n: count, m: machine, r: repo },
                )}{" "}
                {tr("Enquanto não forem resolvidas, nenhum card anda e nenhum comando do orch roda aqui.")}
              </>
            }
            action={
              <>
                <button type="button" className="btn primary" onClick={() => setOpen(true)}>
                  <Icon name="pulse" size={14} />
                  {tr("Abrir a saúde")}
                </button>
                {check}
              </>
            }
            note={
              <>
                {tr("ou rode")} <code>orch doctor --fix</code> {tr("no terminal")}
              </>
            }
          />
        ) : (
          <Empty
            large
            tone="you"
            icon="pulse"
            title={never ? tr("Esta máquina ainda não foi verificada") : tr("O orch ou o Python mudaram")}
            text={
              never
                ? tr(
                    "Depois de instalar ou atualizar o orch, o doctor roda uma vez antes de qualquer comando. Leva alguns segundos.",
                  )
                : tr(
                    "Desde a última verificação, o orch ou o Python mudaram: o doctor roda de novo antes de qualquer comando.",
                  )
            }
            action={check}
            note={tr("As verificações ficam guardadas: só voltam a rodar na próxima versão do orch ou do Python.")}
          />
        )}
      </section>
      {open && <HealthDialog project={project} health={health} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Both scopes, each item with its state and its way out. Also in Settings › Saúde. */
export function HealthPanel({ pid, health, compact = false }: { pid: string; health: Health; compact?: boolean }) {
  return (
    <div className="col" style={{ gap: 14 }}>
      {(["machine", "repo"] as Scope[]).map((scope) => {
        const checks = ordered(health.checks, scope).filter((c) => !compact || !c.ok || c.fixed);
        if (!checks.length && compact) return null;
        return (
          <section key={scope} className="health-group">
            <div className="health-group-head">
              <Icon name={SCOPE[scope].icon} size={15} />
              <b>{tr(SCOPE[scope].title)}</b>
              <span className="faint">{tr(SCOPE[scope].hint)}</span>
            </div>
            {checks.length ? (
              checks.map((c) => <HealthRow key={c.key} pid={pid} check={c} health={health} />)
            ) : (
              <div className="health-row faint">{tr("Ainda não verificado.")}</div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const HOW: Record<string, { label: string; tone: string }> = {
  auto: { label: "Automática", tone: "ok" },
  partial: { label: "Parcial", tone: "you" },
  manual: { label: "Você faz", tone: "" },
};

function HealthRow({ pid, check, health }: { pid: string; check: HealthCheck; health: Health }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const st = state(check);
  const how = !check.ok && check.how ? HOW[check.how] : undefined;
  const fixing = busy === `health-fix:${check.key}`;
  return (
    <div className="health-row">
      <span
        className={`health-mark ${st}`}
        aria-label={st === "ok" ? tr("ok") : st === "fail" ? tr("pendente") : tr("aviso")}
      >
        <Icon name={st === "ok" ? "check" : st === "fail" ? "close" : "alert"} size={12} stroke={2.6} />
      </span>
      <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
        <div className="row" style={{ gap: 8 }}>
          <b>{tr(check.name)}</b>
          {how && <span className={`chip ${how.tone}`}>{tr(how.label)}</span>}
          {!check.required &&
            !check.ok &&
            (WORK_CHECKS.includes(check.key) ? (
              <span className="bad-ink" style={{ fontSize: 11.5 }}>
                {tr("bloqueia cards e sessões")}
              </span>
            ) : (
              <span className="faint" style={{ fontSize: 11.5 }}>
                {tr("não bloqueia")}
              </span>
            ))}
        </div>
        <span className="faint">{check.detail}</span>
        {check.fixed && (
          <span className={check.fixed.startsWith("failed") ? "bad-ink" : "ok-ink"} style={{ fontSize: 12 }}>
            {check.fixed}
          </span>
        )}
        {!check.ok && check.how === "auto" && (
          <div>
            <button
              type="button"
              className="btn sm"
              disabled={!!busy}
              onClick={() => studio.checkHealth(pid, true, [check.key])}
            >
              <Icon name={fixing ? "spinner" : "bolt"} size={13} className={fixing ? "spin" : undefined} />
              {tr("Resolver")}
            </button>{" "}
            <span className="faint mono" style={{ fontSize: 11.5 }}>
              {check.fix}
            </span>
          </div>
        )}
        {!check.ok && check.how === "partial" && check.key === "sprint" && <SprintFix pid={pid} health={health} />}
        {!check.ok && check.how === "partial" && check.key !== "sprint" && (
          <div>
            <button
              type="button"
              className="btn sm"
              disabled={!!busy}
              onClick={() => studio.checkHealth(pid, true, [check.key], [check.key])}
            >
              <Icon name="check" size={13} />
              {tr("Confirmar e resolver")}
            </button>
          </div>
        )}
        {!check.ok && check.key === "context" && <AnalyzeButton pid={pid} />}
        {!check.ok && check.how === "manual" && check.fix && check.key !== "context" && <Command text={check.fix} />}
        {!check.ok && check.key === "git-user" && (
          <span className="faint" style={{ fontSize: 12 }}>
            {tr("ou preencha em Configurações › Perfil")}
          </span>
        )}
      </div>
    </div>
  );
}

/** The context comes from the init skill reading the code (minutes, in the background): Home follows it. */
function AnalyzeButton({ pid }: { pid: string }) {
  const studio = useStudio();
  const [state, setState] = useState<"idle" | "busy" | "started">("idle");
  return (
    <div className="row" style={{ gap: 8 }}>
      <button
        type="button"
        className="btn primary sm"
        disabled={state !== "idle"}
        onClick={async () => {
          setState("busy");
          try {
            await studio.api.analyzeProject(pid);
            setState("started");
            studio.toast("ok", "Análise do projeto começou");
          } catch (e) {
            setState("idle");
            studio.toast("error", e instanceof Error ? e.message : String(e));
          }
        }}
      >
        <Icon
          name={state === "busy" ? "spinner" : "sparkle"}
          size={12}
          className={state === "busy" ? "spin" : undefined}
        />
        {state === "started" ? tr("Analisando: acompanhe no início do projeto") : tr("Analisar o projeto")}
      </button>
    </div>
  );
}

function SprintFix({ pid, health }: { pid: string; health: Health }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const s = health.sprint;
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="chip">
          {s.start} → {s.end}
        </span>
        <span className="faint" style={{ fontSize: 12 }}>
          {tr("{n} dias úteis", { n: s.days })}
        </span>
        <button
          type="button"
          className="btn sm"
          disabled={!!busy}
          onClick={() => studio.checkHealth(pid, true, ["sprint"], ["sprint"])}
        >
          <Icon name="check" size={13} />
          {tr("Abrir a {name}", { name: s.name })}
        </button>
      </div>
      <span className="faint" style={{ fontSize: 12 }}>
        {tr(
          "Começa hoje para os cards poderem ser criados já. Outras datas: orch sprint add --start AAAA-MM-DD --days N",
        )}
      </span>
    </div>
  );
}

function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="health-cmd">
      <code>{text}</code>
      <button
        type="button"
        className="btn ghost sm"
        aria-label={tr("Copiar comando")}
        title={tr("Copiar comando")}
        onClick={() => {
          void navigator.clipboard?.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        <Icon name={copied ? "check" : "copy"} size={13} />
      </button>
    </div>
  );
}

/** The project's health from the top bar or a project card: whether all is well, what blocks, and every check with
 * its way out (the ones that passed too, so it is clear what was looked at). */
export function HealthDialog({ project, health, onClose }: { project: Project; health: Health; onClose: () => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const tone = healthTone(health);
  const auto = automatic(health);
  const work = workBlock(health);
  const warnings = health.checks.filter((c) => !c.ok && !c.required && !WORK_CHECKS.includes(c.key)).length;
  const unchecked = !health.ok && !health.pending.length;
  const title = unchecked
    ? health.reasons.includes("never")
      ? tr("Esta máquina ainda não foi verificada")
      : tr("O orch ou o Python mudaram")
    : health.pending.length
      ? tr("{n} pendência(s): o orch está parado", { n: health.pending.length })
      : work
        ? tr("Falta o contexto do projeto")
        : warnings
          ? tr("Em dia, com {n} aviso(s)", { n: warnings })
          : tr("Tudo em dia");
  const text = unchecked
    ? tr("O doctor roda uma vez antes de qualquer comando: verifique agora.")
    : health.pending.length
      ? tr(
          "Enquanto houver uma pendência obrigatória, nenhum comando do orch roda: nem no studio, nem no terminal, nem pelos agentes.",
        )
      : work
        ? tr(
            "O orch roda, mas nenhum card e nenhuma sessão começam antes da análise do projeto: é ela que faz os agentes entenderem o código antes de escrever.",
          )
        : warnings
          ? tr("Nada bloqueia o trabalho. Os avisos abaixo melhoram o que os agentes fazem.")
          : tr("Máquina e repositório verificados: cards e sessões podem começar.");
  return (
    <Dialog
      title={tr("Saúde de {name}", { name: project.name })}
      subtitle={tr("orch doctor desta máquina e deste repositório")}
      icon={<Icon name="pulse" />}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="faint spacer" style={{ fontSize: 12 }}>
            {health.checked &&
              tr("Verificado em {when} · orch {version}.", {
                when: new Date(health.checked).toLocaleString(),
                version: health.version,
              })}
          </span>
          <button type="button" className="btn" disabled={!!busy} onClick={() => studio.checkHealth(project.id)}>
            <Icon
              name={busy === "health-check" ? "spinner" : "refresh"}
              size={14}
              className={busy === "health-check" ? "spin" : undefined}
            />
            {tr("Verificar de novo")}
          </button>
          {auto.length > 0 && (
            <button
              type="button"
              className="btn primary"
              disabled={!!busy}
              onClick={() => studio.checkHealth(project.id, true, auto)}
            >
              <Icon name="bolt" size={14} />
              {tr("Resolver as automáticas ({n})", { n: auto.length })}
            </button>
          )}
        </>
      }
    >
      <div className={`health-summary ${tone}`}>
        <span className="health-summary-mark">
          <Icon
            name={tone === "ok" ? "check" : tone === "warn" ? "alert" : tone === "unknown" ? "pulse" : "close"}
            size={15}
            stroke={2.6}
          />
        </span>
        <div className="col" style={{ gap: 3 }}>
          <b>{title}</b>
          <span className="faint" style={{ fontSize: 12.5 }}>
            {text}
          </span>
        </div>
      </div>
      <HealthPanel pid={project.id} health={health} />
    </Dialog>
  );
}
