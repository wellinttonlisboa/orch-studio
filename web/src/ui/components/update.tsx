// Updating orch from the studio: is there a newer orch (the banner on Projects and the status bar), and the dialog
// that installs it, refreshes the Orch Studio files of the chosen projects and waits for the studio to come back.
import { locale, t as tr } from "../i18n/index.ts";
import { useEffect, useState } from "react";
import type { StudioApi } from "../../application/ports.ts";
import type { Project, UpdateCheck, UpdateJob, UpdateStepId } from "../../domain/project.ts";
import { useStudio, useStudioState } from "../context.tsx";
import { Icon } from "../icons.tsx";
import { Dialog } from "./common.tsx";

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
      ? tr(
          check.changes === 1
            ? "Orch Studio em {path} tem 1 arquivo que ainda não foi instalado."
            : "Orch Studio em {path} tem {n} arquivos que ainda não foram instalados.",
          { path: check.source.path, n: check.changes },
        )
      : check.reason === "skills"
        ? tr("{n} skill(s) do Orch Studio mudaram sem versão: a atualização libera e leva para os projetos.", {
            n: check.skills.length,
          })
        : check.reason === "remote"
          ? tr(
              check.behind === 1
                ? "1 commit novo no repositório do Orch Studio."
                : "{n} commits novos no repositório do Orch Studio.",
              { n: check.behind },
            )
          : tr(
              "Atualiza o CLI, o studio e o app. Depois, os projetos recebem as skills, os templates e os subagentes novos.",
            );
  return (
    <>
      <section className="update-banner" aria-label={tr("Atualização do orch")}>
        <span className="update-mark" aria-hidden="true">
          <Icon name="arrowup" size={19} />
        </span>
        <div className="col" style={{ gap: 4, flex: "1 1 300px", minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <b style={{ fontSize: 15 }}>
              {check.latest && check.latest !== check.current
                ? tr("Nova versão do orch: {v}", { v: check.latest })
                : tr("Há mudanças novas no orch")}
            </b>
            <span className="update-pill mono">{tr("você usa a {v}", { v: check.current })}</span>
          </div>
          <span className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>
            {what}
          </span>
          {notes && check.notes.length > 0 && (
            <ul className="update-notes">
              {check.notes.map((n) => (
                <li key={n} className={check.reason === "changes" ? "mono" : ""}>
                  {n}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="row" style={{ gap: 8 }}>
          {check.notes.length > 0 && (
            <button className="btn update-ghost" onClick={() => setNotes(!notes)}>
              {notes ? tr("Esconder") : tr("O que mudou")}
            </button>
          )}
          <button className="btn update-go" onClick={() => setOpen(true)}>
            <Icon name="download" size={14} />
            {tr("Atualizar agora")}
          </button>
        </div>
      </section>
      {open && <UpdateDialog check={check} projects={projects} onClose={() => setOpen(false)} />}
    </>
  );
}

const STEP_LABEL: Record<UpdateStepId, string> = {
  pull: "Baixar as mudanças do repositório do Orch Studio",
  skills: "Liberar as skills que mudaram no Orch Studio",
  install: "Instalar o CLI, o studio e o app",
  app: "Recompilar o app Orch Studio",
  mod: "Atualizar o mod do Claude Code",
  files: "Atualizar os arquivos do Orch Studio nos projetos marcados",
  restart: "Reiniciar o studio",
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
    if (!job || job.state !== "running") return;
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
      title={target ? tr("Atualizar o orch para {v}", { v: target }) : tr("Atualizar o orch")}
      subtitle={
        running
          ? tr("Leva menos de um minuto. Os agentes rodando terminam antes do studio reiniciar.")
          : tr(
              "Instala a versão nova e, se quiser, atualiza os arquivos do Orch Studio nos projetos. O studio reinicia no fim.",
            )
      }
      icon={<Icon name="download" />}
      onClose={onClose}
      footer={
        job ? (
          job.state === "failed" ? (
            <>
              <span className="bad" style={{ fontSize: 12.5 }}>
                {tr("A atualização parou. O andamento mostra o motivo.")}
              </span>
              <button className="btn spacer" onClick={onClose}>
                {tr("Fechar")}
              </button>
              <button className="btn primary" onClick={start}>
                {tr("Tentar de novo")}
              </button>
            </>
          ) : (
            <button className="btn primary spacer" onClick={onClose}>
              {tr("Seguir usando o studio")}
            </button>
          )
        ) : (
          <>
            <button className="btn ghost spacer" onClick={onClose}>
              {tr("Cancelar")}
            </button>
            <button className="btn primary" onClick={start}>
              <Icon name="download" size={13} />
              {tr("Atualizar agora")}
            </button>
          </>
        )
      }
    >
      {job && (
        <ol className="update-steps">
          {steps.map((s) => (
            <li key={s.id} className={`update-step ${s.status}`}>
              <span className="update-dot" aria-hidden="true">
                {s.status === "done" ? (
                  <Icon name="check" size={11} stroke={3} />
                ) : s.status === "failed" ? (
                  <Icon name="close" size={11} stroke={3} />
                ) : null}
              </span>
              <span style={{ flex: 1 }}>
                {tr(STEP_LABEL[s.id])}
                {s.detail && s.status !== "failed" ? (
                  <span className="faint">
                    {" "}
                    · {s.detail === "waiting for agents" ? tr("esperando os agentes terminarem") : s.detail}
                  </span>
                ) : null}
              </span>
              <span className="faint mono" style={{ fontSize: 12 }}>
                {s.status === "done" ? `${s.seconds} s` : s.status === "running" ? tr("agora") : ""}
              </span>
            </li>
          ))}
          {restarting && (
            <li className="update-step running">
              <span className="update-dot" aria-hidden="true" />
              <span>{tr("Voltando com a versão nova…")}</span>
            </li>
          )}
        </ol>
      )}
      {!job && check.skills.length > 0 && (
        <div className="update-skills">
          <Icon name="sparkle" size={14} />
          <span>
            {tr(
              "{n} skill(s) do Orch Studio mudaram nesta versão e são liberadas antes de instalar, como patch e no seu nome, com a nota do CHANGELOG: {names}.",
              { n: check.skills.length, names: check.skills.join(", ") },
            )}
          </span>
        </div>
      )}
      {!job && (
        <fieldset className="update-projects">
          <legend>{tr("Arquivos do Orch Studio nos projetos (skills, templates, subagentes)")}</legend>
          {prepared.map((p) => (
            <label key={p.id} className="row" style={{ gap: 10, fontSize: 13.5, flexWrap: "nowrap" }}>
              <input type="checkbox" checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
              <span style={{ flex: 1 }}>{p.name}</span>
              <span className={p.filesOutdated ? "you" : "faint"} style={{ fontSize: 12 }}>
                {p.filesOutdated ? tr("{n} arquivos", { n: p.filesOutdated }) : tr("recebe o que vier na versão nova")}
              </span>
            </label>
          ))}
          {!prepared.length && (
            <span className="faint" style={{ fontSize: 12.5 }}>
              {tr("Nenhum projeto preparado para o orch ainda.")}
            </span>
          )}
          <span className="faint" style={{ fontSize: 12, lineHeight: 1.5 }}>
            {tr(
              "Só os arquivos do Orch Studio mudam. O contexto, a configuração e os cards de cada projeto ficam como estão.",
            )}
          </span>
        </fieldset>
      )}
      {error && (
        <span className="bad" style={{ fontSize: 12.5 }}>
          {error}
        </span>
      )}
      {job && job.log && (
        <div className="col" style={{ gap: 8 }}>
          <button className="btn ghost sm" style={{ alignSelf: "flex-start" }} onClick={() => setLog(!log)}>
            <Icon name="down" size={12} />
            {log ? tr("Esconder o andamento") : tr("Ver o andamento")}
          </button>
          {log && <pre className="rv-log setup-log">{job.log}</pre>}
        </div>
      )}
    </Dialog>
  );
}

/** About Orch Studio: the version, where it was installed from and whether a newer one is out. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [check, recheck] = useUpdateCheck();
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const projects = useStudioState((s) => s.projects);
  const version = useStudioState((s) => s.version);
  useEffect(() => {
    void studio.loadProjects();
  }, [studio]);
  const again = async () => {
    setChecking(true);
    try {
      await recheck(true);
    } finally {
      setChecking(false);
    }
  };
  const from = !check
    ? ""
    : check.source.kind === "checkout"
      ? tr("checkout em {path}", { path: check.source.path })
      : check.source.kind === "index"
        ? tr("registro de pacotes ({index})", { index: check.source.index })
        : tr("não registrado: rode ./install.sh uma vez");
  if (updating && check) return <UpdateDialog check={check} projects={projects} onClose={onClose} />;
  return (
    <Dialog title={tr("Sobre o Orch Studio")} icon={<Icon name="info" />} onClose={onClose}>
      <div className="about">
        <img src="/icon.svg" alt="" width={96} height={96} className="about-icon" />
        <div className="col" style={{ gap: 8, alignItems: "center", textAlign: "center" }}>
          <img src="/orch-logo.png" alt="Orch Studio" height={30} className="about-logo" />
          <span className="about-version mono">orch {check?.current || version}</span>
          <span className="faint" style={{ fontSize: 13, maxWidth: 400, lineHeight: 1.5 }}>
            {tr("O fluxo do card à produção: os agentes escrevem, o desenvolvedor decide.")}
          </span>
        </div>
        <dl className="about-rows">
          <dt>{tr("Situação")}</dt>
          <dd>
            {!check ? (
              tr("Verificando…")
            ) : check.available ? (
              <span className="about-state agent">
                <span className="about-dot new" />
                {check.latest && check.latest !== check.current
                  ? tr("Nova versão: {v}", { v: check.latest })
                  : tr("Há mudanças novas")}
              </span>
            ) : check.error ? (
              <span className="about-state you" title={check.error}>
                <span className="about-dot warn" />
                {tr("Não deu para verificar")}
              </span>
            ) : (
              <span className="about-state ok">
                <span className="about-dot ok" />
                {tr("Em dia")}
              </span>
            )}
          </dd>
          {check && check.ts > 0 && (
            <>
              <dt>{tr("Última verificação")}</dt>
              <dd>
                {new Date(check.ts * 1000).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}
                <span className="faint"> · {tr("o studio verifica sozinho duas vezes por dia")}</span>
              </dd>
            </>
          )}
          <dt>{tr("Instalado a partir de")}</dt>
          <dd className="mono" style={{ fontSize: 12, wordBreak: "break-all" }}>
            {from}
          </dd>
        </dl>
        <div className="row" style={{ gap: 8, justifyContent: "center" }}>
          <button className={`btn ${check?.available ? "" : "primary glow"}`} disabled={checking} onClick={again}>
            <Icon name="refresh" size={13} />
            {checking ? tr("Verificando…") : tr("Verificar atualizações")}
          </button>
          {check?.available && (
            <button className="btn primary glow" onClick={() => setUpdating(true)}>
              <Icon name="download" size={13} />
              {tr("Atualizar agora")}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
