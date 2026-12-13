import { automaticKeys, doctorHeadline } from "../../../domain/doctor-page.ts";
import { healthTone } from "../../../domain/health.ts";
import type { Health } from "../../../domain/health.ts";
import type { Project } from "../../../domain/project.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog } from "../../../shared/ui/ds/dialog.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { STATUS_TONE } from "../../../shared/ui/ds/tones.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { DoctorChecksTable } from "./DoctorChecksTable.tsx";

export function HealthDialog({ project, health, onClose }: { project: Project; health: Health; onClose: () => void }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const tone = healthTone(health);
  const auto = automaticKeys(health);
  const head = doctorHeadline(health);
  const chipTone = tone === "ok" ? "ok" : tone === "warn" ? "you" : tone === "unknown" ? "you" : "bad";
  const t = STATUS_TONE[chipTone];

  const subtitle = [
    tr("ui.orch.doctor.of.this.machine.and"),
    health.checked &&
      tr("ui.verified", {
        when: new Date(health.checked).toLocaleString(),
      }),
    health.version && `orch ${health.version}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Dialog
      title={tr("ui.health.of", { name: project.name })}
      subtitle={subtitle}
      icon={<DsIcon name="heart" size={18} />}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="mr-auto max-w-md text-xs text-faint">{tr("ui.checks.are.kept.they.run.again")}</span>
          <Button
            variant="neutral"
            size={36}
            icon={busy === "health-check" ? "refresh" : "refresh"}
            className={busy === "health-check" ? "[&_svg]:animate-spin" : undefined}
            disabled={!!busy}
            onClick={() => void studio.checkHealth(project.id)}
          >
            {tr("ui.check.again")}
          </Button>
          {auto.length > 0 && (
            <Button
              variant="primary"
              size={36}
              icon="wrench"
              disabled={!!busy}
              onClick={() => void studio.checkHealth(project.id, true, auto)}
            >
              {tr("ui.fix.the.automatic.ones", { n: auto.length })}
            </Button>
          )}
        </>
      }
    >
      <div className="flex gap-3 rounded-xl border px-4 py-3.5" style={{ borderColor: t.bd, background: t.bg }}>
        <span
          className="grid size-7 shrink-0 place-items-center rounded-full"
          style={{ background: `${t.dot}33`, color: t.ink }}
        >
          <DsIcon
            name={tone === "ok" ? "check" : tone === "warn" ? "alert" : tone === "unknown" ? "shield" : "x"}
            size={15}
          />
        </span>
        <div className="min-w-0">
          <b className="text-sm text-text">{tr(head.title, head.titleVars)}</b>
          <p className="text-[12.5px] text-muted">{tr(head.text, head.textVars)}</p>
        </div>
      </div>
      <DoctorChecksTable pid={project.id} health={health} />
    </Dialog>
  );
}
