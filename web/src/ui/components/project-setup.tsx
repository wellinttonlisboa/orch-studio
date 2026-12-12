// The last step of preparing a project, on Home: linked to Claude Code and its code read by the init skill,
// which fills AGENTS.md and .orch/context/. The reading runs in the background; this banner follows it.
import { t as tr } from "../i18n/index.ts";
import { useEffect, useRef, useState } from "react";
import type { InitStatus } from "../../application/ports.ts";
import { useStudio } from "../context.tsx";
import { Icon } from "../icons.tsx";

const BLOCK_LABEL: Record<string, string> = {
  project: "o que o sistema faz",
  stack: "stack",
  map: "mapa do código",
  architecture: "arquitetura",
  conventions: "convenções",
};

export function ProjectSetup({ pid }: { pid: string }) {
  const studio = useStudio();
  const [status, setStatus] = useState<InitStatus | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [busy, setBusy] = useState(false);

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
    // the desktop app and browsers slow timers down in a hidden window: ask again as soon as it shows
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
    // the reading just ended: say how it went, the banner alone may simply vanish
    if (!status) return;
    if (wasRunning.current && !status.running) {
      if (status.needed) studio.toast("error", "A análise do projeto terminou sem preencher tudo");
      else studio.toast("ok", "Análise do projeto concluída");
    }
    wasRunning.current = status.running;
  }, [status, studio]);

  if (!status || !status.prepared || (!status.running && !status.needed && status.claude)) return null;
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
  const missing = status.empty.map((b) => tr(BLOCK_LABEL[b] ?? b)).join(", ");

  return (
    <section className={`card setup ${status.running ? "on" : ""}`}>
      <span className={`setup-mark ${status.running ? "on" : ""}`}>
        {status.running ? <Icon name="spinner" size={15} /> : <Icon name="sparkle" size={15} />}
      </span>
      <div className="col" style={{ gap: 4, flex: 1, minWidth: 0 }}>
        <b>
          {status.running
            ? tr("O Claude está lendo o código do projeto")
            : !status.claude
              ? tr("Falta ligar o projeto ao Claude Code")
              : tr("O projeto ainda não tem contexto para os agentes")}
        </b>
        <span className="faint" style={{ fontSize: 13 }}>
          {status.running
            ? tr(
                "Ele preenche o AGENTS.md e o .orch/context/ (o que o sistema faz, arquitetura, convenções). Leva alguns minutos; dá para seguir usando o studio.",
              )
            : !status.claude
              ? tr("Cria o CLAUDE.md e a pasta .claude/ com as skills, os subagentes e as permissões do fluxo.")
              : tr("Falta no AGENTS.md: {missing}. Com isso os agentes entendem o projeto antes de escrever.", {
                  missing,
                })}
          {!status.running && status.needed && !status.agent && (
            <> {tr("Instale o Claude Code para fazer a análise.")}</>
          )}
        </span>
        {status.running && status.log && (
          <button className="btn ghost sm" style={{ alignSelf: "flex-start" }} onClick={() => setShowLog(!showLog)}>
            <Icon name="down" size={12} />
            {showLog ? tr("Esconder o andamento") : tr("Ver o andamento")}
          </button>
        )}
        {showLog && status.running && status.log && <pre className="rv-log setup-log">{status.log}</pre>}
      </div>
      {status.running ? (
        <button className="btn sm" disabled={busy} onClick={() => act(() => studio.api.stopAnalysis(pid))}>
          <Icon name="stop" size={12} />
          {tr("Parar")}
        </button>
      ) : !status.claude ? (
        <button className="btn primary sm" disabled={busy} onClick={() => act(() => studio.api.prepareProject(pid))}>
          {tr("Ligar ao Claude Code")}
        </button>
      ) : (
        <button
          className="btn primary sm"
          disabled={busy || !status.agent}
          onClick={() => act(() => studio.api.analyzeProject(pid))}
        >
          <Icon name="sparkle" size={12} />
          {tr("Analisar o projeto")}
        </button>
      )}
    </section>
  );
}
