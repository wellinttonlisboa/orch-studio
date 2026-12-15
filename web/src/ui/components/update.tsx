// Updating orch from the studio: is there a newer orch (the banner on Projects and the status bar), and the dialog
// that installs it, refreshes the Orch Studio files of the chosen projects and waits for the studio to come back.
import { t } from "../i18n/index.ts";
import { useEffect, useState } from "react";
import type { StudioApi } from "../../application/ports.ts";
import type { Project, UpdateCheck, UpdateJob, UpdateStepId } from "../../domain/project.ts";
import { useStudio } from "../context.tsx";
import { Dialog } from "../../shared/ui/ds/dialog.tsx";
import { Button } from "../../shared/ui/ds/button.tsx";
import { CodeLog } from "../../shared/ui/ds/code-log.tsx";
import {
  updateBannerClassName,
  updateBannerGhostButtonClassName,
  updateBannerMarkClassName,
  updateNotesItemClassName,
  updateNotesListClassName,
  updateProjectNameClassName,
  updateProjectRowClassName,
  updateProjectsCardClassName,
  updateSectionLabelClassName,
  updateSkillsCalloutClassName,
  updateStepBodyClassName,
  updateStepDotClassName,
  updateStepRowClassName,
  updateStepsListClassName,
  updateVersionPillClassName,
} from "../../shared/ui/ds/update-flow.tsx";
import { DsIcon } from "../../shared/ui/icons/index.ts";

// One check for the whole page (banner and status bar), asked again on demand.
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

export function UpdateBanner({ projects }: { projects: Project[] }) {
  const [check] = useUpdateCheck();
  const [notes, setNotes] = useState(false);
  const [open, setOpen] = useState(false);
  if (!check) return null;

  if (!check.available) return null; // nothing new: the version and "Check for updates" live in About
  const what =
    check.reason === "changes"
      ? t(check.changes === 1 ? "ui.orch.studio.at.has.1.file" : "ui.orch.studio.at.has.files.not", {
          path: check.source.path,
          n: check.changes,
        })
      : check.reason === "skills"
        ? t("ui.orch.studio.skill.s.changed.without.2", {
            n: check.skills.length,
          })
        : check.reason === "remote"
          ? t(check.behind === 1 ? "ui.1.new.commit.in.the.orch" : "ui.new.commits.in.the.orch.studio", {
              n: check.behind,
            })
          : t("ui.updates.the.cli.the.studio.and");
  return (
    <>
      <section className={updateBannerClassName()} aria-label={t("ui.orch.update")}>
        <span className={updateBannerMarkClassName()} aria-hidden="true">
          <DsIcon name="update" size={20} />
        </span>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-[15px]">
              {check.latest && check.latest !== check.current
                ? t("ui.new.orch.version", { v: check.latest })
                : t("ui.orch.has.new.changes")}
            </b>
            <span className={updateVersionPillClassName()}>{t("ui.you.have", { v: check.current })}</span>
          </div>
          <span className="text-sm leading-normal text-muted">{what}</span>
          {notes && check.notes.length > 0 && (
            <ul className={updateNotesListClassName()}>
              {check.notes.slice(0, NOTES_SHOWN).map((n) => (
                <li key={n} className={updateNotesItemClassName()}>
                  <DsIcon name="check" size={16} className="mt-[3px] shrink-0 text-ok-ink" />
                  <span className="min-w-0 break-words">{n}</span>
                </li>
              ))}
              {check.notes.length > NOTES_SHOWN && (
                <li className={updateNotesItemClassName("pl-[21px] text-faint")}>
                  {t("ui.and.n.more.changes", { n: check.notes.length - NOTES_SHOWN })}
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {check.notes.length > 0 && (
            <Button
              variant="ghost"
              size={32}
              className={updateBannerGhostButtonClassName()}
              onClick={() => setNotes(!notes)}
            >
              {notes ? t("ui.hide") : t("ui.what.changed")}
            </Button>
          )}
          <Button variant="primary" size={32} onClick={() => setOpen(true)}>
            <DsIcon name="download" size={16} />
            {t("ui.update.now")}
          </Button>
        </div>
      </section>
      {open && <UpdateDialog check={check} projects={projects} onClose={() => setOpen(false)} />}
    </>
  );
}

const NOTES_SHOWN = 5;

const STEP_LABEL: Record<UpdateStepId, string> = {
  pull: "ui.pull.changes.from.the.orch.studio",
  skills: "ui.release.skills.that.changed.in.orch",
  install: "ui.install.the.cli.the.studio.and",
  app: "ui.rebuild.the.orch.studio.app",
  mod: "ui.update.the.claude.code.mod",
  files: "ui.update.orch.studio.files.in.the",
  restart: "ui.restart.the.studio",
};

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
  const [restarting, setRestarting] = useState(false);
  const [log, setLog] = useState(false);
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
          window.location.reload();
          return;
        } // a new server, without this job: back on the new code
        setJob(next);
        if (next.steps.some((s) => s.id === "restart" && s.status === "running")) setRestarting(true);
      } catch {
        setRestarting(true); // the server is restarting: keep asking until it answers again
      }
    }, 1200);
    return () => clearInterval(id);
  }, [job, restarting, studio]);

  const start = async () => {
    setError("");
    try {
      setJob(await studio.api.startUpdate([...chosen]));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = (id: string) =>
    setChosen((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const running = job?.state === "running";
  const target = check.latest && check.latest !== check.current ? check.latest : null;
  const steps = job?.steps ?? [];

  return (
    <Dialog
      title={target ? t("ui.update.orch.to", { v: target }) : t("ui.update.orch")}
      subtitle={running ? t("ui.takes.less.than.a.minute.running") : t("ui.installs.the.new.version.and.if")}
      icon={<DsIcon name="download" />}
      onClose={onClose}
      footer={
        job ? (
          job.state === "failed" ? (
            <>
              <span className="text-[12.5px] text-bad-ink">{t("ui.the.update.stopped.the.progress.shows")}</span>
              <Button variant="ghost" className="ml-auto" onClick={onClose}>
                {t("ui.close")}
              </Button>
              <Button variant="primary" onClick={start}>
                {t("ui.try.again")}
              </Button>
            </>
          ) : (
            <Button variant="primary" className="ml-auto" onClick={onClose}>
              {t("ui.keep.using.the.studio")}
            </Button>
          )
        ) : (
          <>
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              {t("ui.cancel")}
            </Button>
            <Button variant="primary" icon="update" onClick={start}>
              {t("ui.update.now")}
            </Button>
          </>
        )
      }
    >
      {job && (
        <ol className={updateStepsListClassName()}>
          {steps.map((s) => (
            <li key={s.id} className={updateStepRowClassName(s.status)}>
              <span className={updateStepDotClassName(s.status)} aria-hidden="true">
                {s.status === "done" ? (
                  <DsIcon name="check" size={16} />
                ) : s.status === "failed" ? (
                  <DsIcon name="x" size={16} />
                ) : null}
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
              <span className="font-mono text-xs text-faint">
                {s.status === "done" ? `${s.seconds} s` : s.status === "running" ? t("ui.now") : ""}
              </span>
            </li>
          ))}
          {restarting && (
            <li className={updateStepRowClassName("running")}>
              <span className={updateStepDotClassName("running")} aria-hidden="true" />
              <span>{t("ui.coming.back.on.the.new.version")}</span>
            </li>
          )}
        </ol>
      )}
      {!job && check.skills.length > 0 && (
        <div className={updateSkillsCalloutClassName()}>
          <DsIcon name="sparkle" size={16} />
          <span>
            {t("ui.orch.studio.skill.s.changed.in.2", { n: check.skills.length, names: check.skills.join(", ") })}
          </span>
        </div>
      )}
      {!job && (
        <section className="flex flex-col gap-1.5" aria-labelledby="update-projects-label">
          <span id="update-projects-label" className={updateSectionLabelClassName()}>
            {t("ui.orch.studio.files.in.projects.skills")}
          </span>
          <div className={updateProjectsCardClassName()}>
            {prepared.map((p) => (
              <label key={p.id} className={updateProjectRowClassName()}>
                <input
                  type="checkbox"
                  className="size-4 shrink-0 cursor-pointer accent-violet"
                  checked={chosen.has(p.id)}
                  onChange={() => toggle(p.id)}
                />
                <span className={updateProjectNameClassName()}>{p.name}</span>
                <span className={p.filesOutdated ? "text-xs text-you-ink" : "text-xs text-faint"}>
                  {p.filesOutdated
                    ? t(p.filesOutdated === 1 ? "ui.1.file.will.be.updated" : "ui.n.files.will.be.updated", {
                        n: p.filesOutdated,
                      })
                    : t("ui.files.up.to.date")}
                </span>
              </label>
            ))}
            {!prepared.length && (
              <span className="text-[12.5px] text-faint">{t("ui.no.project.prepared.for.orch.yet")}</span>
            )}
            <span className="text-xs leading-normal text-faint">{t("ui.only.orch.studio.files.change.each")}</span>
          </div>
        </section>
      )}
      {error && <span className="text-[12.5px] text-bad-ink">{error}</span>}
      {job?.log && (
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setLog(!log)}>
            <DsIcon name="chevdown" size={16} />
            {log ? t("ui.hide.progress") : t("ui.see.progress")}
          </Button>
          {log && (
            <CodeLog className="mt-1.5 max-h-[220px] rounded-b-xl border border-line opacity-60">{job.log}</CodeLog>
          )}
        </div>
      )}
    </Dialog>
  );
}
