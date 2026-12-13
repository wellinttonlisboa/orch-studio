import { useQuery } from "@tanstack/react-query";
import type { Project } from "../../../domain/project.ts";
import { automaticKeys, doctorHeadline, flatChecks } from "../../../domain/doctor-page.ts";
import { healthQueryOptions } from "../../../infrastructure/query/options.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { useStudio, useStudioState } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { DoctorChecksTable } from "./DoctorChecksTable.tsx";
import { DoctorHeadBanner } from "./DoctorHeadBanner.tsx";
import { DoctorTerminalHint } from "./DoctorTerminalHint.tsx";

export function DoctorPage({ project }: { project: Project }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const q = useQuery({ ...healthQueryOptions(studio.api, project.id) });
  const checking = busy === "health-check";

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className="doctor-stack">
        <EmptyState icon="alert" title={tr("Servidor não responde")} text={msg}>
          <Button variant="primary" onClick={() => void q.refetch()}>
            {tr("Tentar de novo")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className="doctor-stack doctor-stack--loading">
        <Skeleton className="h-[108px] rounded-2xl" />
        <Skeleton className="h-[320px] rounded-2xl" />
        <Skeleton className="h-8 w-[420px] rounded-lg" />
      </div>
    );
  }

  const health = q.data;
  if (!health) return null;

  const rows = flatChecks(health);
  const unchecked = !health.ok && !health.pending.length;
  const head = doctorHeadline(health);
  const auto = automaticKeys(health);
  const done = rows.filter((c) => c.ok).length;
  const total = rows.length || 8;

  const actions = (
    <>
      {health.pending.length > 0 && (
        <>
          <Button
            variant="neutral"
            size={36}
            icon={checking ? "refresh" : "refresh"}
            className={checking ? "[&_svg]:animate-spin" : undefined}
            disabled={!!busy}
            onClick={() => void studio.checkHealth(project.id)}
          >
            {tr("Verificar de novo")}
          </Button>
          {auto.length > 0 && (
            <Button
              variant="primary"
              size={36}
              icon="wrench"
              disabled={!!busy}
              onClick={() => void studio.checkHealth(project.id, true, auto)}
            >
              {tr("Resolver as automáticas ({n})", { n: auto.length })}
            </Button>
          )}
        </>
      )}
      {head.title.startsWith("Falta o contexto") && (
        <Button
          variant="primary"
          size={36}
          icon="sparkle"
          disabled={!!busy}
          onClick={() =>
            void studio.api.analyzeProject(project.id).then(() => studio.toast("ok", tr("Análise do projeto começou")))
          }
        >
          {tr("Analisar o projeto")}
        </Button>
      )}
      {unchecked && (
        <Button
          variant="primary"
          size={36}
          icon="shield"
          disabled={!!busy}
          onClick={() => void studio.checkHealth(project.id)}
        >
          {tr("Verificar agora")}
        </Button>
      )}
    </>
  );

  return (
    <div className="doctor-stack">
      <DoctorHeadBanner health={health} checking={checking} done={done} total={total} actions={actions} />
      {unchecked && rows.length === 0 ? (
        <EmptyState
          icon="shield"
          title={tr("Nenhuma verificação ainda")}
          text={tr(
            "O doctor confere Python, git, Claude Code, os arquivos do Orch Studio e o contexto do projeto. Depois, só volta a rodar quando o orch ou o Python mudarem.",
          )}
        />
      ) : (
        <DoctorChecksTable pid={project.id} health={health} checking={checking} />
      )}
      <DoctorTerminalHint />
    </div>
  );
}
