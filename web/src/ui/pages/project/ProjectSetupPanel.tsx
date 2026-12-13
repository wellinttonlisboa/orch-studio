import type { InitStatus } from "../../../application/ports.ts";
import { workBlock, type Health } from "../../../domain/health.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useProjectHealth, useStudio } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { startNew, useWorkBlock } from "../../components/new-menu.tsx";

const BLOCK_LABEL: Record<string, string> = {
  project: "o que o sistema faz",
  stack: "stack",
  map: "mapa do código",
  architecture: "arquitetura",
  conventions: "convenções",
};

const INSTALL_CMD = "curl -fsSL https://claude.ai/install.sh | bash";

type StepState = "done" | "now" | "bad" | "next";

function setupStep(status: InitStatus | null, health: Health | undefined): number {
  if (!status?.claude) return 0;
  if (status.running || status.needed) return 1;
  if (workBlock(health)?.key === "context") return 1;
  const pending = health?.pending.length ?? 0;
  if (pending > 0) return 2;
  return 4;
}

export function needsProjectSetup(
  status: InitStatus | null,
  health: Health | undefined,
  blocked: string | null,
): boolean {
  if (!status?.prepared) return true;
  if (!status.claude || status.running || status.needed) return true;
  if (workBlock(health)?.key === "context") return true;
  if (blocked) return true;
  if ((health?.pending.length ?? 0) > 0) return true;
  return false;
}

export function ProjectSetupPanel({ pid }: { pid: string }) {
  const studio = useStudio();
  const health = useProjectHealth(pid);
  const blocked = useWorkBlock(pid);
  const [status, setStatus] = useState<InitStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const wasRunning = useRef(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      studio.api
        .initStatus(pid)
        .then((s) => {
          if (alive) setStatus(s);
        })
        .catch(() => {});
    void load();
    const id = setInterval(load, status?.running ? 2000 : 20000);
    const visible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", visible);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", visible);
    };
  }, [pid, studio, status?.running]);

  useEffect(() => {
    if (!status) return;
    if (wasRunning.current && !status.running) {
      if (status.needed) studio.toast("error", tr("A análise do projeto terminou sem preencher tudo"));
      else studio.toast("ok", tr("Análise do projeto concluída"));
    }
    wasRunning.current = status.running;
  }, [status, studio]);

  if (!needsProjectSetup(status, health, blocked)) return null;

  const act = async (call: () => Promise<InitStatus>) => {
    setBusy(true);
    try {
      setStatus(await call());
    } catch (e) {
      studio.toast("error", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const now = setupStep(status, health);
  const semclaude = status !== null && !status.agent && !status.claude;
  const title =
    now >= 4
      ? tr("Projeto pronto para os agentes")
      : semclaude
        ? tr("Falta o Claude Code")
        : status?.running
          ? tr("Preparando o projeto · lendo o código")
          : tr("Preparar o projeto para os agentes");

  const badge =
    now >= 4 ? tr("4 de 4") : status?.running ? tr("etapa 2 de 4") : tr("etapa {n} de 4", { n: Math.min(now + 1, 4) });

  const steps: {
    icon: "bot" | "sparkle" | "pulse" | "rocket";
    title: string;
    detail: string;
    cta: string;
    done: string;
    next: string;
  }[] = [
    {
      icon: "bot",
      title: tr("Ligar ao Claude Code"),
      detail: semclaude
        ? tr("O Claude Code não está instalado nesta máquina. Instale com: {cmd}", { cmd: INSTALL_CMD })
        : tr("Cria o CLAUDE.md e a pasta .claude/ com as skills, os subagentes e as permissões do fluxo."),
      cta: semclaude ? tr("Verificar de novo") : tr("Ligar ao Claude Code"),
      done: tr("CLAUDE.md e .claude/ criados"),
      next: tr("criar o CLAUDE.md"),
    },
    {
      icon: "sparkle",
      title: tr("Analisar o projeto"),
      detail: status?.running
        ? tr("A skill init está lendo o código e preenche o AGENTS.md e o .orch/context/. Leva alguns minutos.")
        : tr("Preenche o AGENTS.md (arquitetura, convenções) para os agentes entenderem o projeto antes de escrever."),
      cta: status?.running ? tr("Ver o que está lendo") : tr("Analisar o projeto"),
      done: tr("AGENTS.md e contexto prontos"),
      next: tr("ler o código"),
    },
    {
      icon: "pulse",
      title: tr("Conferir a saúde"),
      detail: tr(
        "O Doctor confere o git, a versão do Orch Studio e o contexto. Pendências obrigatórias travam os agentes.",
      ),
      cta: tr("Rodar o doctor"),
      done: tr("Doctor em dia"),
      next: tr("rodar o doctor"),
    },
    {
      icon: "rocket",
      title: tr("Pronto para os agentes"),
      detail: tr("Cards e sessões liberados. O primeiro card pode começar pelo refinamento."),
      cta: tr("Criar o primeiro card"),
      done: tr("Cards e sessões liberados"),
      next: tr("criar o primeiro card"),
    },
  ];

  const stepExtra = (i: number, state: StepState): ReactNode => {
    if (i !== 1 || state !== "now") return null;
    if (status?.running && status.log) {
      return (
        <>
          <button type="button" className="kanban-setup-log-toggle" onClick={() => setShowLog((v) => !v)}>
            <DsIcon name="chevdown" size={12} className={showLog ? "rotate-180" : ""} />
            {showLog ? tr("Esconder o andamento") : tr("Ver o que está lendo")}
          </button>
          {showLog && <pre className="kanban-setup-log">{status.log}</pre>}
        </>
      );
    }
    if (!status?.running && status?.needed && !status.agent) {
      return <span className="text-[12.5px] text-muted">{tr("Instale o Claude Code para fazer a análise.")}</span>;
    }
    if (!status?.running && status?.needed) {
      return (
        <span className="text-[12.5px] text-muted">
          {tr("Falta no AGENTS.md: {missing}.", {
            missing: status.empty.map((b) => tr(BLOCK_LABEL[b] ?? b)).join(", "),
          })}
        </span>
      );
    }
    return null;
  };

  const onStepPrimary = (i: number) => {
    if (i === 0) return void act(() => studio.api.prepareProject(pid));
    if (i === 1) {
      if (status?.running) setShowLog(true);
      else void act(() => studio.api.analyzeProject(pid));
      return;
    }
    if (i === 2) navigate(href.doctor(pid));
    if (i === 3) startNew(pid, "card");
  };

  return (
    <section className="kanban-setup">
      <div className="kanban-setup-head">
        <div className="min-w-0 flex-[1_1_300px]">
          <h3 className="m-0 text-base font-semibold text-text">{title}</h3>
          <p className="m-0 mt-1 text-[12.5px] text-muted">
            {now >= 4
              ? tr("Tudo certo. O quadro abaixo já aceita cards e sessões.")
              : tr("Quatro etapas. Enquanto isso, cards e sessões esperam; o resto do studio funciona.")}
          </p>
        </div>
        <span
          className={`kanban-setup-badge ${semclaude ? "kanban-setup-badge--bad" : now >= 4 ? "kanban-setup-badge--ok" : status?.running ? "kanban-setup-badge--agent" : ""}`}
        >
          <span className={status?.running ? "animate-pulse" : ""} aria-hidden />
          {badge}
        </span>
      </div>
      <ol className="kanban-setup-steps" aria-label={tr("Etapas do preparo")}>
        {steps.map((st, i) => {
          const state: StepState = semclaude && i === 0 ? "bad" : i < now ? "done" : i === now ? "now" : "next";
          const primaryDisabled =
            busy || (i === 0 && false) || (i === 1 && !status?.running && (!status?.agent || !status?.claude));
          return (
            <li
              key={st.title}
              className="kanban-setup-step"
              data-state={state}
              aria-current={state === "now" || state === "bad" ? "step" : undefined}
            >
              <div className="kanban-setup-step-node-wrap">
                <span className="kanban-setup-node" aria-hidden="true">
                  {state === "done" ? (
                    <DsIcon name="check" size={18} className="text-ok-ink" />
                  ) : state === "bad" ? (
                    <DsIcon name="alert" size={18} className="text-bad-ink" />
                  ) : (
                    <DsIcon name={st.icon} size={18} />
                  )}
                </span>
                {i < steps.length - 1 && (
                  <span className="kanban-setup-line" aria-hidden="true">
                    <span style={{ width: i < now ? "100%" : "0%" }} />
                  </span>
                )}
              </div>
              <div className="kanban-setup-card">
                <div className="kanban-setup-step-label">
                  {tr("Etapa {n}", { n: i + 1 })}
                  {state === "done"
                    ? tr(" · feita")
                    : state === "bad"
                      ? tr(" · travada")
                      : state === "now"
                        ? status?.running && i === 1
                          ? tr(" · rodando")
                          : tr(" · agora")
                        : ""}
                </div>
                <div className="font-semibold text-text">{st.title}</div>
                <div className="text-[12.5px] leading-snug text-muted">{st.detail}</div>
                {stepExtra(i, state)}
                <div className="kanban-setup-actions">
                  {state === "now" || state === "bad" ? (
                    <>
                      <Button variant="primary" size={32} disabled={primaryDisabled} onClick={() => onStepPrimary(i)}>
                        {st.cta}
                      </Button>
                      {state === "bad" && (
                        <Button
                          variant="ghost"
                          size={32}
                          onClick={() => {
                            void navigator.clipboard?.writeText(INSTALL_CMD);
                            studio.toast("ok", tr("Comando copiado"));
                          }}
                        >
                          {tr("Copiar comando")}
                        </Button>
                      )}
                      {state === "now" && status?.running && i === 1 && (
                        <Button
                          variant="ghost"
                          size={32}
                          disabled={busy}
                          onClick={() => act(() => studio.api.stopAnalysis(pid))}
                        >
                          {tr("Parar")}
                        </Button>
                      )}
                    </>
                  ) : state === "done" ? (
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ok-ink">
                      <DsIcon name="check" size={14} />
                      {st.done}
                    </span>
                  ) : (
                    <span className="text-[12.5px] text-faint">
                      {tr("Depois:")} {st.next}
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
