import type { InitStatus } from "../../../application/ports.ts";
import { workBlock, type Health } from "../../../domain/health.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useProjectHealth, useStudio } from "../../context.tsx";
import { t } from "../../i18n/index.ts";
import { href, navigate } from "../../router/index.ts";
import { startNew, useWorkBlock } from "../../components/new-menu.tsx";

const BLOCK_LABEL: Record<string, import("../../i18n/index.ts").I18nKey> = {
  project: "ui.what.the.system.does",
  stack: "ui.stack",
  map: "ui.code.map",
  architecture: "ui.architecture",
  conventions: "ui.conventions.2",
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
      if (status.needed) studio.toast("error", t("ui.the.project.analysis.ended.without.filling"));
      else studio.toast("ok", t("ui.project.analysis.done"));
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
      ? t("ui.project.ready.for.agents")
      : semclaude
        ? t("ui.claude.code.is.missing")
        : status?.running
          ? t("ui.preparing.project.reading.code")
          : t("ui.prepare.the.project.for.agents");

  const badge =
    now >= 4
      ? t("ui.4.of.4")
      : status?.running
        ? t("ui.stage.2.of.4")
        : t("ui.stage.of.4", { n: Math.min(now + 1, 4) });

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
      title: t("ui.link.to.claude.code"),
      detail: semclaude
        ? t("ui.claude.code.is.not.installed.on", { cmd: INSTALL_CMD })
        : t("ui.creates.claude.md.and.the.claude"),
      cta: semclaude ? t("ui.check.again") : t("ui.link.to.claude.code"),
      done: t("ui.claude.md.and.claude.created"),
      next: t("ui.create.claude.md"),
    },
    {
      icon: "sparkle",
      title: t("ui.analyze.the.project"),
      detail: status?.running
        ? t("ui.the.init.skill.is.reading.the")
        : t("ui.fills.agents.md.architecture.conventions.so"),
      cta: status?.running ? t("ui.see.what.it.is.reading") : t("ui.analyze.the.project"),
      done: t("ui.agents.md.and.context.ready"),
      next: t("ui.read.the.code"),
    },
    {
      icon: "pulse",
      title: t("ui.check.health"),
      detail: t("ui.doctor.checks.git.orch.studio.version"),
      cta: t("ui.run.doctor"),
      done: t("ui.doctor.up.to.date"),
      next: t("ui.run.doctor.2"),
    },
    {
      icon: "rocket",
      title: t("ui.ready.for.agents"),
      detail: t("ui.cards.and.sessions.unlocked.the.first"),
      cta: t("ui.create.the.first.card"),
      done: t("ui.cards.and.sessions.unlocked"),
      next: t("ui.create.the.first.card.2"),
    },
  ];

  const stepExtra = (i: number, state: StepState): ReactNode => {
    if (i !== 1 || state !== "now") return null;
    if (status?.running && status.log) {
      return (
        <>
          <button type="button" className="kanban-setup-log-toggle" onClick={() => setShowLog((v) => !v)}>
            <DsIcon name="chevdown" size={12} className={showLog ? "rotate-180" : ""} />
            {showLog ? t("ui.hide.progress") : t("ui.see.what.it.is.reading")}
          </button>
          {showLog && <pre className="kanban-setup-log">{status.log}</pre>}
        </>
      );
    }
    if (!status?.running && status?.needed && !status.agent) {
      return <span className="text-[12.5px] text-muted">{t("ui.install.claude.code.to.run.the")}</span>;
    }
    if (!status?.running && status?.needed) {
      return (
        <span className="text-[12.5px] text-muted">
          {t("ui.missing.from.agents.md", {
            missing: status.empty.map((b) => t(BLOCK_LABEL[b] ?? b)).join(", "),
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
            {now >= 4 ? t("ui.all.set.the.board.below.already") : t("ui.four.stages.meanwhile.cards.and.sessions")}
          </p>
        </div>
        <span
          className={`kanban-setup-badge ${semclaude ? "kanban-setup-badge--bad" : now >= 4 ? "kanban-setup-badge--ok" : status?.running ? "kanban-setup-badge--agent" : ""}`}
        >
          <span className={status?.running ? "animate-pulse" : ""} aria-hidden />
          {badge}
        </span>
      </div>
      <ol className="kanban-setup-steps" aria-label={t("ui.setup.stages")}>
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
                  {t("ui.stage.2", { n: i + 1 })}
                  {state === "done"
                    ? t("ui.done.7")
                    : state === "bad"
                      ? t("ui.stuck")
                      : state === "now"
                        ? status?.running && i === 1
                          ? t("ui.running.2")
                          : t("ui.now.2")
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
                            studio.toast("ok", t("ui.command.copied"));
                          }}
                        >
                          {t("ui.copy.command")}
                        </Button>
                      )}
                      {state === "now" && status?.running && i === 1 && (
                        <Button
                          variant="ghost"
                          size={32}
                          disabled={busy}
                          onClick={() => act(() => studio.api.stopAnalysis(pid))}
                        >
                          {t("ui.stop")}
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
                      {t("ui.then.3")} {st.next}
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
