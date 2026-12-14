import { useQuery } from "@tanstack/react-query";
import type { Project } from "../../../domain/project.ts";
import { automaticKeys, doctorHeadline, flatChecks } from "../../../domain/doctor-page.ts";
import { healthQueryOptions } from "../../../infrastructure/query/options.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import { pageClassName } from "../../../shared/ui/ds/layout.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { cn } from "../../../shared/lib/cn.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { useViewportTier } from "../../shell/viewport.ts";
import { t } from "../../i18n/index.ts";
import { DoctorChecksMobileList, DoctorChecksTable } from "./DoctorChecksTable.tsx";
import { DoctorHeadBanner } from "./DoctorHeadBanner.tsx";
import { DoctorTerminalHint } from "./DoctorTerminalHint.tsx";

export function DoctorPage({ project }: { project: Project }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const q = useQuery({ ...healthQueryOptions(studio.api, project.id) });
  const checking = busy === "health-check";
  const tier = useViewportTier();
  const mobile = tier !== "desktop";
  const actionClass = mobile ? "mobile-touch min-h-11 w-full sm:w-auto" : undefined;
  const stackClass = cn("doctor-stack", !mobile && pageClassName());

  if (q.isError) {
    const msg = q.error instanceof Error ? q.error.message : String(q.error);
    return (
      <div className={stackClass}>
        <EmptyState icon="alert" title={t("ui.server.not.responding")} text={msg}>
          <Button variant="primary" className={actionClass} onClick={() => void q.refetch()}>
            {t("ui.try.again")}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (q.isLoading && !q.data) {
    return (
      <div className={cn(stackClass, "doctor-stack--loading")}>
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
            className={cn(actionClass, checking && "[&_svg]:animate-spin")}
            disabled={!!busy}
            onClick={() => void studio.checkHealth(project.id)}
          >
            {t("ui.check.again")}
          </Button>
          {auto.length > 0 && (
            <Button
              variant="primary"
              size={36}
              icon="wrench"
              className={actionClass}
              disabled={!!busy}
              onClick={() => void studio.checkHealth(project.id, true, auto)}
            >
              {t("ui.fix.the.automatic.ones", { n: auto.length })}
            </Button>
          )}
        </>
      )}
      {head.title === "ui.the.project.s.context.is.missing" && (
        <Button
          variant="primary"
          size={36}
          icon="sparkle"
          className={actionClass}
          disabled={!!busy}
          onClick={() =>
            void studio.api.analyzeProject(project.id).then(() => studio.toast("ok", t("ui.project.analysis.started")))
          }
        >
          {t("ui.analyze.the.project")}
        </Button>
      )}
      {unchecked && (
        <Button
          variant="primary"
          size={36}
          icon="shield"
          className={actionClass}
          disabled={!!busy}
          onClick={() => void studio.checkHealth(project.id)}
        >
          {t("ui.check.now")}
        </Button>
      )}
    </>
  );

  const checks =
    unchecked && rows.length === 0 ? (
      <EmptyState icon="shield" title={t("ui.no.checks.yet")} text={t("ui.doctor.checks.python.git.claude.code")} />
    ) : mobile ? (
      <DoctorChecksMobileList pid={project.id} health={health} checking={checking} />
    ) : (
      <DoctorChecksTable pid={project.id} health={health} checking={checking} />
    );

  return (
    <div className={stackClass}>
      <DoctorHeadBanner
        health={health}
        checking={checking}
        done={done}
        total={total}
        actions={actions}
        stackActions={mobile}
      />
      {checks}
      <DoctorTerminalHint />
    </div>
  );
}
