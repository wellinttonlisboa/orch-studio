// Updating orch from the studio: is there a newer orch (the rail popover, the status bar and the About dialog read it),
// and the dialog that installs it, refreshes the Orch Studio files of the chosen projects and waits for the studio to
// come back.
import { t } from "../i18n/index.ts";
import { useEffect, useState } from "react";
import type { StudioApi } from "../../application/ports.ts";
import type { Project, UpdateCheck, UpdateJob, UpdateStepId } from "../../domain/project.ts";
import { updateTarget } from "../../domain/update.ts";
import { useChromeStore } from "../chrome-store.ts";
import { useProjects, useSessionVersion, useStudio } from "../context.tsx";
import { Banner } from "../../shared/ui/ds/banner.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { Checkbox } from "../../shared/ui/ds/checkbox.tsx";
import { CodeLog } from "../../shared/ui/ds/code-log.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import {
  updateCardClassName,
  updateFooterActionsClassName,
  updateFooterHelperClassName,
  updateNotesItemClassName,
  updateNotesListClassName,
  updateProjectNameClassName,
  updateProjectRowClassName,
  updateSectionLabelClassName,
  updateStepBodyClassName,
  updateStepDotClassName,
  updateStepRowClassName,
  updateStepTimeClassName,
  updateStepsListClassName,
} from "../../shared/ui/ds/update-flow.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";

// One check for the whole page (rail, status bar and dialogs), asked again on demand.
let shared: UpdateCheck | null = null;
let pending: Promise<UpdateCheck | null> | null = null;
const listeners = new Set<(c: UpdateCheck | null) => void>();
let watching = 0;

function load(api: StudioApi, refresh = false): Promise<UpdateCheck | null> {
  if (pending && !refresh) return pending;
  pending = api
    .checkUpdate(refresh)
    .then((c) => {
      shared = c;
      listeners.forEach((l) => l(c));
      return c;
    })
    .catch(() => null)
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function useUpdateCheck(): [UpdateCheck | null, (refresh?: boolean) => Promise<UpdateCheck | null>] {
  const studio = useStudio();
  const [check, setCheck] = useState<UpdateCheck | null>(shared);
  useEffect(() => {
    listeners.add(setCheck);
    if (!shared) void load(studio.api);
    return () => {
      listeners.delete(setCheck);
    };
  }, [studio]);
  useEffect(() => {
    // the server checks on its own (twice a day, a checkout every few minutes): read its answer
    if (watching++)
      return () => {
        watching--;
      };
    const id = setInterval(() => void load(studio.api), 30 * 60_000);
    let last = Date.now();
    const back = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 5 * 60_000) {
        last = Date.now();
        void load(studio.api);
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      watching--;
      clearInterval(id);
      document.removeEventListener("visibilitychange", back);
    };
  }, [studio]);
  return [check, (refresh = true) => load(studio.api, refresh)];
}

const NOTES_SHOWN = 5;

/** Set just before the page reloads on the new version, so the studio can say the update is done. */
export const UPDATED_FLAG = "orch.updated";

const STEP_LABEL: Record<UpdateStepId, string> = {
  pull: "ui.pull.changes.from.the.orch.studio",
  skills: "ui.release.skills.that.changed.in.orch",
  install: "ui.install.the.cli.the.studio.and",
  app: "ui.rebuild.the.orch.studio.app",
  mod: "ui.update.the.claude.code.mod",
  files: "ui.update.orch.studio.files.in.the",
  restart: "ui.restart.the.studio",
};

function StepMark({ status }: { status: string }) {
  if (status === "done") return <DsIcon name="check" size={16} />;
  if (status === "failed") return <DsIcon name="x" size={16} />;
  if (status === "running") return <DsIcon name="spinner" size={16} className="animate-spin" />;
  return null;
}

function Helper({ children }: { children: string }) {
  return <span className={updateFooterHelperClassName()}>{children}</span>;
}

export function UpdateDialog({
  check,
  projects,
  onClose,
}: {
  check: UpdateCheck;
  projects: Project[];
  onClose: () => void;
}) {
  const studio = useStudio();
  const prepared = projects.filter((p) => p.initialized && p.exists);
  const [chosen, setChosen] = useState<Set<string>>(new Set(prepared.map((p) => p.id)));
  const [job, setJob] = useState<UpdateJob | null>(null);
  const [down, setDown] = useState(false);
  const [logOpen, setLogOpen] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // a job already running (another window, or this one reopened) shows its progress
    studio.api
      .updateJob()
      .then((j) => {
        if (j?.state === "running") setJob(j);
      })
      .catch(() => {});
  }, [studio]);

  useEffect(() => {
    if (job?.state !== "running") return;
    const id = setInterval(async () => {
      try {
        const next = await studio.api.updateJob();
        if (!next) {
          // a new server, without this job: back on the new code
          localStorage.setItem(UPDATED_FLAG, "1");
          window.location.reload();
          return;
        }
        setJob(next);
        setDown(false);
      } catch {
        setDown(true); // the server is restarting: keep asking until it answers again
      }
    }, 1200);
    return () => clearInterval(id);
  }, [job, studio]);

  const start = async () => {
    setError("");
    setLogOpen(null);
    try {
      setJob(await studio.api.startUpdate([...chosen]));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = (id: string, on: boolean) =>
    setChosen((c) => {
      const n = new Set(c);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const target = updateTarget(check);
  const steps = (job?.steps ?? []).filter((s) => s.status !== "skipped");
  const restarting = down || steps.some((s) => s.id === "restart" && s.status === "running");
  const failedStep = steps.find((s) => s.status === "failed");
  const showLog = logOpen ?? job?.state === "failed";

  let title = target ? t("ui.update.orch.to", { v: target }) : t("ui.update.orch");
  let sub = target
    ? t("overlay.update.dlg.confirmSub", { from: check.current, to: target })
    : t("overlay.update.dlg.confirmSubNoTarget", { v: check.current });
  let footer = (
    <>
      <Helper>{t("overlay.update.dlg.helperConfirm")}</Helper>
      <div className={updateFooterActionsClassName()}>
        <Button variant="neutral" onClick={onClose}>
          {t("ui.cancel")}
        </Button>
        <Button variant="primary" icon="update" onClick={start}>
          {t("ui.update.now")}
        </Button>
      </div>
    </>
  );
  if (job?.state === "failed") {
    title = t("overlay.update.dlg.titleFailed");
    sub = t("overlay.update.dlg.subFailed", { v: check.current });
    footer = (
      <>
        <Helper>{t("ui.the.update.stopped.the.progress.shows")}</Helper>
        <div className={updateFooterActionsClassName()}>
          <Button variant="neutral" onClick={onClose}>
            {t("ui.close")}
          </Button>
          <Button variant="primary" icon="refresh" onClick={start}>
            {t("ui.try.again")}
          </Button>
        </div>
      </>
    );
  } else if (job?.state === "done") {
    title = t("overlay.update.dlg.titleDone");
    sub = t("overlay.update.dlg.subDone", { v: target ?? check.current });
    footer = (
      <div className={updateFooterActionsClassName("ml-auto")}>
        <Button variant="primary" onClick={onClose}>
          {t("overlay.update.dlg.continue")}
        </Button>
      </div>
    );
  } else if (job) {
    title = restarting ? t("overlay.update.dlg.titleRestart") : t("overlay.update.dlg.titleRunning");
    sub = restarting ? t("ui.coming.back.on.the.new.version") : t("ui.takes.less.than.a.minute.working");
    footer = (
      <>
        <Helper>{restarting ? t("overlay.update.dlg.helperRestart") : t("overlay.update.dlg.helperRunning")}</Helper>
        <div className={updateFooterActionsClassName()}>
          <Button variant="neutral" onClick={onClose}>
            {t("ui.keep.using.the.studio")}
          </Button>
        </div>
      </>
    );
  }

  return (
    <Dialog
      drawer
      title={title}
      subtitle={sub}
      icon={<DsIcon name="update" size={20} />}
      onClose={onClose}
      footer={footer}
    >
      {job && (
        <section className="flex flex-col gap-2" aria-label={t("overlay.update.dlg.steps")}>
          <span className={updateSectionLabelClassName()}>{t("overlay.update.dlg.steps")}</span>
          <ol className={updateStepsListClassName()}>
            {steps.map((s) => (
              <li key={s.id} className={updateStepRowClassName(s.status)} data-status={s.status}>
                <span className={updateStepDotClassName(s.status)} aria-hidden="true">
                  <StepMark status={s.status} />
                </span>
                <span className={updateStepBodyClassName()}>
                  {t(STEP_LABEL[s.id])}
                  {s.detail && s.status !== "failed" ? (
                    <span className="text-faint">
                      {" "}
                      · {s.detail === "waiting for agents" ? t("ui.waiting.for.the.agents.to.finish") : s.detail}
                    </span>
                  ) : null}
                </span>
                <span className={updateStepTimeClassName()}>
                  {s.status === "done" ? `${s.seconds} s` : s.status === "running" ? t("ui.now") : ""}
                </span>
              </li>
            ))}
            {restarting && !failedStep && (
              <li className={updateStepRowClassName("running")}>
                <span className={updateStepDotClassName("running")} aria-hidden="true">
                  <StepMark status="running" />
                </span>
                <span className={updateStepBodyClassName()}>{t("ui.coming.back.on.the.new.version")}</span>
              </li>
            )}
          </ol>
        </section>
      )}
      {failedStep?.detail && (
        <Banner tone="bad" icon="alert" className="min-h-0">
          <span className="line-clamp-4 break-words">{failedStep.detail}</span>
        </Banner>
      )}
      {!job && check.available && check.notes.length > 0 && (
        <section className="flex flex-col gap-2">
          <span className={updateSectionLabelClassName()}>{t("overlay.update.whatsNew")}</span>
          <div className={updateCardClassName()}>
            <ul className={updateNotesListClassName()}>
              {check.notes.slice(0, NOTES_SHOWN).map((n) => (
                <li key={n} className={updateNotesItemClassName()}>
                  <span className="min-w-0 break-words">{n}</span>
                </li>
              ))}
              {check.notes.length > NOTES_SHOWN && (
                <li className="pl-[11px] text-[12.5px] text-faint">
                  {t("ui.and.n.more.changes", { n: check.notes.length - NOTES_SHOWN })}
                </li>
              )}
            </ul>
          </div>
        </section>
      )}
      {!job && check.skills.length > 0 && (
        <Banner tone="agent" icon="sparkle" className="min-h-0">
          {t("ui.orch.studio.skill.s.changed.in.2", { n: check.skills.length, names: check.skills.join(", ") })}
        </Banner>
      )}
      {!job && (
        <section className="flex flex-col gap-2" aria-labelledby="update-projects-label">
          <span id="update-projects-label" className={updateSectionLabelClassName()}>
            {t("ui.orch.studio.files.in.projects.skills")}
          </span>
          <div className={updateCardClassName()}>
            {prepared.map((p) => (
              <div key={p.id} className={updateProjectRowClassName()}>
                <Checkbox
                  className="min-h-11 flex-1 sm:min-h-9"
                  checked={chosen.has(p.id)}
                  onChange={(on) => toggle(p.id, on)}
                >
                  <span className={updateProjectNameClassName()}>{p.name}</span>
                </Checkbox>
                <span className={p.filesOutdated ? "text-xs text-you-ink" : "text-xs text-faint"}>
                  {p.filesOutdated
                    ? t(p.filesOutdated === 1 ? "ui.1.file.will.be.updated" : "ui.n.files.will.be.updated", {
                        n: p.filesOutdated,
                      })
                    : t("ui.files.up.to.date")}
                </span>
              </div>
            ))}
            {!prepared.length && (
              <span className="text-[12.5px] text-faint">{t("ui.no.project.prepared.for.orch.yet")}</span>
            )}
            <span className="pt-1 text-xs leading-normal text-faint">{t("ui.only.orch.studio.files.change.each")}</span>
          </div>
        </section>
      )}
      {error && (
        <Banner tone="bad" icon="alert" className="min-h-0">
          <span className="break-words">{error}</span>
        </Banner>
      )}
      {job?.log && (
        <div className="flex flex-col gap-2">
          <Button variant="ghost" className="self-start" aria-expanded={showLog} onClick={() => setLogOpen(!showLog)}>
            <DsIcon name="chevdown" size={16} className={showLog ? "rotate-180" : undefined} />
            {showLog ? t("overlay.update.dlg.hideLog") : t("overlay.update.dlg.showLog")}
          </Button>
          {showLog && <CodeLog className="max-h-[180px] rounded-[10px] border border-line">{job.log}</CodeLog>}
        </div>
      )}
    </Dialog>
  );
}

/** Said once, after the studio comes back on the new version. */
export function UpdateDoneDialog({ version, onClose }: { version: string; onClose: () => void }) {
  return (
    <Dialog
      drawer
      title={t("overlay.update.dlg.titleDone")}
      subtitle={t("overlay.update.dlg.subDone", { v: version })}
      icon={<DsIcon name="update" size={20} />}
      onClose={onClose}
      footer={
        <div className={updateFooterActionsClassName("ml-auto")}>
          <Button variant="primary" onClick={onClose}>
            {t("overlay.update.dlg.continue")}
          </Button>
        </div>
      }
    >
      <Banner tone="ok" icon="check" className="min-h-0">
        {t("overlay.update.dlg.doneNote")}
      </Banner>
    </Dialog>
  );
}

/** Where the update dialog opens from any entry point (rail popover, About dialog), and the done notice after a reload. */
export function UpdateHost() {
  const open = useChromeStore((s) => s.updateOpen);
  const closeUpdate = useChromeStore((s) => s.closeUpdate);
  const [check] = useUpdateCheck();
  const projects = useProjects();
  const version = useSessionVersion();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (localStorage.getItem(UPDATED_FLAG)) {
      localStorage.removeItem(UPDATED_FLAG);
      setDone(true);
    }
  }, []);
  return (
    <>
      {open && check && <UpdateDialog check={check} projects={projects} onClose={closeUpdate} />}
      {done && <UpdateDoneDialog version={version} onClose={() => setDone(false)} />}
    </>
  );
}
