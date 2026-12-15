import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { t } from "../../i18n/index.ts";
import { STEP_LABEL, type StepKey } from "../../../domain/card.ts";
import {
  firstTime,
  isAvailable,
  label,
  layer,
  stepRowModel,
  stepSelectValue,
  type Mode,
  type ModelSettings,
  type Scope,
} from "../../../domain/models.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { modelsQueryOptions } from "../../../infrastructure/query/options.ts";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SettingsField, SettingsFieldGrid } from "../../../shared/ui/ds/settings-field.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import type { Studio } from "../../../application/studio.ts";

/** Shared by the header and every row so the four columns line up (desktop); narrower tracks on phone. */
const TABLE_COLS =
  "settings-models-grid grid-cols-[minmax(0,1.4fr)_150px_90px_120px] max-md:grid-cols-[minmax(0,1fr)_minmax(4.5rem,5.25rem)_minmax(3rem,3.25rem)_minmax(3.5rem,4rem)] max-md:gap-x-2.5 max-md:gap-y-2";
const TABLE_HEAD =
  "settings-models-head max-md:h-auto max-md:min-h-10 max-md:items-end max-md:py-2 max-md:leading-snug";

export function SettingsModelsSection({ pid = null }: { pid?: string | null }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [scope, setScope] = useState<Scope>("mine");
  const { data, error, isLoading, refetch } = useQuery(modelsQueryOptions(studio.api, pid));

  if (isLoading && !data)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-20 w-full rounded-[10px]" />
        <Skeleton className="h-48 w-full rounded-[10px]" />
      </div>
    );

  if (error && !data)
    return (
      <EmptyState
        icon="alert"
        title={t("ui.could.not.load.models")}
        text={error instanceof Error ? error.message : String(error)}
      >
        <Button variant="neutral" size={36} icon="refresh" onClick={() => void refetch()}>
          {t("ui.try.again")}
        </Button>
      </EmptyState>
    );

  if (!data) return null;

  return (
    <ModelsBody
      view={data}
      scope={scope}
      setScope={setScope}
      pid={pid}
      busy={busy}
      studio={studio}
      onReload={() => void refetch()}
    />
  );
}

function ModelsBody({
  view,
  scope,
  setScope,
  pid,
  busy,
  studio,
  onReload,
}: {
  view: ModelSettings;
  scope: Scope;
  setScope: (s: Scope) => void;
  pid: string | null;
  busy: string | null;
  studio: Studio;
  onReload: () => void;
}) {
  const [local, setLocal] = useState(view);
  useEffect(() => setLocal(view), [view]);

  const change = async (body: Record<string, unknown>) => {
    const next = await studio.changeModels(pid, { scope, ...body });
    if (next)
      setLocal({
        ...next,
        steps: next.steps.map((s) => ({
          ...s,
          stats: local.steps.find((o) => o.skill === s.skill)?.stats ?? s.stats,
        })),
      });
  };

  const mode: Mode = layer(local, scope).mode;
  const fixed = layer(local, scope).fixed;
  const models = local.catalog;
  const usable = models.filter((m) => isAvailable(local, m.name) !== false);

  const modeHint =
    mode === "auto"
      ? t("ui.the.studio.picks.by.work.type")
      : mode === "fixed"
        ? t("ui.one.model.for.every.stage")
        : t("ui.any.stage.you.leave.unchanged.keeps");

  const scopeHint = scope === "mine" ? t("ui.only.on.this.machine.config.orch") : t("ui.in.orch.config.json.in.git");

  const segMode: "auto" | "ui.fixed.4" | "etapa" = mode === "fixed" ? "ui.fixed.4" : mode === "auto" ? "auto" : "etapa";

  return (
    <div className="settings-models-section flex shrink-0 flex-col gap-3.5">
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{t("ui.models")}</h3>
        <p className="mt-1 text-[13px] text-muted">{t("ui.which.llm.runs.each.card.step")}</p>
      </div>

      <SettingsFieldGrid>
        <SettingsField label={t("ui.where.to.save")} hint={scopeHint}>
          <SegGroup<Scope>
            label={t("ui.where.to.save")}
            value={scope}
            onChange={setScope}
            items={[
              { k: "mine", label: t("ui.just.for.me"), icon: <DsIcon name="user" size={16} /> },
              { k: "team", label: t("ui.team.git"), icon: <DsIcon name="users" size={16} /> },
            ]}
          />
        </SettingsField>
        <SettingsField label={t("ui.model.choice")} hint={modeHint}>
          <SegGroup<"auto" | "ui.fixed.4" | "etapa">
            label={t("ui.model.choice")}
            value={segMode}
            onChange={(v) => {
              if (v === "auto") void change({ mode: "auto" });
              else if (v === "ui.fixed.4")
                void change({
                  mode: "fixed",
                  fixed: fixed || usable.find((m) => m.name === "sonnet")?.name || usable[0]?.name || "sonnet",
                });
              else void change({ mode: "custom" });
            }}
            items={[
              { k: "auto", label: t("ui.automatic") },
              { k: "ui.fixed.4", label: t("ui.fixed.3") },
              { k: "etapa", label: t("ui.per.step") },
            ]}
          />
        </SettingsField>
      </SettingsFieldGrid>

      {mode === "fixed" && (
        <SettingsField label={t("ui.model.for.everything")}>
          <select
            className="ds-field-dark h-9 max-w-xs rounded-[10px] border px-3 text-[13px] outline-none max-md:h-11"
            value={fixed}
            aria-label={t("ui.model.for.everything")}
            onChange={(e) => void change({ fixed: e.target.value })}
          >
            {models.map((m) => (
              <option key={m.name} value={m.name} disabled={isAvailable(local, m.name) === false}>
                {m.label}
              </option>
            ))}
          </select>
        </SettingsField>
      )}

      <DataTable className="shrink-0 overflow-visible rounded-[10px]">
        <DataTableHead
          className={`${TABLE_COLS} ${TABLE_HEAD} max-md:px-3 max-md:text-[12px]`}
          columns={[
            <span key="step" className="min-w-0 truncate max-md:pe-1">
              {t("ui.step")}
            </span>,
            <span key="model" className="min-w-0 truncate max-md:px-0.5">
              {t("ui.model")}
            </span>,
            <span key="cost" className="settings-models-head-cell--cost min-w-0 max-md:pe-2 max-md:whitespace-normal">
              {t("ui.cost.2")}
            </span>,
            <span
              key="r"
              className="settings-models-head-cell--first min-w-0 text-right max-md:ps-2 max-md:whitespace-normal"
            >
              <span className="max-md:hidden">{t("ui.first.time.30.d")}</span>
              <span className="md:hidden">{t("ui.first.time")}</span>
            </span>,
          ]}
        />
        {local.steps.map((step) => {
          const stepLabel = STEP_LABEL[step.skill as StepKey] ?? step.skill;
          const rowModel = stepRowModel(local, scope, step);
          const cost = models.find((m) => m.name === rowModel)?.cost ?? 2;
          const pct = firstTime(step.stats[rowModel]) || "—";
          return (
            <DataTableRow key={step.skill} className={`${TABLE_COLS} max-md:min-h-[52px] max-md:px-3`}>
              <span className="min-w-0">
                <b className="block truncate text-[13px] font-semibold leading-snug max-md:text-[12.5px]">
                  {t(stepLabel)}
                </b>
                <span className="font-mono text-xs text-faint max-md:hidden">{step.skill}</span>
              </span>
              <select
                className="ds-field-dark min-w-0 h-9 w-full max-w-[150px] rounded-[10px] border px-2 text-[12.5px] outline-none max-md:h-11 max-md:max-w-none max-md:text-[12px]"
                value={stepSelectValue(local, scope, step)}
                disabled={mode !== "custom"}
                aria-label={t("ui.model.for", { skill: step.skill })}
                onChange={(e) => void change({ skill: step.skill, model: e.target.value })}
              >
                <option value="auto">{t("ui.suggested.2", { model: label(step.auto, models) })}</option>
                {models.map((m) => (
                  <option key={m.name} value={m.name} disabled={isAvailable(local, m.name) === false}>
                    {m.label}
                  </option>
                ))}
              </select>
              <CostDots cost={cost} className="max-md:justify-self-start" />
              <span className="text-right font-mono text-[13px] text-muted max-md:justify-self-end max-md:text-[12px]">
                {pct}
              </span>
            </DataTableRow>
          );
        })}
      </DataTable>

      <ModelsAvailabilityFooter
        models={models}
        view={local}
        busy={busy}
        studio={studio}
        pid={pid}
        onReload={onReload}
      />
    </div>
  );
}

function CostDots({ cost, className }: { cost: number; className?: string }) {
  return (
    <span className={`inline-flex gap-0.5 ${className ?? ""}`} title={t("ui.cost.of.4", { n: cost })}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`size-2 rounded-[2px] ${i <= cost ? "bg-muted" : "bg-line-2"}`} aria-hidden />
      ))}
    </span>
  );
}

function ModelsAvailabilityFooter({
  models,
  view,
  busy,
  studio,
  pid,
  onReload,
}: {
  models: ModelSettings["catalog"];
  view: ModelSettings;
  busy: string | null;
  studio: Studio;
  pid: string | null;
  onReload: () => void;
}) {
  const checked = view.available.checked_at
    ? t("ui.tested", { when: new Date(view.available.checked_at).toLocaleString() })
    : t("ui.not.tested.yet");

  return (
    <div className="flex flex-wrap items-center gap-2.5 text-[12.5px]">
      <span className="text-faint">
        {t("ui.available.in.this.claude.code")} · {checked}
      </span>
      {models.map((m) => {
        const ok = isAvailable(view, m.name);
        const tone = ok === false ? "bad" : ok ? "ok" : "neutral";
        const suffix = ok === false ? t("ui.not.enabled") : ok ? "" : t("ui.not.tested");
        return (
          <StatusChip key={m.name} tone={tone} noBar>
            {m.label}
            {suffix ? ` · ${suffix}` : ""}
          </StatusChip>
        );
      })}
      <span className="flex-1" />
      <Button
        variant="neutral"
        size={36}
        icon="refresh"
        disabled={busy === "models-check"}
        aria-busy={busy === "models-check"}
        onClick={async () => {
          await studio.checkModels(pid);
          onReload();
        }}
      >
        {busy === "models-check" ? t("ui.testing") : t("ui.test.again")}
      </Button>
    </div>
  );
}
