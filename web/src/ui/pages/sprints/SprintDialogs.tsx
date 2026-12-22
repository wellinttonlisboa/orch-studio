import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { SprintForm } from "../../../application/ports.ts";
import { daysBetween, endAfter, weekend, type SprintNumbers, type SprintReport } from "../../../domain/sprint.ts";
import { sprintDateRangeShort } from "../../../domain/sprints-page.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField, DialogFooter } from "../../../shared/ui/ds/dialog.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { Input } from "../../../shared/ui/primitives/input.tsx";
import { useStudio } from "../../context.tsx";
import { ApiError } from "../../../application/ports.ts";
import { resolveApiError } from "../../i18n/resolve-api-message.ts";
import { t } from "../../i18n/index.ts";

function mutationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return resolveApiError(error);
  return error instanceof Error ? error.message : String(error);
}

export function SprintDialog({
  pid,
  report,
  sprint,
  onClose,
  onSaved,
}: {
  pid: string | null;
  report: SprintReport;
  sprint?: SprintNumbers;
  onClose: () => void;
  onSaved: (r: SprintReport, created?: string) => void;
}) {
  const studio = useStudio();
  const editing = !!sprint;
  const next = report.next;
  const started = !!sprint && sprint.state === "current";
  const [name, setName] = useState(sprint?.name ?? `Sprint ${next.id}`);
  const [goal, setGoal] = useState(sprint?.goal ?? "");
  const [start, setStart] = useState(sprint?.start ?? next.start);
  const [days, setDays] = useState(sprint?.workingDays ?? next.days ?? 10);
  const [off, setOff] = useState<string[]>(sprint?.off ?? []);
  const end = endAfter(start, days, off);
  const calendar = useMemo(() => daysBetween(start, endAfter(start, days + 6, []) || end), [start, days, end]);
  const following = report.sprints.filter(
    (s) => s.id !== sprint?.id && s.start > (sprint?.start ?? start) && end && s.start <= end,
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const body: SprintForm = { name: name.trim(), goal: goal.trim(), start, days, off };
      if (editing && sprint) {
        return studio.api.editSprint(pid, sprint.id, started ? { name: body.name, goal: body.goal, days, off } : body);
      }
      await studio.api.addSprint(pid, body);
      return studio.api.sprintReport(pid);
    },
    onSuccess: (r) => onSaved(r, editing ? undefined : next.id),
  });

  const toggle = (iso: string) =>
    setOff((now) => (now.includes(iso) ? now.filter((d) => d !== iso) : [...now, iso].sort()));

  return (
    <Dialog
      title={editing ? t("ui.edit.2", { name: sprint!.name }) : t("ui.new.sprint")}
      subtitle={
        editing
          ? t("ui.global.all.projects.card.s.total", { n: sprint!.cards })
          : t("ui.global.all.projects.follows.numbering.sprint", { id: next.id })
      }
      icon={<DsIcon name="flag" size={20} />}
      onClose={onClose}
      wide
      footer={
        <DialogFooter>
          <Button variant="neutral" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            variant="primary"
            size={36}
            icon="check"
            disabled={mutation.isPending || !name.trim() || !start || !end}
            onClick={() => void mutation.mutate()}
          >
            {editing
              ? following.length
                ? t("ui.save.and.push", { id: following[0]!.id })
                : t("ui.save")
              : t("ui.create.2", { name: name.trim() || `Sprint ${next.id}` })}
          </Button>
        </DialogFooter>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-3.5">
          <DialogField label={t("ui.name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </DialogField>
          <DialogField label={t("ui.goal.optional")}>
            <Input
              value={goal}
              maxLength={200}
              placeholder={t("ui.what.the.team.wants.to.deliver")}
              onChange={(e) => setGoal(e.target.value)}
            />
          </DialogField>
        </div>
        <div className="grid grid-cols-3 items-end gap-3.5">
          <DialogField label={t("ui.home")}>
            <Input type="date" value={start} disabled={started} onChange={(e) => setStart(e.target.value)} />
          </DialogField>
          <DialogField label={t("ui.working.days")}>
            <div className="grid grid-cols-[36px_1fr_36px] gap-1.5">
              <Button
                variant="neutral"
                size={36}
                icon="minus"
                aria-label={t("ui.one.day.less")}
                onClick={() => setDays(Math.max(1, days - 1))}
              />
              <span className="grid h-9 place-items-center rounded-[10px] border border-line-2 bg-panel font-semibold tabular-nums">
                {days}
              </span>
              <Button
                variant="neutral"
                size={36}
                icon="plus"
                aria-label={t("ui.one.more.day")}
                onClick={() => setDays(Math.min(60, days + 1))}
              />
            </div>
          </DialogField>
          <DialogField label={t("ui.end.calculated")}>
            <span className="flex h-9 items-center rounded-[10px] border border-line-2 bg-panel px-3 text-muted">
              {end ? sprintDateRangeShort({ start, end }).split("–")[1]?.trim() : "—"}
            </span>
          </DialogField>
        </div>
        <DialogField label={t("ui.days.off")} hint={t("ui.click.a.day.to.exclude.it")}>
          <div className="grid grid-cols-6 gap-1.5">
            {calendar.slice(0, Math.min(calendar.length, days + off.length + 2)).map((iso) => {
              const out = off.includes(iso);
              const wk = weekend(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={wk}
                  onClick={() => toggle(iso)}
                  className={`sprints-offday ${out ? "sprints-offday--out" : ""} ${wk ? "sprints-offday--weekend" : ""}`}
                >
                  {new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                </button>
              );
            })}
          </div>
        </DialogField>
        {mutation.isError && (
          <div className="text-sm text-bad-ink">
            {mutationErrorMessage(mutation.error)}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function RemoveSprintDialog({
  pid,
  sprint,
  onClose,
  onDone,
}: {
  pid: string | null;
  sprint: SprintNumbers;
  onClose: () => void;
  onDone: (r: SprintReport) => void;
}) {
  const studio = useStudio();
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => studio.api.removeSprint(pid, sprint.id),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: queryKeys.sprintReport(pid) });
      onDone(r);
    },
  });

  return (
    <Dialog
      title={t("ui.remove.3", { name: sprint.name })}
      subtitle={t("ui.it.has.no.cards.in.any")}
      icon={<DsIcon name="trash" size={20} />}
      onClose={onClose}
      footer={
        <DialogFooter>
          <Button variant="neutral" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            variant="destructive"
            size={36}
            icon="trash"
            disabled={mutation.isPending}
            onClick={() => void mutation.mutate()}
          >
            {t("ui.remove.sprint")}
          </Button>
        </DialogFooter>
      }
    >
      <p className="text-[13.5px] text-muted">{t("ui.the.sprint.is.removed.from.the")}</p>
      {mutation.isError && (
        <div className="mt-2 text-sm text-bad-ink">
          {mutationErrorMessage(mutation.error)}
        </div>
      )}
    </Dialog>
  );
}

export function CloseSprintDialog({
  pid,
  report,
  sprint,
  onClose,
  onDone,
}: {
  pid: string | null;
  report: SprintReport;
  sprint: SprintNumbers;
  onClose: () => void;
  onDone: (r: SprintReport) => void;
}) {
  const studio = useStudio();
  const open = (sprint.items ?? []).filter((c) => c.situation !== "done");
  const targets = report.sprints
    .filter((s) => s.id !== sprint.id && (s.state === "planned" || s.state === "current"))
    .reverse();
  const [to, setTo] = useState(targets[0]?.id ?? "");

  const mutation = useMutation({
    mutationFn: () =>
      studio.api.closeSprint(
        pid,
        sprint.id,
        to,
        open.map((c) => c.id),
      ),
    onSuccess: onDone,
  });

  return (
    <Dialog
      title={t("ui.close.6", { name: sprint.name })}
      subtitle={t("ui.shipped.stay.in.it.with.metrics", { n: sprint.shipped })}
      icon={<DsIcon name="flag" size={20} />}
      onClose={onClose}
      wide
      footer={
        <DialogFooter>
          <Button variant="neutral" size={36} onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            variant="primary"
            size={36}
            icon="arrow"
            disabled={mutation.isPending || (open.length > 0 && !to)}
            onClick={() => void mutation.mutate()}
          >
            {open.length ? t("ui.close.and.move.to.sprint", { n: open.length, id: to }) : t("ui.close.5")}
          </Button>
        </DialogFooter>
      }
    >
      <p className="text-[13.5px] text-muted">{t("ui.open.cards.move.to.another.sprint.2")}</p>
      {open.length > 0 && (
        <>
          <DialogField label={t("ui.to")}>
            <select
              className="h-9 min-w-[200px] rounded-[10px] border border-line-2 bg-panel px-3 text-sm text-text outline-none color-scheme-dark"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            >
              {targets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {sprintDateRangeShort(s)}
                </option>
              ))}
            </select>
          </DialogField>
          <MotionDataTable open={open} />
        </>
      )}
      {mutation.isError && (
        <div className="text-sm text-bad-ink">
          {mutationErrorMessage(mutation.error)}
        </div>
      )}
    </Dialog>
  );
}

function MotionDataTable({ open }: { open: { id: string; title: string; phase: string }[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      {open.map((c, _i) => (
        <div
          key={c.id}
          className="grid min-h-11 grid-cols-[48px_minmax(0,1fr)_120px] items-center gap-2 border-t border-line px-3 text-sm first:border-t-0"
        >
          <span className="font-mono text-xs text-faint">{c.id}</span>
          <span className="truncate font-medium">{c.title}</span>
          <span className="text-muted">{c.phase}</span>
        </div>
      ))}
    </div>
  );
}
