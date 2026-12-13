import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { t as tr } from "../../i18n/index.ts";
import { STEP_LABEL, type StepKey } from "../../../domain/card.ts";
import {
  firstTime,
  isAvailable,
  label,
  layer,
  own,
  type Mode,
  type ModelSettings,
  type Scope,
} from "../../../domain/models.ts";
import { useStudio, useStudioState } from "../../context.tsx";
import { modelsQueryOptions } from "../../../infrastructure/query/options.ts";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { SettingsField } from "../../../shared/ui/ds/settings-field.tsx";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { StatusChip } from "../../../shared/ui/ds/status-chip.tsx";
import { DataTable, DataTableHead, DataTableRow } from "../../../shared/ui/ds/data-table.tsx";
import { Skeleton } from "../../../shared/ui/ds/skeleton.tsx";
import { EmptyState } from "../../../shared/ui/ds/empty-state.tsx";
import type { Studio } from "../../../application/studio.ts";

const TABLE_COLS = "minmax(0,1.4fr) 150px 90px 120px";

export function SettingsModelsSection({ pid = null }: { pid?: string | null }) {
  const studio = useStudio();
  const busy = useStudioState((s) => s.busy);
  const [scope, setScope] = useState<Scope>("mine");
  const { data, error, isLoading, refetch } = useQuery(modelsQueryOptions(studio.api, pid));

  if (isLoading && !data)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-20 w-full rounded-[14px]" />
        <Skeleton className="h-48 w-full rounded-[14px]" />
      </div>
    );

  if (error && !data)
    return (
      <EmptyState
        icon="alert"
        title={tr("Não deu para carregar os modelos")}
        text={error instanceof Error ? error.message : String(error)}
      >
        <Button variant="neutral" size={36} icon="refresh" onClick={() => void refetch()}>
          {tr("Tentar de novo")}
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
      ? tr("O studio escolhe pelo tipo de trabalho e registra qual rodou.")
      : mode === "fixed"
        ? tr("Um modelo só para todas as etapas.")
        : tr("A etapa que você não mudar usa o sugerido.");

  const scopeHint =
    scope === "mine"
      ? tr("Só nesta máquina (~/.config/orch), fora do git. Ganha do que o time escolheu.")
      : tr("No .orch/config.json, no git: vale para todos e vira uma alteração para você commitar.");

  const segMode: "auto" | "fixo" | "etapa" = mode === "fixed" ? "fixo" : mode === "auto" ? "auto" : "etapa";

  return (
    <>
      <div>
        <h3 className="m-0 text-xl font-semibold text-text">{tr("Modelos")}</h3>
        <p className="mt-1 text-[13px] text-muted">{tr("Qual LLM roda cada etapa do card no Claude Code.")}</p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <SettingsField label={tr("Onde salvar")} hint={scopeHint}>
          <SegGroup<Scope>
            label={tr("Onde salvar")}
            value={scope}
            onChange={setScope}
            items={[
              { k: "mine", label: tr("Só para mim"), icon: <DsIcon name="user" size={14} /> },
              { k: "team", label: tr("Time · git"), icon: <DsIcon name="users" size={14} /> },
            ]}
          />
        </SettingsField>
        <SettingsField label={tr("Escolha do modelo")} hint={modeHint}>
          <SegGroup<"auto" | "fixo" | "etapa">
            label={tr("Escolha do modelo")}
            value={segMode}
            onChange={(v) => {
              if (v === "auto") void change({ mode: "auto" });
              else if (v === "fixo")
                void change({
                  mode: "fixed",
                  fixed: fixed || usable.find((m) => m.name === "sonnet")?.name || usable[0]?.name || "sonnet",
                });
              else void change({ mode: "custom" });
            }}
            items={[
              { k: "auto", label: tr("Automático") },
              { k: "fixo", label: tr("Fixo") },
              { k: "etapa", label: tr("Por etapa") },
            ]}
          />
        </SettingsField>
      </div>

      {mode === "fixed" && (
        <SettingsField label={tr("Modelo para tudo")}>
          <select
            className="color-scheme-dark h-9 max-w-xs rounded-[10px] border border-line-2 bg-panel px-3 text-[13px] text-text outline-none"
            value={fixed}
            aria-label={tr("Modelo para tudo")}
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

      <DataTable className={mode !== "custom" ? "opacity-50" : undefined}>
        <DataTableHead
          className={TABLE_COLS}
          columns={[
            tr("Etapa"),
            tr("Modelo"),
            tr("Custo"),
            <span key="r" className="text-right">
              {tr("De primeira · 30 d")}
            </span>,
          ]}
        />
        {local.steps.map((step) => {
          const stepLabel = STEP_LABEL[step.skill as StepKey] ?? step.skill;
          const chosen = own(step, scope) || step.auto;
          const cost = models.find((m) => m.name === (chosen === "auto" ? step.auto : chosen))?.cost ?? 2;
          const pct = firstTime(step.stats[chosen === "auto" ? step.auto : chosen]) || "—";
          return (
            <DataTableRow key={step.skill} className={TABLE_COLS}>
              <span className="min-w-0 truncate">
                <b className="text-[13px] font-semibold">{tr(stepLabel)}</b>{" "}
                <span className="font-mono text-[11.5px] text-faint">{step.skill}</span>
              </span>
              <select
                className="color-scheme-dark h-8 rounded-[9px] border border-line-2 bg-panel px-2 text-[12.5px] text-text outline-none disabled:opacity-50"
                value={own(step, scope) || "auto"}
                disabled={mode !== "custom"}
                aria-label={tr("Modelo de {skill}", { skill: step.skill })}
                onChange={(e) => void change({ skill: step.skill, model: e.target.value })}
              >
                <option value="auto">{tr("Sugerido · {model}", { model: label(step.auto, models) })}</option>
                {models.map((m) => (
                  <option key={m.name} value={m.name} disabled={isAvailable(local, m.name) === false}>
                    {m.label}
                  </option>
                ))}
              </select>
              <CostDots cost={cost} />
              <span className="text-right font-mono text-[13px] text-muted">{pct}</span>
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
    </>
  );
}

function CostDots({ cost }: { cost: number }) {
  return (
    <span className="inline-flex gap-0.5" title={tr("custo {n} de 4", { n: cost })}>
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
    ? tr("testados em {when}", { when: new Date(view.available.checked_at).toLocaleString() })
    : tr("ainda não testados");

  return (
    <div className="flex flex-wrap items-center gap-2.5 text-[12.5px]">
      <span className="text-faint">
        {tr("Disponíveis neste Claude Code")} · {checked}
      </span>
      {models.map((m) => {
        const ok = isAvailable(view, m.name);
        const tone = ok === false ? "bad" : ok ? "ok" : "neutral";
        const suffix = ok === false ? tr("não liberado") : ok ? "" : tr("não testado");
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
        {busy === "models-check" ? tr("Testando…") : tr("Testar de novo")}
      </Button>
    </div>
  );
}
