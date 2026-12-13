import { useState } from "react";
import { state as checkState, type Health, type HealthCheck } from "../../../domain/health.ts";
import { flatChecks } from "../../../domain/doctor-page.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { t, type I18nKey } from "../../i18n/index.ts";

const CHECK_LABEL: Partial<Record<string, I18nKey>> = {
  files: "ui.orch.studio.files",
};

const GRID = "doctor-checks-grid";

const RUN_LATE = new Set(["files", "context", "sprint"]);

function CheckIcon({ st }: { st: "ok" | "fail" | "warn" | "run" }) {
  const box =
    st === "ok"
      ? "bg-ok-ink/15 text-ok-ink"
      : st === "fail"
        ? "bg-bad-ink/15 text-bad-ink"
        : st === "run"
          ? "bg-agent-ink/15 text-agent-ink"
          : "bg-you/15 text-you-ink";
  const icon = st === "ok" ? "check" : st === "fail" ? "x" : st === "run" ? "refresh" : "alert";
  return (
    <span className={`grid size-[22px] place-items-center rounded-full ${box} ${st === "run" ? "animate-spin" : ""}`}>
      <DsIcon name={icon} size={12} />
    </span>
  );
}

function Situation({ check, running }: { check: HealthCheck; running: boolean }) {
  if (running) {
    return (
      <StatusChip tone="agent" className="doctor-pulse">
        verificando
      </StatusChip>
    );
  }
  const st = checkState(check);
  if (st === "ok") return <StatusChip tone="ok">em dia</StatusChip>;
  if (st === "fail") {
    return <StatusChip tone="bad">pendente · bloqueia</StatusChip>;
  }
  return <StatusChip tone="you">aviso</StatusChip>;
}

function AnalyzeButton({ pid }: { pid: string }) {
  const studio = useStudio();
  const [phase, setPhase] = useState<"idle" | "busy" | "started">("idle");
  return (
    <Button
      variant={phase === "started" ? "neutral" : "primary"}
      size={32}
      icon="sparkle"
      disabled={phase !== "idle"}
      onClick={async () => {
        setPhase("busy");
        try {
          await studio.api.analyzeProject(pid);
          setPhase("started");
          studio.toast("ok", t("ui.project.analysis.started"));
        } catch (e) {
          setPhase("idle");
          studio.toast("error", e instanceof Error ? e.message : String(e));
        }
      }}
    >
      {phase === "started" ? t("ui.analyzing") : t("ui.analyze")}
    </Button>
  );
}

function SprintFix({ pid, health }: { pid: string; health: Health }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const s = health.sprint;
  if (!s?.name) return null;
  return (
    <Button
      variant="neutral"
      size={32}
      icon="calendar"
      disabled={!!busy}
      onClick={() => void studio.checkHealth(pid, true, ["sprint"], ["sprint"])}
    >
      {t("ui.open.7", { name: s.name })}
    </Button>
  );
}

function RowAction({ pid, check, health }: { pid: string; check: HealthCheck; health: Health }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  if (check.ok) return null;
  const fixing = busy === `health-fix:${check.key}`;
  if (check.how === "auto") {
    return (
      <Button
        variant="primary"
        size={32}
        icon="wrench"
        disabled={!!busy}
        onClick={() => void studio.checkHealth(pid, true, [check.key])}
      >
        {fixing ? t("ui.resolving") : t("ui.fix")}
      </Button>
    );
  }
  if (check.key === "context") {
    return <AnalyzeButton pid={pid} />;
  }
  if (check.how === "partial" && check.key === "sprint") {
    return <SprintFix pid={pid} health={health} />;
  }
  if (check.how === "partial") {
    return (
      <Button
        variant="neutral"
        size={32}
        icon="check"
        disabled={!!busy}
        onClick={() => void studio.checkHealth(pid, true, [check.key], [check.key])}
      >
        {t("ui.confirm")}
      </Button>
    );
  }
  return null;
}

export function DoctorChecksTable({
  pid,
  health,
  checking = false,
  compact,
}: {
  pid: string;
  health: Health;
  checking?: boolean;
  compact?: boolean;
}) {
  const rows = flatChecks(health).filter((c) => !compact || !c.ok || c.fixed);
  if (!rows.length) return null;

  return (
    <DataTable className="doctor-table">
      <DataTableHead
        className={GRID}
        columns={[
          <span key="m" />,
          <span key="n">Verificação</span>,
          <span key="d">Detalhe</span>,
          <span key="s">Situação</span>,
          <span key="a" className="text-right">
            Ação
          </span>,
        ]}
      />
      {rows.map((check) => {
        const running = checking && !check.ok && RUN_LATE.has(check.key);
        const mark = running ? "run" : checkState(check);
        return (
          <DataTableRow key={`${check.scope}-${check.key}`} className={GRID}>
            <CheckIcon st={mark} />
            <b className="truncate text-[13.5px] font-semibold">
              {CHECK_LABEL[check.key] ? t(CHECK_LABEL[check.key]!) : check.name}
            </b>
            <span className="truncate font-mono text-xs text-muted">{check.detail}</span>
            <Situation check={check} running={running} />
            <span className="flex justify-end">
              {!checking && <RowAction pid={pid} check={check} health={health} />}
            </span>
          </DataTableRow>
        );
      })}
    </DataTable>
  );
}
