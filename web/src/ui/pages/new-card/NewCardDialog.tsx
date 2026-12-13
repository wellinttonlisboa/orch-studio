import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import type { CardType, Size } from "../../../domain/card.ts";
import {
  SEVERITY_LABELS,
  suggestCardId,
  sprintEndHint,
  type NewCardSeverity,
  type NewCardSource,
  type TrackerSearchItem,
} from "../../../domain/new-card.ts";
import { openSprints, sprintLabel, type Sprints } from "../../../domain/sprint.ts";
import {
  boardQueryOptions,
  sprintsQueryOptions,
  trackerSearchQueryOptions,
} from "../../../infrastructure/query/options.ts";
import { queryKeys } from "../../../infrastructure/query/keys.ts";
import { Button } from "../../../shared/ui/ds/button.tsx";
import { Dialog, DialogField } from "../../../shared/ui/ds/dialog.tsx";
import { FilterField, type FilterSection } from "../../../shared/ui/ds/filter-field.tsx";
import { SegGroup } from "../../../shared/ui/ds/seg-group.tsx";
import { TypeChip } from "../../../shared/ui/ds/type-chip.tsx";
import { Input } from "../../../shared/ui/primitives/input.tsx";
import { DsIcon } from "../../../shared/ui/icons/index.ts";
import { useStudio } from "../../context.tsx";
import { t as tr } from "../../i18n/index.ts";
import { usePrefs } from "../../prefs.ts";
import { href, navigate } from "../../router/index.ts";
import { newCardFormSchema } from "./new-card-form.ts";

type SubmitPhase = "idle" | "submitting" | "success" | "error";

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function NewCardDialog({
  pid,
  sprint: wanted = null,
  blocked = null,
  onClose,
}: {
  pid: string;
  sprint?: string | null;
  blocked?: string | null;
  onClose: () => void;
}) {
  const studio = useStudio();
  const queryClient = useQueryClient();
  const { startOnCreate: start } = usePrefs();
  const [source, setSource] = useState<NewCardSource>("write");
  const [type, setType] = useState<CardType>("feature");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [size, setSize] = useState<"auto" | Size>("auto");
  const [severity, setSeverity] = useState<NewCardSeverity>("auto");
  const [sprint, setSprint] = useState("");
  const [trackerQuery, setTrackerQuery] = useState("");
  const [trackerScope, setTrackerScope] = useState<"open" | "all">("open");
  const [trackerTokens, setTrackerTokens] = useState<{ id: string; label: string }[]>([]);
  const [selectedTracker, setSelectedTracker] = useState<TrackerSearchItem | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const picker = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);

  const sprintsQ = useQuery(sprintsQueryOptions(studio.api, pid));
  const boardQ = useQuery(boardQueryOptions(studio.api, pid));
  const trackerQ = useQuery(
    trackerSearchQueryOptions(studio.api, pid, trackerQuery.trim(), trackerScope === "open" ? "open" : "all"),
  );

  const sprints = sprintsQ.data;
  const open = useMemo(() => (sprints ? openSprints(sprints) : []), [sprints]);
  useEffect(() => {
    if (!sprints) return;
    const pick = open.find((s) => s.id === wanted)?.id ?? sprints.current ?? open[0]?.id ?? "";
    setSprint(pick);
  }, [sprints, wanted, open]);

  const fileBytes = files.reduce((n, f) => n + f.size, 0);
  const tooBig = fileBytes > 20 * 1024 * 1024;

  const createMutation = useMutation({
    mutationFn: async () => {
      const cardIds = (boardQ.data ?? []).map((c) => c.id);
      const trackerKey = source === "tracker" ? (selectedTracker?.key ?? null) : null;
      const parsed = newCardFormSchema.safeParse({
        source,
        type,
        title,
        sprint,
        trackerKey,
        description,
      });
      if (!parsed.success) {
        const errors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? "form");
          errors[key] = issue.message;
        }
        setFieldErrors(errors);
        throw new z.ZodError(parsed.error.issues);
      }
      setFieldErrors({});
      if (tooBig) throw new Error(tr("Os anexos passam de 20 MB."));
      const id = suggestCardId(cardIds, trackerKey);
      const attachments = await Promise.all(files.map(async (f) => ({ name: f.name, data: await toBase64(f) })));
      return studio.api.createCard(pid, {
        id,
        title: title.trim(),
        type,
        start,
        severity: type === "feature" ? undefined : severity,
        size: type === "feature" && size !== "auto" ? size : undefined,
        sprint: sprint || undefined,
        description: description.trim() || undefined,
        attachments: attachments.length ? attachments : undefined,
      });
    },
    onMutate: () => {
      setSubmitError(null);
      setPhase("submitting");
    },
    onSuccess: (created) => {
      if (!created) {
        setPhase("error");
        setSubmitError(tr("Não deu para criar o card: o orch serve não respondeu. O que você escreveu continua aqui."));
        return;
      }
      setPhase("success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.board(pid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sprints(pid) });
      studio.toast("ok", start ? "{id} criado; o refinamento começou" : "{id} criado", undefined, { id: created.id });
      const dest = start ? href.card(pid, created.id) : `${href.home(pid)}?created=${encodeURIComponent(created.id)}`;
      window.setTimeout(() => navigate(dest, true), 400);
    },
    onError: (error) => {
      if (error instanceof z.ZodError) {
        setPhase("idle");
        return;
      }
      setPhase("error");
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : tr("Não deu para criar o card: o orch serve não respondeu. O que você escreveu continua aqui."),
      );
    },
  });

  const frozen = !!blocked || createMutation.isPending || phase === "success";

  const pickTracker = (item: TrackerSearchItem) => {
    setSelectedTracker(item);
    setTitle(item.title);
    if (item.type === "feature" || item.type === "bug" || item.type === "hotfix") setType(item.type);
    setFieldErrors((e) => ({ ...e, trackerKey: "" }));
  };

  const trackerSections: FilterSection[] = [
    {
      id: "scope",
      title: tr("Estado"),
      value: trackerScope,
      options: [
        { k: "open", label: tr("Abertos") },
        { k: "all", label: tr("Todos") },
      ],
      onChange: (k) => setTrackerScope(k === "all" ? "all" : "open"),
    },
  ];

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((now) => [
      ...now,
      ...Array.from(list).filter((f) => !now.some((n) => n.name === f.name && n.size === f.size)),
    ]);
  };

  const footerHint = start
    ? tr("Os agentes começam o refinamento assim que o card for criado.")
    : tr("O card fica criado, esperando você começar.");

  return (
    <Dialog
      title={tr("Novo card")}
      subtitle={tr("Um card vai do refinamento até produção. Os agentes fazem o trabalho; você decide em cada etapa.")}
      icon={<DsIcon name="plus" size={18} />}
      onClose={onClose}
      className="max-w-[640px]"
      footer={
        <>
          <span className="mr-auto inline-flex items-center gap-1.5 text-xs text-faint">
            <DsIcon name="play" size={12} />
            {footerHint}
          </span>
          <Button type="button" variant="neutral" onClick={onClose} disabled={createMutation.isPending}>
            {tr("Cancelar")}
          </Button>
          <Button
            type="button"
            variant="primary"
            icon="sparkle"
            data-testid="new-card-submit"
            disabled={frozen || tooBig}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending ? tr("Criando…") : start ? tr("Criar e começar") : tr("Criar card")}
          </Button>
        </>
      }
    >
      {blocked && (
        <div className="new-card-banner new-card-banner-you" role="status">
          <DsIcon name="lock" size={16} className="text-you-ink shrink-0" />
          <span className="flex-1 text-[13px]">{blocked}</span>
          <Button
            type="button"
            variant="you"
            icon="sparkle"
            onClick={() =>
              void studio.api.analyzeProject(pid).then(() => studio.toast("ok", tr("Análise do projeto começou")))
            }
          >
            {tr("Analisar")}
          </Button>
        </div>
      )}

      {(submitError || phase === "error") && submitError && (
        <div className="new-card-banner new-card-banner-bad" role="alert">
          <DsIcon name="alert" size={16} className="shrink-0 text-bad-ink" />
          <span className="flex-1 text-[13px]">{submitError}</span>
        </div>
      )}

      {phase === "success" && (
        <div className="new-card-banner new-card-banner-ok" role="status">
          <DsIcon name="check" size={16} className="shrink-0 text-ok-ink" />
          <span className="flex-1 text-[13px]">{tr("Card criado. Abrindo…")}</span>
        </div>
      )}

      <div className={`new-card-grid-2 ${frozen ? "opacity-50" : ""}`}>
        <DialogField label={tr("De onde vem o card")}>
          <SegGroup
            label={tr("Origem")}
            value={source}
            onChange={(v) => {
              setSource(v);
              setSelectedTracker(null);
              setFieldErrors((e) => ({ ...e, trackerKey: "" }));
            }}
            items={[
              { k: "write", label: tr("Escrever"), icon: <DsIcon name="edit" size={14} /> },
              { k: "tracker", label: tr("Do tracker"), icon: <DsIcon name="search" size={14} /> },
            ]}
          />
        </DialogField>
        <DialogField label={tr("Tipo")}>
          <SegGroup
            label={tr("Tipo")}
            value={type}
            onChange={setType}
            items={[
              { k: "feature", label: "feature", icon: <DsIcon name="sparkle" size={14} /> },
              { k: "bug", label: "bug", icon: <DsIcon name="bug" size={14} /> },
              { k: "hotfix", label: "hotfix", icon: <DsIcon name="bolt" size={14} /> },
            ]}
          />
        </DialogField>
      </div>

      {source === "tracker" ? (
        <div className="flex flex-col gap-3">
          <FilterField
            label={tr("Buscar no tracker")}
            placeholder={tr("Buscar ou filtrar…")}
            value={trackerQuery}
            onValue={setTrackerQuery}
            sections={trackerSections}
            tokens={trackerTokens.map((t) => ({
              id: t.id,
              label: t.label,
              onRemove: () => setTrackerTokens((x) => x.filter((i) => i.id !== t.id)),
            }))}
            onClear={() => {
              setTrackerQuery("");
              setTrackerTokens([]);
            }}
            inputRef={filterRef}
          />
          {fieldErrors.trackerKey && <p className="text-xs text-bad-ink">{fieldErrors.trackerKey}</p>}
          {trackerQ.data?.tracker === "none" && (
            <p className="text-[13px] text-muted">{tr("Este projeto não tem tracker configurado. Use Escrever.")}</p>
          )}
          {trackerQ.isFetching && <p className="text-xs text-faint">{tr("Buscando…")}</p>}
          {trackerQ.data &&
            trackerQ.data.tracker !== "none" &&
            trackerQuery.trim() &&
            !trackerQ.isFetching &&
            trackerQ.data.items.length === 0 && (
              <p className="text-[13px] text-muted">{tr("Nada encontrado para “{q}”.", { q: trackerQuery.trim() })}</p>
            )}
          {trackerQ.data && trackerQ.data.items.length > 0 && (
            <div className="new-card-tracker-table">
              <div className="new-card-tracker-head">
                <span>ID</span>
                <span>{tr("Título")}</span>
                <span className="text-right">{tr("Tipo")}</span>
              </div>
              {trackerQ.data.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`new-card-tracker-row ${selectedTracker?.key === item.key ? "is-selected" : ""}`}
                  onClick={() => !frozen && pickTracker(item)}
                >
                  <span className="font-mono text-xs text-faint">{item.key}</span>
                  <span className="truncate text-left">{item.title}</span>
                  <span className="flex justify-end">
                    <TypeChip type={item.type} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <DialogField label={tr("Título")}>
            <Input
              className="h-9"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((err) => ({ ...err, title: "" }));
              }}
              placeholder={tr("O que muda, em poucas palavras")}
              disabled={frozen}
              aria-invalid={!!fieldErrors.title}
            />
            {fieldErrors.title && <p className="text-xs text-bad-ink">{fieldErrors.title}</p>}
          </DialogField>

          <div className={type === "bug" || type === "hotfix" ? "new-card-grid-3" : "new-card-grid-2"}>
            {type === "feature" && (
              <DialogField label={tr("Tamanho")} hint={tr("O agente sugere no refinamento")}>
                <select
                  className="new-card-select"
                  value={size}
                  disabled={frozen}
                  onChange={(e) => setSize(e.target.value as typeof size)}
                >
                  <option value="auto">{tr("O modelo escolhe")}</option>
                  <option value="small">small</option>
                  <option value="medium">medium</option>
                  <option value="large">large</option>
                </select>
              </DialogField>
            )}
            <SprintField
              sprints={sprints}
              value={sprint}
              onChange={setSprint}
              disabled={frozen}
              error={fieldErrors.sprint}
            />
            {(type === "bug" || type === "hotfix") && (
              <DialogField label={tr("Severidade")} hint={tr("Muda a ordem na triagem")}>
                <select
                  className="new-card-select"
                  value={severity}
                  disabled={frozen}
                  onChange={(e) => setSeverity(e.target.value as NewCardSeverity)}
                >
                  {(Object.keys(SEVERITY_LABELS) as NewCardSeverity[]).map((k) => (
                    <option key={k} value={k}>
                      {tr(SEVERITY_LABELS[k])}
                    </option>
                  ))}
                </select>
              </DialogField>
            )}
          </div>

          <DialogField
            label={tr("Contexto para o refinamento")}
            hint={tr("Quanto mais o agente souber, menos dúvidas ele devolve.")}
          >
            <textarea
              className="new-card-textarea"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={frozen}
              placeholder={tr(
                "Explique o pedido como explicaria para o time: o problema, quem é afetado, exemplos, regras, o que não entra…",
              )}
            />
          </DialogField>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="neutral"
              icon="plus"
              disabled={frozen}
              onClick={() => picker.current?.click()}
            >
              {tr("Anexar")}
            </Button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            {files.map((f) => (
              <span
                key={f.name + f.size}
                className="new-card-attach inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs"
              >
                <span className="max-w-[180px] truncate font-mono">{f.name}</span>
                <span className="text-faint">{(f.size / 1024).toFixed(f.size < 10240 ? 1 : 0)} KB</span>
                <button
                  type="button"
                  className="text-faint hover:text-text"
                  aria-label={tr("Remover {name}", { name: f.name })}
                  onClick={() => setFiles((now) => now.filter((n) => n !== f))}
                >
                  <DsIcon name="x" size={12} />
                </button>
              </span>
            ))}
            {tooBig && <span className="text-xs text-bad-ink">{tr("Os anexos passam de 20 MB.")}</span>}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function SprintField({
  sprints,
  value,
  onChange,
  disabled,
  error,
}: {
  sprints: Sprints | undefined;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const open = sprints ? openSprints(sprints) : [];
  const chosen = open.find((s) => s.id === value);
  const hint = chosen ? sprintEndHint(chosen.end) : "";
  if (!sprints) {
    return (
      <DialogField label={tr("Sprint")}>
        <span className="text-xs text-faint">{tr("Carregando…")}</span>
      </DialogField>
    );
  }
  return (
    <DialogField label={tr("Sprint")} hint={hint || undefined}>
      <select
        className="new-card-select"
        value={value}
        disabled={disabled || !open.length}
        onChange={(e) => onChange(e.target.value)}
      >
        {open.map((s) => (
          <option key={s.id} value={s.id}>
            {s.state === "current" ? tr("{name} · de hoje", { name: s.name }) : sprintLabel(s)}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-bad-ink">{error}</p>}
    </DialogField>
  );
}
